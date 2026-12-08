/** Portable guidance; vault paths and study choices are supplied by the user. */
export const workflows = {
  resume: {
    purpose:
      "Resume learning from durable vault context without assuming access to earlier chats.",
    steps: [
      "Find the selected project's overview and latest session note through Obsidian search. Read only relevant sections.",
      "Summarize the last topic, sources, unresolved questions and proposed next action. Distinguish evidence from old plans.",
      "Teach directly with one concrete example and a diagram where useful. Offer testing only when wanted.",
      "At the user's requested checkpoint, save a short session note: topic, source paths and revisions, explanation reached, unresolved questions, artifacts and next action. Follow server defaults for new captures; obtain required approval for updates. Read back the saved note.",
    ],
  },
  recall: {
    purpose:
      "Connect actual Anki recall signals to explanations without claiming mastery.",
    steps: [
      "Read anki_status and use learning_signals for a selected allowed deck. Follow cursors only within the requested scope; a page is not a collection-wide ranking.",
      "Inspect a selected card and read its Obsidian source. Check source revision when a fresh SHA-256 is available.",
      "Consider ambiguous wording, multiple facts, outdated sources and prerequisites before inferring a conceptual gap. Unreviewed means unknown.",
      "Explain the mechanism with a worked example. Propose a focused card repair only when useful; request exact approval, preserve card IDs and scheduling, and report save and sync separately.",
    ],
  },
  interview: {
    purpose:
      "Practice technical reasoning with optional, evidence-based feedback.",
    steps: [
      "Use the chosen role, topic and difficulty plus existing project notes. Label original practice questions as original; attribute reported company questions only to verified sources.",
      "Give one concrete scenario with constraints. Let the user answer before revealing the solution; ask follow-ups about assumptions, measurements, alternatives and failure modes.",
      "Evaluate correctness, reasoning, trade-offs and communication separately with evidence from the answer. Do not infer employment outcomes or mastery.",
      "With the user's intent to save, record the scenario, their answer, feedback and useful references privately in Obsidian. Offer cards only for worthwhile recall points; never manufacture Anki review events.",
    ],
  },
  capture: {
    purpose:
      "Connect selected reading and user-provided voice transcripts to existing knowledge.",
    steps: [
      "Use the source URL/text or voice transcript supplied in this chat. Do not claim background microphone access, complete watch history or automatic Kindle extraction.",
      "Read the primary source when accessible; if only an excerpt/transcript is available, label that boundary. Search for the source URL or identifier before creating a duplicate.",
      "Separate source claims, the user's reflections and agent interpretation. Preserve quotes, attribution and uncertainty. Connect relevant existing concepts rather than inventing hubs.",
      "Create a source capture through the configured Obsidian inbox tool. Let the server generate its name and time. Preserve user annotations; updates require current revision and applicable permission. Return the saved path and sync evidence.",
    ],
  },
  research: {
    purpose:
      "Turn a project result into an explanation, experiment or talk draft.",
    steps: [
      "Read the selected project overview, actual result artifact and relevant source. For evaluation results, distinguish bad references, parsing, scoring and model behavior.",
      "Explain one observed failure with a concrete example. Mark proposed causes as hypotheses and propose a discriminating check.",
      "Save private evidence and reusable explanation in their configured homes. Prepare a sanitized talk or article draft only when requested; strip private project and employer details.",
      "Link the result, explanation and optional recall cards. Saving a draft never authorizes publication, paid runs, or changes to task systems.",
    ],
  },
  recover: {
    purpose:
      "Recover prior content without overwriting newer edits or changing scheduling.",
    steps: [
      "For an Anki edit, use the receipt approval_id with read_recovery_snapshot under its original actor/chat identity. Older edits may have no snapshot.",
      "Read the current note and compare with the stored pre-edit content. Snapshot fields are escaped Anki HTML; decode only the supported plain-text representation before preparing a change. If arbitrary HTML or input limits prevent lossless restoration, stop for operator recovery.",
      "Prepare a new update using the current revision and restored front/back/source fields. Show the exact change and request approval. Never reuse an old update's revision or alter scheduling.",
      "Read back, report the new operation receipt and sync status. For Obsidian recovery use its supported journal/operator recovery procedure; do not bypass its permission policy.",
    ],
  },
} as const;
