"""Small, serialized loopback bridge to Anki's official core. No Qt/add-ons.

The HTTP subset is wire-compatible with the AnkiConnect actions this MCP uses.
Only the offline operator CLI can log in or choose a full-sync direction.
"""

import argparse
import fcntl
import getpass
import hmac
import json
import os
import pathlib
import signal
import sys
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from anki.collection import Collection
from anki import sync_pb2
from google.protobuf.json_format import MessageToDict, ParseDict

MODEL = "MCP Source Basic v1"
FIELDS = ["Front", "Back", "Source", "SourceRevision", "OperationId"]
MAX_BYTES = 262144


class Core:
    def __init__(self, directory):
        self.directory = pathlib.Path(directory)
        self.directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.lock = open(self.directory / "runtime.lock", "a")
        try:
            fcntl.flock(self.lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.col = Collection(str(self.directory / "collection.anki2"))
        except Exception:
            self.lock.close()
            raise
        self.auth_path = self.directory / "sync-auth.json"

    def close(self):
        self.col.close()
        self.lock.close()

    def auth(self):
        if not self.auth_path.exists():
            raise ValueError("authentication_required")
        return ParseDict(json.loads(self.auth_path.read_text()), sync_pb2.SyncAuth())

    def save_auth(self, auth):
        # Store only Anki's revocable sync key/endpoint, never the password.
        data = MessageToDict(auth, preserving_proto_field_name=True)
        tmp = self.auth_path.with_suffix(".tmp")
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as out:
            json.dump(data, out)
            out.flush()
            os.fsync(out.fileno())
        os.replace(tmp, self.auth_path)

    def login(self):
        user = input("AnkiWeb email: ")
        password = getpass.getpass("AnkiWeb password (not stored): ")
        auth = self.col.sync_login(user, password, None)
        self.save_auth(auth)
        print(
            "Authenticated. Password was not stored. No collection upload/download was chosen."
        )

    def media(self):
        deadline = time.monotonic() + 110
        while self.col.media_sync_status().active:
            if time.monotonic() >= deadline:
                self.col.abort_media_sync()
                raise ValueError("media_sync_timeout")
            time.sleep(0.2)

    def sync(self):
        auth = self.auth()
        out = self.col.sync_collection(auth, True)
        if out.new_endpoint:
            auth.endpoint = out.new_endpoint
        self.save_auth(auth)
        if out.required not in (out.NO_CHANGES, out.NORMAL_SYNC):
            raise ValueError("full_sync_required_operator_action")
        self.media()
        return None

    def full_sync(self, upload, confirm):
        if not confirm:
            raise ValueError("Explicit --confirm-full-sync required")
        if not upload and self.col.note_count() != 0:
            raise ValueError(
                "Refusing download over nonempty local collection; use a fresh directory"
            )
        auth = self.auth()
        # AnkiWeb can redirect a newly authenticated account to a regional host.
        # Perform the same negotiation as a normal Anki client before full sync.
        out = self.col.sync_collection(auth, False)
        if out.new_endpoint:
            auth.endpoint = out.new_endpoint
        self.save_auth(auth)
        self.col.close_for_full_sync()
        try:
            self.col._backend.full_upload_or_download(
                sync_pb2.FullUploadOrDownloadRequest(
                    auth=auth, upload=upload, server_usn=out.server_media_usn
                )
            )
        finally:
            self.col.reopen(after_full_sync=True)
        self.col.sync_media(auth)
        self.media()
        print("Full sync completed. Phone delivery remains unverified.")

    def call(self, action, p):
        c = self.col
        if action == "version":
            return 6
        if action == "deckNames":
            return sorted(d.name for d in c.decks.all_names_and_ids())
        if action == "modelNames":
            return sorted(m.name for m in c.models.all_names_and_ids())
        if action == "modelFieldNames":
            m = c.models.by_name(p["modelName"])
            if not m:
                raise ValueError("model_not_found")
            return [f["name"] for f in m["flds"]]
        if action == "createDeck":
            return c.decks.id(p["deck"])
        if action == "createModel":
            if p["modelName"] != MODEL or p["inOrderFields"] != FIELDS:
                raise ValueError("model_not_allowed")
            if c.models.by_name(MODEL):
                raise ValueError("model_exists")
            m = c.models.new(MODEL)
            for name in FIELDS:
                c.models.add_field(m, c.models.new_field(name))
            m["css"] = p["css"]
            for spec in p["cardTemplates"]:
                t = c.models.new_template(spec["Name"])
                t["qfmt"], t["afmt"] = spec["Front"], spec["Back"]
                c.models.add_template(m, t)
            c.models.add(m)
            return m["id"]
        if action == "findNotes":
            return list(c.find_notes(p["query"]))
        if action == "notesInfo":
            if len(p["notes"]) > 10:
                raise ValueError("limit")
            result = []
            for nid in p["notes"]:
                n = c.get_note(nid)
                result.append(
                    dict(
                        noteId=n.id,
                        modelName=n.note_type()["name"],
                        tags=n.tags,
                        fields={
                            name: dict(value=n[name], order=i)
                            for i, name in enumerate(n.keys())
                        },
                        cards=list(c.card_ids_of_note(n.id)),
                    )
                )
            return result
        if action == "cardsInfo":
            if len(p["cards"]) > 100:
                raise ValueError("limit")
            result = []
            for cid in p["cards"]:
                card = c.get_card(cid)
                result.append(
                    dict(
                        cardId=card.id,
                        deckName=c.decks.name(card.did),
                        reps=card.reps,
                        lapses=card.lapses,
                        interval=card.ivl,
                        due=card.due,
                        queue=card.queue,
                        type=card.type,
                    )
                )
            return result
        if action == "addNote":
            spec = p["note"]
            if spec["modelName"] != MODEL:
                raise ValueError("model_not_allowed")
            model = c.models.by_name(MODEL)
            deck = c.decks.by_name(spec["deckName"])
            if not model or not deck:
                raise ValueError("provision_first")
            note = c.new_note(model)
            for name, value in spec["fields"].items():
                note[name] = value
            note.tags = spec.get("tags", [])
            if note.dupeOrEmpty():
                raise ValueError("duplicate_or_empty")
            c.add_note(note, deck["id"])
            return note.id
        if action == "updateNoteFields":
            spec = p["note"]
            note = c.get_note(spec["id"])
            if note.note_type()["name"] != MODEL:
                raise ValueError("model_not_allowed")
            for name, value in spec["fields"].items():
                note[name] = value
            c.update_note(note)
            return None
        if action == "sync":
            return self.sync()
        raise ValueError("unsupported_action")


def serve(core, key_file):
    key = pathlib.Path(key_file).read_text().strip()
    if len(key) < 24:
        raise ValueError("key_too_short")

    class Handler(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(10)

        def log_message(self, *args):
            pass

        def do_POST(self):
            if self.path != "/" or self.headers.get("Origin"):
                self.send_error(403)
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= MAX_BYTES:
                    raise ValueError("invalid_length")
                request = json.loads(self.rfile.read(length))
                supplied = request.get("key")
                if not isinstance(supplied, str) or not hmac.compare_digest(
                    supplied, key
                ):
                    self.send_error(401)
                    return
                if request.get("version") != 6:
                    raise ValueError("invalid_version")
                result = core.call(request["action"], request.get("params", {}))
                body = json.dumps(dict(result=result, error=None)).encode()
                if len(body) > 2 * 1024 * 1024:
                    raise ValueError("response_limit")
            except Exception as error:
                # Only our own fixed codes may cross the bridge; never upstream text.
                safe_codes = {
                    "authentication_required",
                    "full_sync_required_operator_action",
                    "media_sync_timeout",
                    "duplicate_or_empty",
                    "provision_first",
                    "unsupported_action",
                    "response_limit",
                }
                code = (
                    str(error)
                    if isinstance(error, ValueError) and str(error) in safe_codes
                    else "headless_operation_failed"
                )
                body = json.dumps(dict(result=None, error=code)).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    server = HTTPServer(("127.0.0.1", 8765), Handler)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    try:
        server.serve_forever()
    finally:
        server.server_close()


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "command", choices=["serve", "login", "download", "upload", "sync"]
    )
    parser.add_argument("--data", default="/data")
    parser.add_argument("--key-file", default="/run/secrets/anki-key")
    parser.add_argument("--confirm-full-sync", action="store_true")
    args = parser.parse_args()
    core = Core(args.data)
    try:
        if args.command == "serve":
            serve(core, args.key_file)
        elif args.command == "login":
            core.login()
        elif args.command in ("download", "upload"):
            core.full_sync(args.command == "upload", args.confirm_full_sync)
        else:
            core.sync()
            print("Sync completed; device delivery unverified.")
    finally:
        core.close()


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print(
            "Headless operation failed. Check configuration, credentials or required full sync; no automatic overwrite was selected.",
            file=sys.stderr,
        )
        sys.exit(1)
