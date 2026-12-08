// Opt-in: use ONLY an isolated synthetic collection. Keeps the fixture for inspection.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
if (process.env.ANKI_SYNTHETIC_TEST !== "yes")
  throw Error("Set ANKI_SYNTHETIC_TEST=yes only for a disposable profile");
const url = process.env.ANKI_MCP_URL || "http://127.0.0.1:18743/mcp";
const token = fs.readFileSync(process.env.ANKI_MCP_TOKEN_FILE, "utf8").trim();
const client = new Client({ name: "synthetic-acceptance", version: "1" });
await client.connect(
  new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  }),
);
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  if (r.isError) throw Error(JSON.stringify(r.content));
  return r.structuredContent;
};
try {
  assert.equal((await client.listTools()).tools.length, 8);
  const version = await call("get_version");
  const status = await call("anki_status");
  const seed = process.env.ANKI_TEST_ID || "server-smoke-v1";
  const c = {
    request_id: seed,
    action: "create",
    deck: "MCP Test",
    front: `What verifies ${seed}?`,
    back: "A read-back through the real Anki runtime on the VPS.",
    source: "fixture://vps-acceptance",
    source_revision: createHash("sha256")
      .update("synthetic fixture")
      .digest("hex"),
  };
  let pending = await call("request_change", c);
  const before = pending.saved
    ? pending
    : await call("approve_operation_tool", {
        approval_id: pending.approval_id,
        approve: true,
      });
  assert.equal(before.saved, true);
  const replay = await call("request_change", c);
  assert.equal(replay.note.id, before.note.id);
  assert.equal(replay.replayed, true);
  const edit = {
    ...c,
    request_id: seed + "-edit",
    action: "update",
    id: before.note.id,
    expected_revision: before.note.revision,
    back: "Updated successfully; card identity and scheduling are preserved.",
  };
  pending = await call("request_change", edit);
  const after = pending.saved
    ? pending
    : await call("approve_operation_tool", {
        approval_id: pending.approval_id,
        approve: true,
      });
  assert.equal(after.saved, true);
  assert.deepEqual(after.note.cards, before.note.cards);
  const read = await call("read_anki_note", { id: after.note.id });
  assert.equal(read.fields.Back, edit.back);
  const listed = await call("list_anki_notes", { deck: c.deck });
  assert.ok(listed.notes.some((n) => n.id === read.id));
  const stale = await call("request_change", {
    ...edit,
    request_id: seed + "-stale-" + Date.now(),
    back: "Must never apply",
  });
  const refused = await client.callTool({
    name: "approve_operation_tool",
    arguments: { approval_id: stale.approval_id, approve: true },
  });
  assert.equal(refused.isError, true);
  const sync = await client.callTool({ name: "sync_anki", arguments: {} });
  assert.equal(sync.isError, true);
  console.log(
    JSON.stringify(
      {
        version,
        status,
        create: true,
        replay_no_duplicate: true,
        update: true,
        read: true,
        list: true,
        stale_rejected: true,
        card_identity_and_scheduling_preserved: true,
        sync_disabled: true,
        note_id: read.id,
        card_ids: read.cards.map((c) => c.id),
      },
      null,
      2,
    ),
  );
} finally {
  await client.close();
}
