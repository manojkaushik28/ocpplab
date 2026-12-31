"""Synthetic command failure evidence and exact attachment checks."""
import ast
import hashlib
import importlib.util
import json
from pathlib import Path
import unittest
from unittest.mock import Mock, patch
import uuid

ROOT = Path(__file__).resolve().parents[1]
HELPERS = ROOT / "tests/fixtures/device_command_latch"


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


boot = load("boot_test", ROOT / "tests/device_boot_latch_test.py")
command = load("command_latch", HELPERS / "command_latch.py")
attach = load("command_attach", HELPERS / "attach.py")
VALID = dict.fromkeys(command.COUNTS, 1)
VALID.update(firstSourceFault="CASE_ORIGINAL_CONTROL_UNCERTAINTY_MISSING",
             uncertainCode="TIMEOUT", written=False, wireReported=True, controlResponse=0, csmsInbound=0)
ROW = json.dumps(VALID).encode()


class Parser(unittest.TestCase):
    def test_closed_projections(self):
        for code in [*command.FAULTS, "Other", None]:
            row = dict(VALID, firstSourceFault=code, uncertainCode=code)
            if code is None:
                row.update(written=None, wireReported=None)
            self.assertEqual(command.parse_row(json.dumps(row).encode(), boot.latch),
                             {"status": "Observed", **row})

    def test_rejects_private_or_ambiguous_projection(self):
        bad = [dict(VALID, uncertainCode="PRIVATE"), dict(VALID, firstSourceFault="PRIVATE"),
               dict(VALID, written=1), dict(VALID, wireReported=None), dict(VALID, uncertainCode=None),
               dict(VALID, csmsOutbound=True), dict(VALID, stationInbound=2),
               dict(VALID, wireAllocations=-1), dict(VALID, payload="secret"), {}]
        for raw in [*(json.dumps(row).encode() for row in bad), b"", b"\xff", ROW * 2,
                    ROW.replace(b"{", b'{"written":false,', 1), b" " * 512 + ROW]:
            with self.assertRaises(ValueError):
                command.parse_row(raw, boot.latch)


class Read(unittest.TestCase):
    def setUp(self):
        self.owned = boot.OwnedRead()
        self.addCleanup(self.owned.doCleanups)
        self.owned.setUp()
        self.command_id = str(uuid.uuid4())
        command.subprocess.run.return_value = Mock(returncode=0, stdout=ROW, stderr=b"")

    def observe(self, stage=command.STAGE, failure=None, deadline=130.0):
        case = self.owned
        w, r, s, p = case.ids
        return command.read_failure(boot.latch, stage, failure or {"stage": stage}, case.descriptor,
                                    case.d, w, {"id": r}, {"id": s}, p, {"id": self.command_id},
                                    deadline, case.live)

    def test_owned_command_scope_and_bounded_output(self):
        self.assertEqual(self.observe(), {"status": "Observed", **VALID})
        self.assertEqual(self.owned.live.call_count, 2)
        command.subprocess.run.assert_called_once()
        args, options = command.subprocess.run.call_args
        self.assertEqual(args[0][0], str(self.owned.tool))
        self.assertEqual(options["timeout"], 10)
        sql = options["input"].decode()
        self.assertTrue(sql.startswith("BEGIN READ ONLY;"))
        self.assertLess(sql.index("current_setting('data_directory')"), sql.index("SELECT"))
        for key in [*self.owned.ids, self.command_id, "r.created_by", "c.owner_principal",
                    "r.environment_id = 'local'", "b.case_key = 'ReadIndicator'",
                    "c.operation = 'deviceControls201.getVariables'", "a.command_id = c.id",
                    "ex.execution_fence", "execution_fence)", "w.epoch = o.origin_epoch",
                    "w.action = 'GetVariables'", "p.payload->>'rpcAlias'", "ELSE 'Other'",
                    "jsonb_typeof(u.body->'written') = 'boolean'"]:
            self.assertIn(key, sql)
            self.assertNotIn(key, json.dumps(VALID))
        for term in ["raw_rpc_id", "wire_hash", "SELECT *", "UPDATE", "DELETE", "INSERT"]:
            self.assertNotIn(term, sql)

    def test_guards_precede_query(self):
        self.assertIsNone(self.observe("OriginalOwnerReady"))
        self.assertIsNone(self.observe(failure={"stage": "Other"}))
        self.assertEqual(self.observe(deadline=109), {"status": "Unavailable"})
        self.command_id = "foreign"
        self.assertEqual(self.observe(), {"status": "Unavailable"})
        self.command_id = str(uuid.uuid4())
        self.owned.descriptor.chmod(0o644)
        self.assertEqual(self.observe(), {"status": "Unavailable"})
        command.subprocess.run.assert_not_called()

    def test_failed_or_expired_read_is_unavailable(self):
        for result in [Mock(returncode=1, stdout=ROW, stderr=b"private"),
                       Mock(returncode=0, stdout=ROW, stderr=b"private"),
                       Mock(returncode=0, stdout=b"", stderr=b"")]:
            command.subprocess.run.return_value = result
            self.assertEqual(self.observe(), {"status": "Unavailable"})
        command.subprocess.run.return_value = Mock(returncode=0, stdout=ROW, stderr=b"")
        with patch.object(command.time, "monotonic", side_effect=[100, 131]):
            self.assertEqual(self.observe(), {"status": "Unavailable"})


class Attachment(unittest.TestCase):
    def test_exact_second_splice(self):
        original = (ROOT / "tests/fixtures/native_v6_read_command/consumer.py").read_bytes()
        owner = ("CONSUMER_SHA='" + hashlib.sha256(original).hexdigest() + "'\n").encode()
        consumer, pinned = boot.attach.candidate_sources(original, owner)
        updated, revised = attach.candidate_sources(consumer, pinned)
        ast.parse(updated)
        self.assertIn(b"if failure is not None and stage=='OriginalCommandCheckpoint':", updated)
        self.assertIn(b"if command_latch is not None:report['commandSourceLatch']=command_latch", updated)
        self.assertIn(b"report['bootSourceLatch']", updated)
        self.assertIn(hashlib.sha256(updated).hexdigest().encode(), revised)
        self.assertEqual(updated.count(b"ORIGINAL30SECOND_CASE_OBSERVATION_BOUND"), 1)
        self.assertEqual(updated.count(b"ORIGINAL_COMMAND_FAILED_CLOSED"), 1)
        for source, original_owner in [(original, owner), (updated, revised), (consumer, owner)]:
            with self.assertRaises(ValueError):
                attach.candidate_sources(source, original_owner)


if __name__ == "__main__":
    unittest.main(verbosity=2)
