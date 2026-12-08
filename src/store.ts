import { DatabaseSync } from "node:sqlite";
import { mkdirSync, chmodSync } from "node:fs";
import path from "node:path";
import { Anki, hash, MODEL } from "./anki.js";
import { schemas } from "./catalog.js";
import type { z } from "zod";
type Change = z.infer<typeof schemas.request_change>;
export class Store {
  readonly db: DatabaseSync;
  private tail: Promise<unknown> = Promise.resolve();
  constructor(
    directory: string,
    readonly writes = false,
    readonly anki: Anki,
    readonly now = () => Date.now(),
  ) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const file = path.join(directory, "anki-operations.sqlite");
    this.db = new DatabaseSync(file);
    chmodSync(file, 0o600);
    const version = Number(
      (this.db.prepare("PRAGMA user_version").get() as any).user_version,
    );
    if (version > 2) throw Error("Unsupported state schema");
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS operations(id TEXT PRIMARY KEY,actor TEXT NOT NULL,context TEXT NOT NULL,request_id TEXT NOT NULL,payload TEXT NOT NULL,state TEXT NOT NULL,expires INTEGER NOT NULL,result TEXT,UNIQUE(actor,context,request_id));
 CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,operation TEXT,event TEXT,at INTEGER);
 CREATE TABLE IF NOT EXISTS recovery(operation TEXT PRIMARY KEY REFERENCES operations(id),snapshot TEXT NOT NULL,at INTEGER NOT NULL);
 PRAGMA user_version=2;`);
  }
  close() {
    this.db.close();
  }
  serial<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.tail.then(fn, fn);
    this.tail = p.catch(() => {});
    return p;
  }
  event(id: string, event: string) {
    this.db
      .prepare("INSERT INTO events(operation,event,at) VALUES(?,?,?)")
      .run(id, event, this.now());
  }
  request(actor: string, context: string, c: Change) {
    if (!this.writes) throw Error("Writes disabled in YAML");
    this.anki.deck(c.deck);
    if (
      c.action === "create" &&
      (c.id !== undefined || c.expected_revision !== undefined)
    )
      throw Error("Create must not specify an existing note");
    if (c.action === "update" && (!c.id || !c.expected_revision))
      throw Error("Update requires note ID and revision");
    const payload = JSON.stringify(c),
      id = hash([actor, context, c]);
    const old = this.db
      .prepare(
        "SELECT * FROM operations WHERE actor=? AND context=? AND request_id=?",
      )
      .get(actor, context, c.request_id) as any;
    if (old) {
      if (old.payload !== payload)
        throw Error("Request ID reused for different content");
      if (old.state === "done")
        return { ...JSON.parse(old.result), replayed: true };
      if (old.state !== "pending" || old.expires <= this.now())
        throw Error("Operation not pending; reconcile or use a new request ID");
    } else {
      this.db
        .prepare("INSERT INTO operations VALUES(?,?,?,?,?,'pending',?,NULL)")
        .run(id, actor, context, c.request_id, payload, this.now() + 900000);
      this.event(id, "requested");
    }
    return {
      status: "approval_required",
      saved: false,
      approval_id: id,
      change: c,
    };
  }
  owned(actor: string, context: string, id: string) {
    const r = this.db
      .prepare("SELECT * FROM operations WHERE id=? AND actor=? AND context=?")
      .get(id, actor, context) as any;
    if (!r) throw Error("Invalid or wrong-owner operation");
    return r;
  }
  recoverySnapshot(actor: string, context: string, id: string) {
    this.owned(actor, context, id);
    const row = this.db
      .prepare("SELECT snapshot,at FROM recovery WHERE operation=?")
      .get(id) as any;
    if (!row) throw Error("No pre-edit snapshot for this operation");
    return {
      approval_id: id,
      captured_at: row.at,
      note: JSON.parse(row.snapshot),
      restore:
        "Read the current note, prepare a new update using its revision and the prior content, then obtain approval. Scheduling is never restored or changed.",
    };
  }
  async approve(actor: string, context: string, id: string, approve: boolean) {
    return this.serial(async () => {
      if (!this.writes) throw Error("Writes disabled in YAML");
      let r = this.owned(actor, context, id);
      if (r.state === "done")
        return { ...JSON.parse(r.result), replayed: true };
      if (r.state !== "pending" || r.expires <= this.now())
        throw Error(
          "Operation expired or not pending; reconcile uncertain writes",
        );
      if (!approve) {
        this.db
          .prepare("UPDATE operations SET state='rejected' WHERE id=?")
          .run(id);
        this.event(id, "rejected");
        return { saved: false, status: "rejected" };
      }
      // No second process may start another write while any external outcome is unresolved.
      this.db.exec("BEGIN IMMEDIATE");
      try {
        if (
          this.db
            .prepare(
              "SELECT id FROM operations WHERE state IN ('running','uncertain') LIMIT 1",
            )
            .get()
        )
          throw Error("Unresolved operation blocks writes; reconcile first");
        if (
          this.db
            .prepare(
              "UPDATE operations SET state='running' WHERE id=? AND state='pending'",
            )
            .run(id).changes !== 1
        )
          throw Error("Operation no longer pending");
        this.event(id, "host_reported_approval");
        this.db.exec("COMMIT");
      } catch (e) {
        this.db.exec("ROLLBACK");
        throw e;
      }
      const c = JSON.parse(r.payload);
      let dispatched = false;
      try {
        this.anki.deck(c.deck);
        if (this.anki.config.sync_after_write) await this.anki.sync();
        if (c.action === "create") {
          const existing = await this.anki.findOperation(id);
          if (existing.length)
            throw Error(
              "Operation marker already exists; inspect before retry",
            );
          dispatched = true;
          await this.anki.api("addNote", {
            note: {
              deckName: c.deck,
              modelName: MODEL,
              fields: this.anki.fields(c, id),
              options: { allowDuplicate: false },
              tags: ["mcp_managed"],
            },
          });
        } else {
          const before = await this.anki.read(c.id);
          if (
            before.revision !== c.expected_revision ||
            before.cards.some((card: any) => card.deck !== c.deck)
          )
            throw Error("Revision or deck conflict; read again");
          this.db
            .prepare("INSERT INTO recovery VALUES(?,?,?)")
            .run(id, JSON.stringify(before), this.now());
          dispatched = true;
          await this.anki.api("updateNoteFields", {
            note: { id: c.id, fields: this.anki.fields(c, id) },
          });
        }
        const result = await this.reconcileInner(actor, context, id);
        if (result.saved && this.anki.config.sync_after_write) {
          let sync;
          try {
            sync = await this.anki.sync();
          } catch {
            sync = {
              status: "failed_or_unknown",
              device_delivery_verified: false,
            };
          }
          const updated = { ...result, sync };
          this.db
            .prepare("UPDATE operations SET result=? WHERE id=?")
            .run(JSON.stringify(updated), id);
          return updated;
        }
        return result;
      } catch (e) {
        this.db
          .prepare("UPDATE operations SET state=? WHERE id=?")
          .run(dispatched ? "uncertain" : "failed", id);
        this.event(id, dispatched ? "uncertain" : "failed_before_dispatch");
        throw e;
      }
    });
  }
  async reconcile(actor: string, context: string, id: string) {
    return this.serial(() => this.reconcileInner(actor, context, id));
  }
  private async reconcileInner(
    actor: string,
    context: string,
    id: string,
  ): Promise<any> {
    const r = this.owned(actor, context, id);
    if (r.state === "done") return { ...JSON.parse(r.result), replayed: true };
    if (!["running", "uncertain"].includes(r.state))
      throw Error("Only dispatched operations can be reconciled");
    const c = JSON.parse(r.payload);
    const ids =
      c.action === "create" ? await this.anki.findOperation(id) : [c.id];
    if (ids.length !== 1) {
      this.db
        .prepare("UPDATE operations SET state='uncertain' WHERE id=?")
        .run(id);
      return { saved: false, status: "uncertain", approval_id: id };
    }
    const note = await this.anki.read(ids[0]);
    const expected = this.anki.fields(c, id);
    if (
      !Object.entries(expected).every(([k, v]) => note.fields[k] === v) ||
      note.cards.some((card: any) => card.deck !== c.deck)
    ) {
      this.db
        .prepare("UPDATE operations SET state='uncertain' WHERE id=?")
        .run(id);
      return { saved: false, status: "uncertain", approval_id: id };
    }
    const result = {
      saved: true,
      approval_id: id,
      action: c.action,
      recovery_available: c.action === "update",
      note,
      sync: { status: "not_requested", device_delivery_verified: false },
    };
    this.db
      .prepare("UPDATE operations SET state='done',result=? WHERE id=?")
      .run(JSON.stringify(result), id);
    this.event(id, "readback_verified");
    return result;
  }
}
