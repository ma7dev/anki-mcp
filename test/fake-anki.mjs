import { Anki, MODEL } from "../dist/anki.js";
import { createServer } from "node:http";
export function fixture() {
  const anki = new Anki({
    url: "http://127.0.0.1:8765",
    key: "x".repeat(32),
    allowed_decks: ["MCP Test"],
    allow_sync: false,
    sync_after_write: false,
  });
  const notes = new Map();
  let next = 1700000000000;
  let writes = 0;
  let failAfter = false;
  anki.api = async (action, p = {}) => {
    if (action === "version") return 6;
    if (action === "deckNames") return ["MCP Test", "Private"];
    if (action === "findNotes")
      return [...notes.values()]
        .filter(
          (n) =>
            !p.query.includes("OperationId:") ||
            p.query.includes(n.fields.OperationId.value),
        )
        .map((n) => n.noteId);
    if (action === "notesInfo") return p.notes.map((id) => notes.get(id) || {});
    if (action === "cardsInfo")
      return p.cards.map((id) => ({
        cardId: id,
        deckName: "MCP Test",
        reps: 7,
        lapses: 1,
        interval: 3,
        due: 4,
        queue: 2,
        type: 2,
      }));
    if (action === "addNote") {
      const id = ++next;
      notes.set(id, {
        noteId: id,
        modelName: MODEL,
        fields: Object.fromEntries(
          Object.entries(p.note.fields).map(([k, value]) => [k, { value }]),
        ),
        cards: [id + 100],
        tags: p.note.tags,
      });
      writes++;
      if (failAfter) {
        failAfter = false;
        throw Error("timeout after commit");
      }
      return id;
    }
    if (action === "updateNoteFields") {
      const n = notes.get(p.note.id);
      for (const [k, value] of Object.entries(p.note.fields))
        n.fields[k] = { value };
      writes++;
      return null;
    }
    if (action === "sync") throw Error("No sync auth");
    throw Error("Unexpected action: " + action);
  };
  return {
    anki,
    notes,
    get writes() {
      return writes;
    },
    failNext() {
      failAfter = true;
    },
  };
}
export async function serveFake() {
  const f = fixture();
  const server = createServer(async (req, res) => {
    let s = "";
    for await (const c of req) s += c;
    const a = JSON.parse(s);
    try {
      res.end(
        JSON.stringify({
          result: await f.anki.api(a.action, a.params),
          error: null,
        }),
      );
    } catch {
      res.end(JSON.stringify({ result: null, error: "failure" }));
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    server,
    url: `http://127.0.0.1:${server.address().port}`,
    fixture: f,
  };
}
export const change = {
  request_id: "first",
  action: "create",
  deck: "MCP Test",
  front: "What is this?",
  back: "A synthetic fixture.",
  source: "fixture://test",
  source_revision: "a".repeat(64),
};
