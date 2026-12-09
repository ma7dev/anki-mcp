# Headless Anki on a VPS

The server uses the official [`anki` core library](https://pypi.org/project/anki/), which wraps Anki's Rust backend. There is **no Anki Desktop, Qt, Xvfb, VNC or browser UI**. The MCP, authorization and receipts remain TypeScript; a small Python bridge calls Anki's own collection and sync APIs. AnkiWeb remains the external synchronization service used by your phone.

```mermaid
flowchart LR
  Client["MCP client"] --> MCP["TypeScript + SQLite receipts"]
  MCP --> Core["Private headless bridge + official Anki core"]
  Core <--> Web["AnkiWeb"]
  Web <--> Phone["AnkiDroid / AnkiMobile"]
```

## Prepare

Requires Linux amd64 and Docker Compose. Anki 26.5 and its core dependencies are pinned in `deploy/headless-requirements.lock`; update deliberately and rerun the integration tests. The bridge uses version-specific core APIs, including the full-sync backend API. Treat this as a maintained integration, not a stable public Anki REST API.

```sh
git clone https://github.com/ma7dev/anki-mcp.git
cd anki-mcp
mkdir -p .state/anki/{profile,mcp,config}
chmod 700 .state/anki .state/anki/{profile,mcp,config}
openssl rand -hex 32 > .state/anki/config/anki-key
chmod 600 .state/anki/config/anki-key
cp config/server.example.yaml .state/anki/config/server.yaml
# YAML: state: /state, host: 0.0.0.0, anki.key_file: /config/anki-key.
# Keep writes and synchronization disabled until account setup is checked.
sudo chown -R 1000:1000 .state/anki
export ANKI_MCP_VERSION=2026.12.10 # Must already be published on npm.
docker compose -f deploy/compose.yaml build
```

The core's authenticated bridge listens only on container loopback 8765. MCP shares its network namespace and publishes only host-loopback 18743. Use an authenticated HTTPS reverse proxy for remote MCP access. Both containers are non-root, have read-only root filesystems, dropped capabilities and bounded resources. Their persistent data lives in mounted directories.

## Sign in once, without a desktop

First sync the authoritative device to AnkiWeb. Keep a complete export of its collection, scheduling and media. Use a fresh server data directory; never sign a synthetic test collection into your real account.

```sh
# Stop both writers before running any offline account command.
docker compose -f deploy/compose.yaml stop mcp anki
docker compose -f deploy/compose.yaml run --rm --no-deps anki login
```

Enter the email and password in the terminal. The password is hidden and never stored. The resulting sync key is stored in `sync-auth.json`, mode 0600, within the private data directory. Do not enter credentials in chat, CLI arguments, environment variables or MCP requests.

When AnkiWeb contains the authoritative cards, initialize the empty server collection:

```sh
docker compose -f deploy/compose.yaml run --rm --no-deps anki download --confirm-full-sync
```

This downloads AnkiWeb; it never uploads an empty local collection. The command refuses to overwrite a nonempty local collection. Check the downloaded collection before enabling changes.

```sh
docker compose -f deploy/compose.yaml up -d
# After setting exact allowed decks in private YAML:
docker compose -f deploy/compose.yaml exec mcp /app/node_modules/.bin/anki-mcp provision --config /config/server.yaml
```

Provisioning creates the managed model/decks. Set `writes: true`, `anki.allow_sync: true` and optionally `sync_after_write: true` when ready, then restart MCP. Issue the MCP token separately using its CLI:

```sh
docker compose -f deploy/compose.yaml exec mcp /app/node_modules/.bin/anki-mcp token create --scope read-write --config /config/server.yaml
```

Copy the printed token directly into the app settings. Use `--scope read` for a read-only client. A model/schema change may require a full sync. Normal MCP sync refuses to choose an overwrite direction. An operator may deliberately run `upload --confirm-full-sync` with both services stopped, **only after verifying that the server collection is complete and authoritative**. It replaces the cloud collection; never run it merely to dismiss an error.

## Verify

| Check | Evidence |
|---|---|
| Headless runtime | No `aqt`/PyQt packages or desktop processes |
| Card operations | Approved create/update followed by read-back |
| Retry | Same request ID returns original receipt and note |
| Persistence | Restart core and MCP; recover same card and receipt |
| Scheduling | Content edits preserve card IDs and review statistics |
| Sync mechanics | Two disposable collections exchange edits/media through an isolated local Anki sync service |
| Real delivery | Server sync, phone sync, exact test marker visible on phone |
| Return trip | Edit on phone, sync phone then server, read back that edit |

`npm test` covers TypeScript/MCP behavior. The core tests use the real library:

```sh
docker build -f deploy/Dockerfile.headless -t anki-headless:test .
docker run --rm -v "$PWD:/work:ro" --entrypoint python anki-headless:test /work/test/headless_test.py
```

CI also runs `test/headless_sync.py` against a temporary local sync server with a synthetic account. It verifies full upload/download, media, incremental A→B→A edits and stable card IDs. This tests the real sync protocol but is **not evidence of AnkiWeb or phone delivery**. The production deployment never starts that test sync server.

`scripts/smoke-live.mjs` exercises the MCP against a real isolated collection. It requires `ANKI_SYNTHETIC_TEST=yes`, a private `ANKI_MCP_TOKEN_FILE`, and a provisioned `MCP Test` deck. It leaves a fixture note. Never run it on a real account.

## Recovery and migration

The runtime takes an exclusive filesystem lock for its entire lifetime. Stop both containers before offline account commands or copying state. Preserve the collection, media, sync auth, MCP receipts and token database together. Never edit or merge Anki SQLite directly. Test restores in a separate directory and encrypt off-server copies. No backup schedule or retention deletion is enabled here.

Running/uncertain write receipts require read-back reconciliation; never delete them to force a retry. A failed post-write sync does not undo the saved card. Resolve authentication/full-sync requirements and retry sync, not card creation. Device delivery remains a separate check.

Previous desktop-based test profiles can remain stopped as recovery copies. They are not mounted by the headless production setup and must not run concurrently against its data.
