import os
import tempfile
import unittest
from unittest import mock

from scanner import live


class BatchStorageActions(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.patch_dir = mock.patch.object(live, "DIR", self.tmp.name)
        self.patch_dir.start()
        self.addCleanup(self.patch_dir.stop)
        os.makedirs(live._path("batches"))
        self.batch = {"id": "abc123", "at": 1, "status": "filled", "mode": "paper", "why": "test",
                      "orders": [{"sym": "AAA", "units": 2, "usd": 20}]}
        live._write(live._path("batches", "abc123.json"), self.batch)

    def test_clear_keeps_batch_and_empties_contents(self):
        result = live.clear_batch("abc123")
        self.assertTrue(os.path.exists(live._path("batches", "abc123.json")))
        self.assertEqual(result["orders"], [])
        self.assertEqual(result["status"], "cleared")
        self.assertEqual(live._read(live._path("batches", "abc123.json"), {})["orders"], [])

    def test_delete_removes_batch(self):
        live.delete_batch("abc123")
        self.assertFalse(os.path.exists(live._path("batches", "abc123.json")))

    def test_unknown_batch_is_handled_for_clear_and_delete(self):
        for operation in (live.clear_batch, live.delete_batch):
            with self.subTest(operation=operation.__name__), self.assertRaisesRegex(ValueError, "No such batch"):
                operation("missing1")

    def test_active_batch_is_left_alone(self):
        active = dict(self.batch, status="sent")
        live._write(live._path("batches", "abc123.json"), active)
        with self.assertRaisesRegex(ValueError, "working or pending"):
            live.clear_batch("abc123")
        self.assertEqual(live._read(live._path("batches", "abc123.json"), {})["orders"], self.batch["orders"])


if __name__ == "__main__":
    unittest.main()
