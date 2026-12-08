import importlib.util
import pathlib
import tempfile
import unittest
from unittest.mock import Mock

spec = importlib.util.spec_from_file_location(
    "headless", pathlib.Path(__file__).parents[1] / "runtime/headless.py"
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
Core = module.Core


def provision(core):
    core.call(
        "createModel",
        dict(
            modelName=module.MODEL,
            inOrderFields=module.FIELDS,
            css="",
            cardTemplates=[dict(Name="Recall", Front="{{Front}}", Back="{{Back}}")],
        ),
    )
    core.call("createDeck", dict(deck="MCP Test"))


def create(core):
    return core.call(
        "addNote",
        dict(
            note=dict(
                deckName="MCP Test",
                modelName=module.MODEL,
                tags=["synthetic"],
                fields=dict(
                    Front="Question",
                    Back="Answer",
                    Source="fixture://core",
                    SourceRevision="a" * 64,
                    OperationId="b" * 64,
                ),
            )
        ),
    )


class HeadlessTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.core = Core(self.tmp.name)

    def tearDown(self):
        self.core.close()
        self.tmp.cleanup()

    def test_create_update_persist(self):
        provision(self.core)
        nid = create(self.core)
        note = self.core.call("notesInfo", dict(notes=[nid]))[0]
        before = self.core.call("cardsInfo", dict(cards=note["cards"]))
        self.core.call(
            "updateNoteFields", dict(note=dict(id=nid, fields={"Back": "Changed"}))
        )
        self.assertEqual(before, self.core.call("cardsInfo", dict(cards=note["cards"])))
        self.core.close()
        self.core = Core(self.tmp.name)
        self.assertEqual(
            self.core.call("notesInfo", dict(notes=[nid]))[0]["fields"]["Back"][
                "value"
            ],
            "Changed",
        )
        self.assertEqual(
            self.core.call(
                "findNotes",
                dict(
                    query=f'deck:"MCP Test" -deck:"MCP Test::*" note:"{module.MODEL}"'
                ),
            ),
            [nid],
        )

    def test_duplicate_and_single_owner(self):
        provision(self.core)
        create(self.core)
        with self.assertRaises(ValueError):
            create(self.core)
        with self.assertRaises(BlockingIOError):
            Core(self.tmp.name)

    def test_sync_fails_closed_and_download_requires_empty(self):
        with self.assertRaisesRegex(ValueError, "authentication_required"):
            self.core.sync()
        with self.assertRaises(ValueError):
            self.core.full_sync(False, False)
        provision(self.core)
        create(self.core)
        with self.assertRaisesRegex(ValueError, "nonempty"):
            self.core.full_sync(False, True)

    def test_normal_sync_never_selects_full_direction(self):
        auth = module.sync_pb2.SyncAuth(hkey="synthetic")
        self.core.save_auth(auth)
        original = self.core.col
        fake = Mock()
        response = module.sync_pb2.SyncCollectionResponse(
            required=module.sync_pb2.SyncCollectionResponse.FULL_SYNC
        )
        fake.sync_collection.return_value = response
        self.core.col = fake
        try:
            with self.assertRaisesRegex(ValueError, "full_sync_required"):
                self.core.sync()
            fake._backend.full_upload_or_download.assert_not_called()
        finally:
            self.core.col = original

    def test_auth_preserves_optional_defaults_and_rejects_operator_http_actions(self):
        auth = module.sync_pb2.SyncAuth(
            hkey="synthetic", endpoint="http://127.0.0.1:8080/"
        )
        self.core.save_auth(auth)
        self.assertEqual(self.core.auth().SerializeToString(), auth.SerializeToString())
        self.assertEqual(self.core.auth_path.stat().st_mode & 0o777, 0o600)
        for action in ["login", "upload", "download", "deleteNotes"]:
            with self.assertRaisesRegex(ValueError, "unsupported_action"):
                self.core.call(action, {})

    def test_full_download_uses_negotiated_endpoint(self):
        self.core.save_auth(
            module.sync_pb2.SyncAuth(
                hkey="synthetic", endpoint="https://initial.example/"
            )
        )
        original = self.core.col
        fake = Mock()
        fake.note_count.return_value = 0
        fake.sync_collection.return_value = module.sync_pb2.SyncCollectionResponse(
            required=module.sync_pb2.SyncCollectionResponse.FULL_SYNC,
            new_endpoint="https://regional.example/",
            server_media_usn=12,
        )
        fake.media_sync_status.return_value.active = False
        self.core.col = fake
        try:
            self.core.full_sync(False, True)
            request = fake._backend.full_upload_or_download.call_args.args[0]
            self.assertEqual(request.auth.endpoint, "https://regional.example/")
            self.assertFalse(request.upload)
            self.assertEqual(request.server_usn, 12)
            self.assertEqual(self.core.auth().endpoint, "https://regional.example/")
        finally:
            self.core.col = original

    def test_no_desktop_dependencies(self):
        self.assertIsNone(importlib.util.find_spec("aqt"))
        self.assertIsNone(importlib.util.find_spec("PyQt6"))


if __name__ == "__main__":
    unittest.main()
