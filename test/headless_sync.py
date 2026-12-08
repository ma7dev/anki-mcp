"""Opt-in sync protocol test against a disposable, local Anki sync server.
Never points at AnkiWeb or a real account.
"""

import importlib.util
import pathlib
import tempfile
import socket
import time

spec = importlib.util.spec_from_file_location(
    "core_tests", pathlib.Path(__file__).with_name("headless_test.py")
)
tests = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tests)

for attempt in range(30):
    try:
        with socket.create_connection(("127.0.0.1", 8080), timeout=1):
            break
    except OSError:
        if attempt == 29:
            raise
        time.sleep(0.2)

with tempfile.TemporaryDirectory() as root:
    a = tests.Core(pathlib.Path(root) / "a")
    b = tests.Core(pathlib.Path(root) / "b")
    try:
        tests.provision(a)
        nid = tests.create(a)
        a.col.media.write_data("synthetic.txt", b"synthetic media")
        for core in [a, b]:
            core.save_auth(
                core.col.sync_login(
                    "synthetic",
                    "test-only-not-a-real-account",
                    "http://127.0.0.1:8080/",
                )
            )
        a.full_sync(True, True)
        b.full_sync(False, True)
        assert b.col.get_note(nid)["Back"] == "Answer"
        assert (
            pathlib.Path(b.col.media.dir()) / "synthetic.txt"
        ).read_bytes() == b"synthetic media"
        a.call(
            "updateNoteFields", dict(note=dict(id=nid, fields={"Back": "Updated on A"}))
        )
        a.sync()
        b.sync()
        assert b.col.get_note(nid)["Back"] == "Updated on A"
        b.call(
            "updateNoteFields", dict(note=dict(id=nid, fields={"Back": "Updated on B"}))
        )
        b.sync()
        a.sync()
        assert a.col.get_note(nid)["Back"] == "Updated on B"
        assert a.col.card_ids_of_note(nid) == b.col.card_ids_of_note(nid)
        print(
            "PASS: headless full upload/download, media, incremental A→B→A and stable card IDs. Synthetic local sync service only; AnkiWeb/phone unverified."
        )
    finally:
        a.close()
        b.close()
