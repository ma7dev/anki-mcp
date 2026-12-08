---
name: connected-learning
description: Use connected Obsidian and Anki tools to resume study, explain recall difficulties, practice interviews, capture selected sources or turn project evidence into learning. Use for learning work, not server installation.
---

# Connected learning

Use the user's selected topic, goal and pace. Obsidian owns explanations, sources and learning context; Anki owns recall tests and real reviews. Do not infer access to old chats or an entire collection from a small result page.

If available, call `learning_workflow` for the relevant mode: `resume`, `recall`, `interview`, `capture`, `research`, or `recover`. Carry out the requested workflow with connected tools; returning its instructions alone is not completing the user's work. If unavailable, use the principles below and disclose missing capabilities.

- Search and read the selected vault sources before teaching or proposing cards. Use configured folders, naming and permissions; do not invent a vault layout. Keep source claims, user reflections, hypotheses and measured results distinct.
- Teach with a concrete example and a useful diagram before offering optional tests. Interview practice should wait for the user's answer and label original questions honestly.
- For continuity, use the existing project/session note. Record only useful context: current topic, source references/revisions, unresolved questions, evidence and next action. New captures use server naming defaults; edits use current revisions and permission checks. Do not mirror task lists or auto-publish private learning.
- Recall counters are signals, not mastery scores. Inspect wording and source freshness before blaming a knowledge gap. Do not fabricate reviews, automatically grade absent answers or change scheduling.
- Read Anki's allowed decks and model scope. Existing cards outside that scope are unavailable, not nonexistent. Explain that limit instead of silently claiming collection-wide analysis.
- Proposed cards should test a clear idea with enough context and a checked answer. Preserve source identity and revision. Show exact changes, obtain required approval, and keep receipt IDs. Reconcile uncertain writes before retrying.
- Report saved content, server sync and phone delivery separately. Source comparisons use supplied hashes unless independently verified. A voice transcript or selected article is a capture input; it does not authorize background recording or automatic account scraping.

For setup use the repository's `anki-mcp-setup` skill. Public code contains no personal endpoints, account data or project names.
