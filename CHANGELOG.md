# Changelog

## 2026.12.10 — Installable npm package

- Publish a restricted npm artifact with CLI setup, token management, serving and explicit provisioning.
- Install a pinned npm version in the MCP container; keep the official Anki core runtime separate.
- Add packed-artifact installation checks and tagged npm publication with provenance.

## Unreleased

- Document public self-hosting app onboarding, per-user URL/token isolation, verification limits and troubleshooting.

- Negotiate AnkiWeb regional endpoints before full sync; verify server media state and retain download-only initialization.


- Replace the VPS desktop/Xvfb/VNC setup with the official headless Anki core and a small private bridge.
- Keep the MCP in TypeScript; add terminal-only login and explicit full-sync commands.
- Test real core persistence, absence of Qt, media synchronization and two-way collection sync using a disposable local server.
- Preserve optional protobuf auth fields so missing timeouts retain their defaults.


- Replace synthetic example tools with guarded AnkiConnect reads and source-linked create/update operations.
- Persist exact approvals and running/uncertain/completed receipts in SQLite; reconcile lost responses without duplicate writes.
- Add opt-in sync before/after writes and separate sync/delivery results.
- Add persistent headless Linux Anki runtime, operator-only account CLI, health checks, provisioning and real-MCP acceptance scripts.
- Verify real VPS mutations and restart persistence; document remaining AnkiWeb/device acceptance.


## Unreleased

- Create the Anki development project from mcp-template; customize identity, setup skill and integration scope. Source-service tools are not implemented yet.

- Add a portable setup skill for agents adapting and deploying the MCP starter.

## 2026.12.8 — 2026-12-08

- Initial portable TypeScript MCP starter with HTTP and stdio.
- Shared tool catalog, read-only defaults, scoped revocable tokens, YAML configuration.
- SQLite exact-operation approvals, revision checks, audit events and durable replay receipts.
- Optional authenticated ChatGPT gateway with encrypted per-user connection settings.
- Synthetic transport, isolation and gateway security tests; documented integration boundaries.

### Connected learning and recovery

- Added portable resume, recall, interview, capture, research and recovery workflows through MCP discovery.
- Added paginated learning signals using real scheduling counters, explicitly distinct from mastery or review history.
- Added caller-evidence source revision comparisons without mounting private vaults.
- Preserved pre-edit snapshots in SQLite schema 2; exposed owner/chat-bound reads and receipt recovery IDs.
- Added regression and real HTTP/stdio checks; existing external-write reconciliation remains intact.

- Gateway accepts portable HTTPS service paths; changing paths clears the destination-bound token.
