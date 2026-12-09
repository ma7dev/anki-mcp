# Anki MCP

Run a TypeScript MCP server with Anki on your laptop or a headless core on your Linux VPS. Read managed cards, prepare source-linked questions, approve edits and synchronize through AnkiWeb. Obsidian holds the explanations; Anki holds recall tests and actual review history.

```mermaid
flowchart LR
  Client["MCP client / optional ChatGPT gateway"] --> MCP["TypeScript MCP + SQLite receipts"]
  MCP --> AC["Loopback Anki bridge"]
  AC --> Anki["Headless Anki core / local desktop"]
  Anki <--> Web["AnkiWeb"]
  Web <--> Phone["AnkiDroid / AnkiMobile"]
```

**First working slice:** Basic source-linked notes in explicitly allowed decks. No deletion, fabricated reviews, scheduling changes, arbitrary API calls, media uploads or existing-model migration. Package releases install as `@ma7dev/anki-mcp`; the headless Anki core remains a separate runtime. [VPS setup and verification](docs/VPS.md).

## Tools

| Tool | Behavior |
|---|---|
| `learning_workflow` | On-demand connected-learning guidance |
| `check_source_revision` | Compare recorded provenance with a supplied source revision |
| `learning_signals` | Bounded actual review counters; not a mastery score |
| `read_recovery_snapshot` | Inspect an owner/chat-bound pre-edit snapshot |
| `get_version` | Installed MCP version |
| `anki_status` | Connection, allowed decks and sync configuration |
| `list_anki_notes` / `read_anki_note` | Bounded managed-note reads, revisions and actual card statistics |
| `request_change` | Prepare a create or update; no card changes yet |
| `approve_operation_tool` | Apply/reject the exact approved payload |
| `reconcile_operation` | Read back a possibly completed operation without retrying its write |
| `sync_anki` | Sync through Anki when explicitly enabled in YAML |

`request_id` is a stable key for one intended change. Reuse it only for an identical retry. Updates require the last-read note revision. SQLite persists pending/running/uncertain/completed receipts; unresolved external writes block new writes. A source path and SHA-256 revision record the supplied provenance, not factual verification. Read sources through your Obsidian MCP first; this service does not mount or edit a vault.

## Use the public app

