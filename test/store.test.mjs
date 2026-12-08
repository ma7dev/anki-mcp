import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Store } from "../dist/store.js";
import { fixture, change } from "./fake-anki.mjs";
function setup(t, writes = true) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "anki-test-"));
  const f = fixture();
  let now = 100;
  const s = new Store(dir, writes, f.anki, () => now);
  t.after(() => {
    s.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { s, f, expire: () => (now += 900001) };
}
test("approval isolation, create replay and edit preserve card scheduling", async (t) => {
  const { s, f } = setup(t);
  const p = s.request("a", "chat", change);
  assert.equal(f.writes, 0);
  await assert.rejects(s.approve("a", "other", p.approval_id, true));
  const result = await s.approve("a", "chat", p.approval_id, true);
  assert.equal(result.saved, true);
  await s.approve("a", "chat", p.approval_id, true);
  assert.equal(f.writes, 1);
  const q = s.request("a", "chat", {
    ...change,
    request_id: "edit",
    action: "update",
    id: result.note.id,
    expected_revision: result.note.revision,
    back: "Changed",
  });
  const after = await s.approve("a", "chat", q.approval_id, true);
  assert.deepEqual(after.note.cards, result.note.cards);
  assert.notEqual(after.note.revision, result.note.revision);
  assert.equal(f.writes, 2);
});
test("lost create response reconciles without duplicate", async (t) => {
  const { s, f } = setup(t);
  const p = s.request("a", "c", change);
  f.failNext();
  await assert.rejects(s.approve("a", "c", p.approval_id, true));
  assert.equal(f.writes, 1);
  await assert.rejects(s.approve("a", "c", p.approval_id, true));
  const q = s.request("a", "c", { ...change, request_id: "other" });
  await assert.rejects(s.approve("a", "c", q.approval_id, true), /Unresolved/);
  const r = await s.reconcile("a", "c", p.approval_id);
  assert.equal(r.saved, true);
  assert.equal(f.writes, 1);
  assert.equal(s.request("a", "c", change).replayed, true);
});
test("rejects stale, expired, denied deck and reused request payload", async (t) => {
  const { s, f, expire } = setup(t);
  assert.throws(() => s.request("a", "c", { ...change, deck: "Private" }));
  const p = s.request("a", "c", change);
  assert.throws(() => s.request("a", "c", { ...change, back: "different" }));
  const n = (await s.approve("a", "c", p.approval_id, true)).note;
  const q = s.request("a", "c", {
    ...change,
    request_id: "edit",
    action: "update",
    id: n.id,
    expected_revision: "f".repeat(64),
  });
  await assert.rejects(s.approve("a", "c", q.approval_id, true), /Revision/);
  assert.equal(f.writes, 1);
  const e = s.request("a", "c", { ...change, request_id: "expired" });
  expire();
  await assert.rejects(s.approve("a", "c", e.approval_id, true), /expired/);
});
test("read-only configuration and sync opt-in enforced", async (t) => {
  const { s, f } = setup(t, false);
  assert.throws(() => s.request("a", "c", change));
  await assert.rejects(f.anki.sync(), /disabled/);
});
test("Unicode pages stay bounded; protected content cannot be read", async (t) => {
  const { s, f } = setup(t);
  for (let i = 0; i < 5; i++) {
    const p = s.request("a", "c", {
      ...change,
      request_id: "n" + i,
      front: "😀".repeat(2000) + i,
    });
    await s.approve("a", "c", p.approval_id, true);
  }
  const page = await f.anki.list("MCP Test", 1, 2);
  assert.equal(page.notes.length, 2);
  assert.ok(page.next_cursor);
  assert.ok(Buffer.byteLength(JSON.stringify(page)) < 128000);
  const page2 = await f.anki.list("MCP Test", page.next_cursor, 2);
  assert.ok(page2.notes[0].id > page.next_cursor);
  const n = [...f.notes.values()][0];
  n.modelName = "Private";
  await assert.rejects(f.anki.read(n.noteId), /Managed/);
});

test("receipts persist across database reopen; post-write sync failure keeps saved result", async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "anki-restart-"));
  const f = fixture();
  f.anki.config.allow_sync = true;
  f.anki.config.sync_after_write = true;
  let syncCalls = 0;
  const api = f.anki.api;
  f.anki.api = async (action, p) => {
    if (action === "sync") {
      if (++syncCalls === 2) throw Error("network timeout");
      return null;
    }
    return api(action, p);
  };
  let s = new Store(dir, true, f.anki);
  t.after(() => {
    s.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const p = s.request("a", "c", change);
  const r = await s.approve("a", "c", p.approval_id, true);
  assert.equal(r.saved, true);
  assert.equal(r.sync.status, "failed_or_unknown");
  s.close();
  s = new Store(dir, true, f.anki);
  const replay = await s.approve("a", "c", p.approval_id, true);
  assert.equal(replay.note.id, r.note.id);
  assert.equal(replay.replayed, true);
  assert.equal(f.writes, 1);
  assert.equal(syncCalls, 2);
});

test("source changes and recall signals do not mutate cards", async (t) => {
  const { s, f } = setup(t);
  const p = s.request("a", "c", change);
  const n = (await s.approve("a", "c", p.approval_id, true)).note;
  assert.equal(
    (await f.anki.sourceStatus(n.id, change.source, change.source_revision))
      .status,
    "matches_supplied_revision",
  );
  assert.equal(
    (await f.anki.sourceStatus(n.id, change.source, "b".repeat(64))).status,
    "source_changed",
  );
  assert.equal(
    (await f.anki.sourceStatus(n.id, "other", change.source_revision)).status,
    "different_source",
  );
  const page = await f.anki.learningSignals("MCP Test", 1, 5);
  assert.equal(page.notes[0].signal, "investigate_recall_or_card_quality");
  assert.equal(page.scope, "this_page_only");
  assert.equal(f.writes, 1);
});
test("pre-edit snapshot is durable, owner-bound and preserves original content", async (t) => {
  const { s, f } = setup(t);
  const p = s.request("a", "c", change);
  const n = (await s.approve("a", "c", p.approval_id, true)).note;
  const q = s.request("a", "c", {
    ...change,
    request_id: "edit-recovery",
    action: "update",
    id: n.id,
    expected_revision: n.revision,
    back: "Replacement",
  });
  const result = await s.approve("a", "c", q.approval_id, true);
  assert.equal(result.recovery_available, true);
  assert.equal(result.approval_id, q.approval_id);
  assert.deepEqual(s.recoverySnapshot("a", "c", q.approval_id).note, n);
  assert.throws(() => s.recoverySnapshot("b", "c", q.approval_id), /owner/);
  assert.throws(() => s.recoverySnapshot("a", "other", q.approval_id), /owner/);
  assert.throws(
    () => s.recoverySnapshot("a", "c", p.approval_id),
    /No pre-edit/,
  );
  assert.deepEqual(result.note.cards, n.cards);
});
