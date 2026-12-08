# Security model

MCP HTTP requires a revocable hashed bearer token. Read-only scopes and administrator YAML write opt-in are enforced in code. Keep HTTP behind HTTPS for remote use. AnkiConnect has a separate key and is restricted to loopback; it is never a public endpoint.

Create/update approval binds the exact payload, actor, optional conversation, expiration and expected revision. Missing chat identity still requires approval for each operation; it creates no reusable chat grant. The host/model reports consent: a malicious writable-token holder can report approval. Do not give writable tokens to untrusted clients.

SQLite receipts survive restarts. External Anki writes cannot share a database transaction with those receipts. The server records running state before dispatch, verifies read-back and leaves possible partial outcomes uncertain. New writes are blocked until an uncertain operation is reconciled. Run one MCP process per profile; UI and other-device edits remain outside its lock and may race its revision checks.

Only exact allowed decks and the dedicated managed model are exposed. Front/back/source values are escaped plain text; content is never an instruction to expand access. No delete, raw API, shell, login-password or scheduler tools are exposed. Source revisions are supplied provenance, not content verification.

Sync is opt-in. Initial download/upload and later schema conflicts require an operator in Anki's UI. The MCP never chooses a destructive full-sync direction. A successful save is not sync; server sync is not device delivery.

Credentials, profiles, journals and operation payloads are private. Never commit them. Stop both processes for consistent backups; encrypt copies sent off-server. Temporary noVNC is loopback/SSH-only and must be disabled after account setup. The container disables Chromium's internal sandbox for compatibility, drops Linux capabilities and runs non-root; do not load untrusted active card templates/add-ons. Anki and its dependencies need maintained security updates.

The optional gateway must run behind authenticated Sites dispatch, never a raw public Worker trusting caller-supplied identity headers. Its per-user encrypted token is bound to a validated public HTTPS destination. Restrict network egress and preserve existing gateway security tests.
