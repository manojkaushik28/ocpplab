"""Controlled query/decoder checks. No database, network or child processes."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch
import uuid

ROOT = Path(__file__).resolve().parents[1]
HELPERS = ROOT / "tests/fixtures/device_boot_latch"


def load(name):
    spec = importlib.util.spec_from_file_location(name, HELPERS / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


latch = load("latch")
attach = load("attach")
VALID = {
    "executionStarted": True, "firstSourceFault": "FRAME_SOURCE_MISMATCH",
    "wireAllocations": 1, "frameMetadata": 4,
}
ROW = json.dumps(VALID).encode() + b"\n"


class Parser(unittest.TestCase):
    def test_closed_codes_and_absence(self):
        for value in [None, "Other", *latch.CODES]:
            with self.subTest(value=value):
                row = dict(VALID, firstSourceFault=value)
                self.assertEqual(latch.parse_row(json.dumps(row).encode()), {"status": "Observed", **row})
        not_started = dict(executionStarted=False, firstSourceFault=None, wireAllocations=0, frameMetadata=0)
        self.assertEqual(latch.parse_row(json.dumps(not_started).encode())["executionStarted"], False)

    def test_timeout_bins_are_exact_and_distinct(self):
        for code in ("MESSAGE_TIMEOUT", "TIMEOUT"):
            row = dict(VALID, firstSourceFault=code)
            self.assertEqual(latch.parse_row(json.dumps(row).encode())["firstSourceFault"], code)
        for code in ("message_timeout", "TIMEOUT ", "TIMEOUT_PRIVATE", "RuntimeMessageTimeout"):
            with self.assertRaises(ValueError):
                latch.parse_row(json.dumps(dict(VALID, firstSourceFault=code)).encode())

    def test_rejects_untrusted_shapes(self):
        bad = [dict(VALID, firstSourceFault="PRIVATE_VALUE"), dict(VALID, firstSourceFault=[]),
               dict(VALID, executionStarted=1), dict(VALID, executionStarted=False),
               dict(VALID, extra="private"), dict(VALID, wireAllocations=-1),
               dict(VALID, frameMetadata=4097), dict(VALID, frameMetadata=True),
               dict(VALID, wireAllocations=2.0), {}, [], None]
        raw = [json.dumps(v).encode() for v in bad]
        raw.extend([b"", b"\xff", ROW * 2, ROW + b"x", b" " * 512 + ROW,
                    ROW.replace(b"{", b'{"firstSourceFault":null,', 1)])
        for value in raw:
            with self.subTest(value=value), self.assertRaises(ValueError):
                latch.parse_row(value)


class OwnedRead(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.fixture = Path(tmp.name).resolve() / ".local/native-integrated-read-latch-fixture"
        self.folder = self.fixture / "round-1a2b3c4d5e6f"
        self.data = self.folder / "postgres"
        self.data.mkdir(parents=True)
        self.folder.chmod(0o700)
        (self.data / "PG_VERSION").write_text("18\n")
        (self.data / "postmaster.pid").write_text(f"123\n{self.data}\n0\n50001\n")
        self.tool = self.fixture / "owned-psql-placeholder"
        self.tool.write_bytes(b"controlled placeholder")
        pg = {"path": str(self.tool), "sha256": hashlib.sha256(self.tool.read_bytes()).hexdigest()}
        (self.fixture / "qualified-resources.json").write_text(json.dumps({"pgTools": {"psql": pg}}))
        self.d = {"format": "evlab-owned-native-integrated-read-iam@1",
                  "dataDirectory": str(self.data), "databasePort": 50001,
                  "psqlPath": str(self.tool), "deadlineMonotonic": 145.0}
        self.descriptor = self.folder / "idle-fixture.json"
        self.write_descriptor()
        self.ids = [str(uuid.uuid4()) for _ in range(4)]
        self.live = Mock()
        self.patches = [
            patch.object(latch, "__file__", str(self.fixture / "latch.py")),
            patch.object(latch.time, "monotonic", return_value=100.0),
            patch.object(latch.subprocess, "run", return_value=Mock(returncode=0, stdout=ROW, stderr=b"")),
        ]
        for p in self.patches:
            p.start()
            self.addCleanup(p.stop)

    def write_descriptor(self):
        self.descriptor.write_text(json.dumps(self.d))
        self.descriptor.chmod(0o600)

    def observe(self, stage=latch.STAGE, failure=None, deadline=130.0):
        w, r, s, p = self.ids
        return latch.read_failure(stage, failure or {"stage": stage}, self.descriptor,
                                  self.d, w, {"id": r}, {"id": s}, p, deadline, self.live)

    def test_failure_only_read_contains_scope_and_no_payload(self):
        outcome = self.observe()
        self.assertEqual(outcome, {"status": "Observed", **VALID})
        self.assertEqual(self.live.call_count, 2)
        latch.subprocess.run.assert_called_once()
        args, kw = latch.subprocess.run.call_args
        self.assertEqual(args[0][0], str(self.tool))
        self.assertIn("127.0.0.1", args[0])
        self.assertIn("ON_ERROR_STOP=1", args[0])
        self.assertEqual(kw["timeout"], 10)
        sql = kw["input"].decode()
        self.assertTrue(sql.startswith("BEGIN READ ONLY;"))
        self.assertLess(sql.index("current_setting('data_directory')"), sql.index("SELECT"))
        self.assertIn("r.environment_id = 'local'", sql)
        self.assertIn("r.created_by", sql)
        self.assertIn("ex.execution_fence", sql)
        self.assertIn("f.execution_fence", sql)
        self.assertIn("e.kind = 'DeviceFrame'", sql)
        self.assertIn("ELSE 'Other'", sql)
        self.assertIn("'MESSAGE_TIMEOUT'", sql)
        self.assertIn("'TIMEOUT'", sql)
        for value in self.ids:
            self.assertIn(value, sql)
            self.assertNotIn(value, json.dumps(outcome))
        for forbidden in ["payload", "raw_rpc_id", "fingerprint", "wire_hash", "UPDATE", "INSERT", "DELETE"]:
            self.assertNotIn(forbidden, sql)

    def test_skips_other_stages_and_rejects_expired_budget(self):
        self.assertIsNone(self.observe("RetainedJournal"))
        self.assertIsNone(self.observe(failure={"stage": "ReadFinish"}))
        self.assertEqual(self.observe(deadline=110), {"status": "Unavailable"})
        latch.subprocess.run.assert_not_called()

    def test_refuses_foreign_scope_and_database(self):
        for field, value in [("databasePort", 55439), ("databasePort", 50002),
                             ("dataDirectory", str(self.folder)), ("psqlPath", str(self.descriptor)),
                             ("format", "foreign")]:
            old = self.d[field]
            self.d[field] = value
            self.write_descriptor()
            self.assertEqual(self.observe(), {"status": "Unavailable"})
            self.d[field] = old
        self.write_descriptor()
        self.ids[1] = "not-an-original-uuid"
        self.assertEqual(self.observe(), {"status": "Unavailable"})
        latch.subprocess.run.assert_not_called()

    def test_private_or_altered_inputs_refused(self):
        self.descriptor.chmod(0o644)
        self.assertEqual(self.observe(), {"status": "Unavailable"})
        self.descriptor.chmod(0o600)
        self.tool.write_text("changed")
        self.assertEqual(self.observe(), {"status": "Unavailable"})
        latch.subprocess.run.assert_not_called()

    def test_missing_rows_or_errors_never_export_private_text(self):
        for output in [Mock(returncode=0, stdout=b"", stderr=b""),
                       Mock(returncode=1, stdout=ROW, stderr=b"private"),
                       Mock(returncode=0, stdout=ROW, stderr=b"private"),
                       Mock(returncode=0, stdout=ROW * 2, stderr=b"")]:
            latch.subprocess.run.return_value = output
            self.assertEqual(self.observe(), {"status": "Unavailable"})
        latch.subprocess.run.side_effect = TimeoutError("private error")
        self.assertEqual(self.observe(), {"status": "Unavailable"})


class Attachment(unittest.TestCase):
    def test_only_adds_latch_to_a_copied_consumer_and_rebinds_owner(self):
        original = (ROOT / "tests/fixtures/native_v6_read_command/consumer.py").read_bytes()
        owner = ("CONSUMER_SHA='" + hashlib.sha256(original).hexdigest() + "'\n").encode()
        consumer, revised = attach.candidate_sources(original, owner)
        self.assertIn(b"if failure is not None and stage=='OriginalOwnerReady':", consumer)
        self.assertIn(b"if latch is not None:report['bootSourceLatch']=latch", consumer)
        self.assertIn(hashlib.sha256(consumer).hexdigest().encode(), revised)
        self.assertEqual(consumer.count(b"ORIGINAL_OWNER_FAILED_CLOSED"), 1)
        self.assertEqual(consumer.count(b"ORIGINAL30SECOND_READY_BOUND"), 1)
        with self.assertRaises(ValueError):
            attach.candidate_sources(original, revised)
        with self.assertRaises(ValueError):
            attach.candidate_sources(consumer, revised)


if __name__ == "__main__":
    unittest.main(verbosity=2)
