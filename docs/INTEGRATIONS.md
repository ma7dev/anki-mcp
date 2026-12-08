# Implemented scope

Obsidian contains explanations and sources. Anki contains source-linked recall tests and actual review history.

| Capability | Status |
|---|---|
| HTTP/stdio and optional ChatGPT gateway source | Implemented; gateway hosting is separate |
| Managed-note reads/create/update | Implemented; exact decks and dedicated Basic model only |
| SQLite approval and retry receipts | Implemented; uncertain writes require read-back reconciliation |
| Anki on a Linux VPS | Tested with a synthetic persistent profile |
| AnkiWeb sync tool / sync around writes | Implemented behind YAML opt-in; real-account acceptance required |
| Android round trip | Requires account setup and device verification |
| Existing note-type migration, rich media, deletion | Not implemented |
| Reviewing/grading cards | Not implemented; never fabricate review events |

Read selected source notes through Obsidian MCP, then supply the source identifier and revision when preparing an Anki change. This adapter preserves supplied provenance; it does not independently retrieve or validate source content. Keep deployment settings and accounts outside this public repository.
