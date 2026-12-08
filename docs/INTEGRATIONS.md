# Anki implementation plan

Obsidian stores the knowledge and explanations. Anki stores questions, answers and actual review evidence. This repository currently runs only the template's synthetic item example.

| Stage | Deliverable | Acceptance |
|---|---|---|
| First slice | Read-only AnkiConnect status, allowed decks and bounded managed-note lookup | Mock fixtures plus an opt-in separate Anki test profile; failures never expose keys |
| Source-linked cards | Read selected Obsidian sources, draft/create/update cards with stable source IDs and revisions | Approval, duplicate reconciliation and unchanged card IDs/scheduling on content updates |
| Review and analysis | Actual answers, review counts and observed gaps | Never fabricate reviews or equate repetition counts with mastery |
| Deletion | Explicitly approved deletion with verified recovery strategy | No bulk/permanent deletion until recovery and approval tests exist |
| Always-on runtime | Server-hosted Anki runtime and synchronized collection | Independently verify AnkiWeb/AnkiDroid round trip; API success is not device delivery |

Reuse reviewed adapter logic from existing work where available, but do not import private configuration, source notes, cards, account details or runtime state. Do not publish an existing private proof of concept wholesale. Keep AnkiConnect loopback-only; its key is separate from the MCP client token. Never edit or Git-merge Anki's collection SQLite directly.

External Anki operations cannot commit atomically with this server's SQLite receipts. Implement durable pending/running/uncertain states and read-back reconciliation before writes. Do not automatically retry timeouts after a possible successful card creation. Preserve note/card identity and scheduling on updates. A source revision proves provenance, not factual correctness.

The domain adapter should replace `list_items` and the example mutation tools, with schemas shared through `src/catalog.ts`. No source credentials, real collection mutation, sync or deployment is performed by cloning this repo.
