# Project rules

Read README.md, SECURITY.md and docs/INTEGRATIONS.md before adapter work. Use disposable profiles and fixtures. Keep credentials, real cards, profiles and user-specific configuration outside Git. Run npm test before shipping; run the opt-in real-Anki acceptance only against an isolated synthetic profile.

Keep TypeScript domain logic separate from client identity. Preserve token authentication, exact mutation approval, source provenance and scheduling. External writes require durable receipts and reconciliation; never blindly retry a timeout. Do not fabricate reviews or auto-select a full-sync overwrite direction. Account and phone acceptance are separate from local API success.
