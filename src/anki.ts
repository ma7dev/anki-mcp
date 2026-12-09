import { createHash } from "node:crypto";
export const VERSION = "2026.12.10";
export const MODEL = "MCP Source Basic v1";
export const hash = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
export const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("\n", "<br>");
export type AnkiConfig = {
  backend?: "headless" | "ankiconnect";
  url: string;
  key: string;
  allowed_decks: string[];
  allow_sync: boolean;
  sync_after_write: boolean;
};
export class Anki {
  constructor(readonly config: AnkiConfig) {
    const u = new URL(config.url);
    if (
      u.protocol !== "http:" ||
      !["127.0.0.1", "[::1]", "localhost"].includes(u.hostname) ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      u.pathname !== "/"
    )
      throw Error("Anki bridge must use a loopback HTTP URL");
  }
  async api(
    action: string,
    params: Record<string, unknown> = {},
  ): Promise<any> {
    let r: Response;
    try {
      r = await fetch(this.config.url, {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          version: 6,
          key: this.config.key,
          params,
        }),
        signal: AbortSignal.timeout(action === "sync" ? 120000 : 15000),
      });
    } catch {
      throw Error(
        "Anki bridge unavailable or outcome unknown; reconcile before retrying",
      );
    }
    if (!r.ok) throw Error("Anki bridge HTTP failure");
    const reader = r.body!.getReader();
    let size = 0;
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2 * 1024 * 1024) {
        await reader.cancel();
        throw Error("Anki bridge response exceeds budget");
      }
      chunks.push(value);
    }
    let data;
    try {
      data = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      throw Error("Invalid Anki bridge response");
    }
    // Do not forward raw upstream errors (they can contain private content).
    if (data.error === "full_sync_required_operator_action")
      throw Error(
        "Full sync requires an explicit offline operator command; no overwrite direction was selected",
      );
    if (data.error === "authentication_required")
      throw Error(
        "AnkiWeb authentication is required; use the operator terminal login",
      );
    if (data.error)
      throw Error(
        action === "sync"
          ? "Sync failed: check authentication, network or required operator full sync"
          : "Anki bridge rejected operation",
      );
    return data.result;
  }
  deck(deck: string) {
    if (!this.config.allowed_decks.includes(deck))
      throw Error("Deck denied by policy");
    return deck;
  }
  async status() {
    const version = await this.api("version");
    const decks = await this.api("deckNames");
    return {
      status: "healthy",
      runtime: this.config.backend ?? "ankiconnect",
      bridge_protocol_version: version,
      decks: decks.filter((d: string) => this.config.allowed_decks.includes(d)),
      allow_sync: this.config.allow_sync,
      sync_after_write: this.config.sync_after_write,
      device_delivery_verified: false,
    };
  }
  async read(id: number) {
    const rows = await this.api("notesInfo", { notes: [id] });
    const n = rows[0];
    if (!n?.noteId || n.modelName !== MODEL)
      throw Error("Managed note not found");
    const cards = await this.api("cardsInfo", { cards: n.cards });
    if (
      !cards.length ||
      cards.some((c: any) => !this.config.allowed_decks.includes(c.deckName))
    )
      throw Error("Deck denied by policy");
    const fields = Object.fromEntries(
      Object.entries(n.fields).map(([k, v]: [string, any]) => [k, v.value]),
    );
    const result = {
      id: n.noteId,
      fields,
      revision: hash([
        fields,
        n.tags.slice().sort(),
        cards.map((c: any) => [c.cardId, c.deckName]),
      ]),
      cards: cards.map((c: any) => ({
        id: c.cardId,
        deck: c.deckName,
        reps: c.reps,
        lapses: c.lapses,
        interval: c.interval,
        due: c.due,
        queue: c.queue,
        type: c.type,
      })),
    };
    if (Buffer.byteLength(JSON.stringify(result)) > 100000)
      throw Error("Note exceeds response budget");
    return result;
  }
  async list(deck: string, after: number, limit: number) {
    this.deck(deck);
    const ids: number[] = await this.api("findNotes", {
      query: `deck:"${deck}" -deck:"${deck}::*" note:"${MODEL}"`,
    });
    const sorted = ids.filter((id) => id > after).sort((a, b) => a - b);
    const notes: any[] = [];
    for (const id of sorted) {
      const n = await this.read(id);
      if (!n.cards.every((c: any) => c.deck === deck)) continue;
      if (
        notes.length >= limit ||
        Buffer.byteLength(JSON.stringify([...notes, n])) > 120000
      )
        return { notes, next_cursor: notes.at(-1)?.id ?? after };
      notes.push(n);
    }
    return { notes, next_cursor: null };
  }
  async sourceStatus(id: number, source: string, revision: string) {
    const note = await this.read(id);
    const sameSource = note.fields.Source === escape(source);
    return {
      id,
      source,
      stored_source: note.fields.Source,
      stored_revision: note.fields.SourceRevision,
      supplied_revision: revision,
      status: !sameSource
        ? "different_source"
        : note.fields.SourceRevision === revision
          ? "matches_supplied_revision"
          : "source_changed",
      independently_verified: false,
    };
  }
  async learningSignals(deck: string, after: number, limit: number) {
    const page = await this.list(deck, after, limit);
    return {
      notes: page.notes.map((n) => ({
        id: n.id,
        source: n.fields.Source,
        source_revision: n.fields.SourceRevision,
        cards: n.cards,
        signal: n.cards.some((c: any) => c.lapses > 0)
          ? "investigate_recall_or_card_quality"
          : n.cards.every((c: any) => c.reps === 0)
            ? "not_reviewed"
            : "no_lapse_signal",
      })),
      next_cursor: page.next_cursor,
      scope: "this_page_only",
      interpretation:
        "Scheduling counters are not mastery, recent review history, or proof of a conceptual gap. Read the source and inspect card quality before proposing changes.",
    };
  }
  async findOperation(id: string) {
    return this.api("findNotes", {
      query: `note:"${MODEL}" "OperationId:${id}"`,
    }) as Promise<number[]>;
  }
  fields(c: any, operation: string) {
    return {
      Front: escape(c.front),
      Back: escape(c.back),
      Source: escape(c.source),
      SourceRevision: c.source_revision,
      OperationId: operation,
    };
  }
  async sync() {
    if (!this.config.allow_sync)
      throw Error("Sync disabled in YAML until account setup is verified");
    await this.api("sync");
    return { status: "completed", device_delivery_verified: false };
  }
}
