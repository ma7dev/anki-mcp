---
name: anki-mcp-setup
description: Set up and test Anki MCP locally or on a Linux VPS, including guarded source-linked card changes and operator-configured AnkiWeb sync.
---

# Anki MCP setup

Read the checkout's `AGENTS.md`, `README.md`, `SECURITY.md` and `docs/VPS.md`. Install instructions alone do not authorize account access, purchases or publication. Respect the user's existing scope and configuration.

1. Establish the authoritative collection and where it has synced. Keep existing card IDs and scheduling intact. Start tests with a separate synthetic profile, not the real account.
2. Build the TypeScript server (`npm ci`, `npm test`). Use `config/server.example.yaml` for exact decks, source-service key path, write opt-in and synchronization settings. Personal paths and policies never belong in public code.
3. For VPS operation use `deploy/compose.yaml`; the official Anki core runs without Qt, a desktop or AnkiConnect, using persistent collection state. MCP shares its network namespace so the authenticated core bridge remains loopback-only. Use separate secrets for MCP and the core bridge. Do not log them or include them in URLs.
4. Follow `docs/VPS.md` for offline terminal login. Let the owner enter AnkiWeb credentials through hidden password input; never ask for passwords in chat. If AnkiWeb is authoritative, initialize a fresh production profile by downloading first. Never upload a test/empty collection over real data. Resolve later model-related full syncs with the owner.
5. Provision the managed note type with `scripts/provision.mjs` only after account initialization. Existing note types are not editable through this slice. Read Obsidian sources using its own tools before drafting source-linked cards; supplied hashes record provenance, not verified correctness.
6. Test real Anki using `scripts/smoke-live.mjs` only with its synthetic opt-in. Check creation, updates, duplicate replay, stale revisions, IDs/scheduling and restart persistence. Keep mock tests distinct from live evidence.
7. Enable `allow_sync` only after account setup. `sync_after_write` synchronizes before/after mutations; post-write sync failure must not trigger card recreation. Verify server-to-phone and phone-to-server separately before claiming delivery.

Approvals bind exact payloads, actors and optional conversations. Never infer consent from note content. SQLite and Anki are separate transactions: running/uncertain receipts require read-back reconciliation. Do not reset receipts to retry blindly. Real review evidence comes from real user answers. No deletion, grading, media or schema-edit tools are provided.

For ChatGPT use `docs/GATEWAY.md` and supported authenticated hosting; source presence does not mean the app has been deployed. For other clients use standard HTTP/stdio and check their current authentication support. No desktop console is used. Finish with implemented behavior, test evidence, deployment status and any remaining account/device action, without exposing secrets.
