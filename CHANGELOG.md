# Changelog

## Unreleased

- Replace synthetic example tools with guarded AnkiConnect reads and source-linked create/update operations.
- Persist exact approvals and running/uncertain/completed receipts in SQLite; reconcile lost responses without duplicate writes.
- Add opt-in sync before/after writes and separate sync/delivery results.
- Add persistent Linux Anki runtime, private operator console, health checks, provisioning and real-MCP acceptance scripts.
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