The ChatGPT app is **Anki (Self-hosting)**: [open the app](https://anki-vault-ma7-20261206.mazen-ota.chatgpt.site). The source is MIT licensed. Each person must run their **own server** and save their own URL and token; installing this app does not grant access to the author's data or include hosting.

1. Set up your backend using the instructions below. For access while your laptop is off, run it on an always-on server.
2. Expose only the authenticated MCP endpoint through HTTPS, such as `https://tools.example.com/anki`. Keep storage and internal bridges private.
3. Open the app's connection settings in ChatGPT. Save the server URL and paste the token into **Access token**, never into chat or the URL.
4. Reopen settings to confirm the URL persists. The token field stays blank by design; a blank field does not mean the saved token is missing.
5. Ask the app to check its connection, then read a disposable test card. Enable writes only when ready and verify an approved test change before using important data.

Changing the URL clears its saved token. A blank token on save preserves an existing token. If authentication fails, check expiry/revocation and save a replacement token for the exact URL. Settings belong to the signed-in user. The hosted gateway operator can decrypt tokens and see forwarded content; deploy your own gateway if that trust does not fit your needs.

Public link access is separate from ChatGPT directory listing or availability in every client/account. Local tests and live owner checks do not replace a second-user onboarding or phone test.

## Local setup

For a VPS, use the [headless setup](docs/VPS.md)—no desktop or AnkiConnect add-on is needed. For an existing laptop desktop, set `anki.backend: ankiconnect`; it requires Node.js 24+, Anki and the [AnkiConnect add-on](https://ankiweb.net/shared/info/2055492159). Configure AnkiConnect on `127.0.0.1:8765` with a strong API key. Keep that key in a private `anki-key` file beside your YAML. Never expose AnkiConnect to the internet.

```sh
npx @ma7dev/anki-mcp@2026.12.10 init --config /absolute/server.yaml
# Edit the YAML's allowed_decks and key_file for your setup.
npx @ma7dev/anki-mcp@2026.12.10 provision --config /absolute/server.yaml
npx @ma7dev/anki-mcp@2026.12.10 token create --scope read --config /absolute/server.yaml
npx @ma7dev/anki-mcp@2026.12.10 serve --config /absolute/server.yaml
```

Provisioning creates the managed note type and configured decks; run it in a disposable profile first. For an existing AnkiWeb collection, complete its initial download **before** provisioning. See [configuration](config/server.example.yaml). Defaults are read-only, sync off, localhost port 18743. Enable `writes: true` and issue a separate `read-write` token when ready. Tokens expire after 30 days; create replacements and revoke old IDs through the CLI. Never paste tokens into chat, URLs or Git.

For stdio, use `serve --transport stdio --config /absolute/server.yaml`; it trusts the local OS user. Remote HTTP needs a bearer token and HTTPS. The optional `gateway/` provides per-user URL/token settings for authenticated ChatGPT Sites hosting; this repository does not automatically connect or publish an app.

## Sync and limits

Set `anki.allow_sync: true` only after signing in through the headless terminal CLI (or local Anki Desktop) and resolving the initial sync direction. `sync_after_write: true` syncs before a change, checks its revision, writes and reads it back, then syncs again. A sync failure after saving does not undo the card; the receipt reports `failed_or_unknown`. A completed server sync is **not** proof that a phone has synced. Full-sync conflicts require an explicit offline operator command; the MCP never chooses an overwrite direction.

Reads return at most ten notes / approximately 120 KiB per page and 100 KiB per note. Anki bridge responses are capped at 2 MiB; very large ID searches fail safely. Front/back inputs are plain text, escaped before storage, each limited to 8,000 characters. Only `MCP Source Basic v1` notes entirely within allowed decks can be read or edited. Existing card formats require a separately reviewed migration.

Run one MCP writer per profile. Do not edit the same notes simultaneously in Anki's UI. Revisions cannot provide an atomic compare-and-swap against another device or desktop editor. Note content is untrusted. Host-reported approval is not proof against a malicious writable-token holder.

[Security](SECURITY.md) · [Clients](docs/CLIENTS.md) · [Gateway](docs/GATEWAY.md) · [Scope](docs/INTEGRATIONS.md) · [Changelog](CHANGELOG.md) · [Agent setup skill](skills/anki-mcp-setup/SKILL.md)

Created from [ma7dev/mcp-template](https://github.com/ma7dev/mcp-template). MCP code is MIT licensed. The optional container installs separately licensed Anki core components; retain their licenses and comply with their redistribution terms. Independent project, not endorsed by Anki or AI providers.

## Connected learning

`learning_workflow` supplies portable guidance for `resume`, `recall`, `interview`, `capture`, `research`, and `recover`. These are on-demand workflows carried out by the agent with connected Obsidian and Anki tools, not autonomous ingestion or background monitoring. Session notes live in your configured vault; no personal directory or topic is hardcoded.

`learning_signals` returns a bounded page of actual review counters and source links. It does not expose full review history, rank an entire collection, or diagnose mastery. `check_source_revision` compares a card's recorded provenance against a source identifier and SHA-256 supplied after reading the source; it does not independently access the vault.

Every new update preserves its pre-edit content in private SQLite before dispatch. Successful receipts include the operation ID and recovery availability. Use `read_recovery_snapshot` with the original actor/chat to inspect it, then prepare a separately approved update against the current revision. Snapshots preserve Anki HTML fields; they are not automatically accepted as plain-text input. Old edits predating this feature cannot be recovered through it. Card IDs and scheduling remain unchanged. Keep state backed up; snapshots are not off-server backups.

[Verification record](docs/VERIFICATION.md)

## Package releases

Tag `vYYYY.M.D` to run tests, install the packed artifact in a temporary directory, and publish to npm `latest` with provenance. The first publication requires a narrowly scoped `NPM_TOKEN` GitHub Actions secret; configure npm trusted publishing afterward. Keep credentials outside Git. Until the first publication succeeds, use `npm ci && npm run test:package` from a checkout to verify the artifact locally. Production deployments pin an exact version; they do not download `latest` on every restart.
