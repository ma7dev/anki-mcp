# Security model

MCP HTTP requires a revocable hashed bearer token. Read-only scopes and administrator YAML write opt-in are enforced in code. Keep HTTP behind HTTPS for remote use. The headless bridge (or optional local AnkiConnect) has a separate key and is restricted to loopback; it is never a public endpoint.

Create/update approval binds the exact payload, actor, optional conversation, expiration and expected revision. Missing chat identity still requires approval for each operation; it creates no reusable chat grant. The host/model reports consent: a malicious writable-token holder can report approval. Do not give writable tokens to untrusted clients.

SQLite receipts survive restarts. External Anki writes cannot share a database transaction with those receipts. The server records running state before dispatch, verifies read-back and leaves possible partial outcomes uncertain. New writes are blocked until an uncertain operation is reconciled. Run one MCP process per profile; UI and other-device edits remain outside its lock and may race its revision checks.

Only exact allowed decks and the dedicated managed model are exposed. Front/back/source values are escaped plain text; content is never an instruction to expand access. No delete, raw API, shell, login-password or scheduler tools are exposed. Source revisions are supplied provenance, not content verification.

Sync is opt-in. Initial download/upload and later schema conflicts require explicit offline operator commands. The MCP never chooses a destructive full-sync direction. A successful save is not sync; server sync is not device delivery.

Credentials, profiles, journals and operation payloads are private. Never commit them. Stop both processes for consistent backups; encrypt copies sent off-server. The headless deployment has no desktop, VNC, browser or Qt runtime. Account passwords are accepted only through hidden terminal input; only Anki's sync key/endpoint are stored in a private 0600 file. Preserve protobuf field presence when storing authentication, so an absent timeout does not become a zero timeout. Login and full-sync directions are never HTTP/MCP actions. Download refuses a nonempty local collection. Explicit full upload replaces the remote collection and requires operator verification. The core runtime holds an exclusive file lock and serves requests serially. Keep Anki's core dependencies maintained.

The optional gateway must run behind authenticated Sites dispatch, never a raw public Worker trusting caller-supplied identity headers. Its per-user encrypted token is bound to a validated public HTTPS destination. Restrict network egress and preserve existing gateway security tests.
