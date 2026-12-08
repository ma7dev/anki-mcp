# Run Anki on a VPS

A VPS can run Anki continuously with a virtual display. The MCP code is TypeScript; Python/Qt belong to the actual Anki application. AnkiWeb remains the sync service. This is not a replacement Anki sync server.

## Prepare

Use a Linux amd64 host with Docker Compose. This slice was tested with Anki 26.5 and AnkiConnect commit `1f872f9ea7149dc29b362971b4e22dc67a22e41a`. Dependencies are recorded in `deploy/requirements.lock`; pin/update them deliberately and rerun acceptance tests. Runtime/container packages need ongoing security updates.

```sh
mkdir -p .state/anki/{profile,mcp,config}
chmod 700 .state/anki .state/anki/{profile,mcp,config}
openssl rand -hex 32 > .state/anki/config/anki-key
chmod 600 .state/anki/config/anki-key
cp config/server.example.yaml .state/anki/config/server.yaml
# In that YAML: state: /state, host: 0.0.0.0, key_file: /config/anki-key.
# Keep writes and synchronization off until initial account setup is verified.
sudo chown -R 1000:1000 .state/anki
docker compose -f deploy/compose.yaml build
docker compose -f deploy/compose.yaml up -d
```

The MCP shares Anki's network namespace; AnkiConnect stays on loopback. Only MCP port 18743 is published to the **host's loopback**. Put an authenticated HTTPS reverse proxy in front of `/mcp` for remote clients. Both services run as UID 1000 with capabilities dropped and resource limits. The Chromium sandbox is disabled inside this constrained container for compatibility: do not install untrusted add-ons or open untrusted active card templates in it.

## Connect an existing AnkiWeb collection

1. Sync the device containing the authoritative cards to AnkiWeb. Preserve a complete collection export, including scheduling and media, before any first-sync overwrite decision.
2. Start a **fresh separate production profile**; never sign the synthetic test profile into your real account. Do not copy or merge collection SQLite files while Anki runs.
3. Temporarily enable the operator desktop:

   ```sh
   docker compose -f deploy/compose.yaml -f deploy/admin.yaml up -d --force-recreate
   ssh -N -L 16080:127.0.0.1:16080 user@your-server
   ```

   Open `http://127.0.0.1:16080/vnc.html` on the operator laptop and connect. The desktop is protected by SSH and loopback binding, not a public login page. Never bind port 16080 or VNC port 5900 publicly.
4. In Anki click **Sync**, sign in, and choose **Download from AnkiWeb** when AnkiWeb is authoritative. A download overwrites only this fresh server collection. If the two sides contain unique data, stop and reconcile instead. Wait for collection and media sync to complete. Never send your password to an MCP tool.
5. Set the exact allowed decks in YAML, then provision the source-linked model:

   ```sh
   docker compose -f deploy/compose.yaml exec mcp node scripts/provision.mjs /config/server.yaml
   ```

   A model/schema change can require another full sync. Resolve it explicitly while the console is available, after checking the collection is complete. Then enable writes/sync in YAML as appropriate, issue a client token and restart MCP.
6. Disable the console:

   ```sh
   docker compose -f deploy/compose.yaml up -d --force-recreate
   ```

   Close the temporary SSH tunnel. Verify unauthorized requests return 401, authenticated reads work, and ports 8765/5900/6080 are not exposed publicly.

## Acceptance

| Check | Required evidence |
|---|---|
| Save | Approved synthetic create and update read back from real Anki |
| Retry | Same request ID returns original note, not a duplicate |
| Scheduling | Card IDs, reps, lapses and interval remain unchanged by edits |
| Persistence | Restart Anki and MCP, read the same note and receipt |
| Sync | Server sync completes; then phone sync shows the exact marker |
| Return trip | Edit the marker on the phone, sync phone then server, read the changed field |
| Reviews | Only inspect actual user reviews; never simulate answers in the real collection |

`npm test` uses mocks plus real MCP HTTP/stdio clients. `scripts/smoke-live.mjs` tests real Anki only when `ANKI_SYNTHETIC_TEST=yes`, `ANKI_MCP_TOKEN_FILE` points to a private token file, and the isolated profile has a provisioned `MCP Test` deck. It leaves one synthetic note for inspection. Do not run it against your real account.

On 2026-12-08, the isolated VPS test passed create/read/list/update, duplicate replay, stale-edit rejection, scheduling preservation and restart persistence. AnkiWeb and phone delivery were not yet verified; account setup is a separate acceptance step.

## Recovery and moving servers

Stop MCP and Anki before copying the complete profile, media, MCP SQLite directory and credentials over encrypted transport. Preserve ownership and SQLite sidecars. Restore into a separate profile first. No scheduled backups or retention deletion are configured by this project. Existing Anki automatic profile backups do not replace an off-server restore test.

An uncertain receipt blocks further writes. `reconcile_operation` only reads back; it never repeats a write. If it remains uncertain, inspect the named operation and actual Anki note before operator recovery. Do not delete receipts to force a retry. For a failed post-write sync, use `sync_anki` after resolving the cause; do not recreate the card.
