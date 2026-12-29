"""Closed parser mechanics, not an actual native Boot result."""
import copy
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('closed_boot_log', Path(__file__).with_name('boot_log.py'))
parser = importlib.util.module_from_spec(spec)
spec.loader.exec_module(parser)


def observation(guard=False):
    return {'format': 'local-device-boot-peer-guard-observation@1', 'selection': 'FirstBootPeerAwait', 'validity': 'Valid',
            'terminal': 'UnwindObserved', 'failureLocation': 'AfterPeerCompletionAwaitingReplyGuard' if guard else 'BeforePeerCompletion',
            'peerCompleted': guard, 'events': parser.PHASES[:3] if guard else ['PeerAwait'], 'ignoredCalls': 0,
            'ignoredBootCalls': 0, 'maximumEvents': 16, 'maximumCohorts': 1,
            'elapsed': {'kind': 'Unavailable', 'reason': 'NoPairedExistingClockSamples'}}


def line(value=None):
    return parser.PREFIX + json.dumps({'format': 'local-device-boot-failure-export@1', 'trigger': 'OriginalRuntimeBootTimeout',
                                      'correlation': 'OneOwnedWorkflowRequired', 'observation': value or observation()})


STARTUP = {'kind': 'ClosedMarkers', 'invalidMarkers': 0, 'markers': [{'phase': 'RuntimeBoot', 'fault': 'RuntimeMessageTimeout'}]}


class BootLogTests(unittest.TestCase):
    def test_before_peer(self):
        value = parser.classify(parser.extract(line()), STARTUP, 1)
        self.assertEqual(value['classification'], 'TimeoutBeforePeerCompletion')
        self.assertTrue(value['functionalOutcomeIndependent'])

    def test_guard_after_peer(self):
        self.assertEqual(parser.classify(parser.extract(line(observation(True))), STARTUP, 1)['classification'], 'TimeoutAfterPeerCompletionAwaitingReplyGuard')

    def test_marker_does_not_qualify_without_exact_one_owned_admission(self):
        for count in [0, 2, True, None]:
            self.assertEqual(parser.classify(parser.extract(line()), STARTUP, count)['classification'], 'NotEstablished')

    def test_later_unselected_boot_cannot_be_correlated(self):
        value = observation()
        value.update(ignoredCalls=1, ignoredBootCalls=1)
        self.assertEqual(parser.classify(parser.extract(line(value)), STARTUP, 1)['classification'], 'NotEstablished')

    def test_incomplete_is_not_a_failure_frontier(self):
        value = observation()
        value.update(terminal='Incomplete', failureLocation='NotEstablished')
        self.assertEqual(parser.classify(parser.extract(line(value)), STARTUP, 1)['classification'], 'NotEstablished')

    def test_original_startup_marker_must_match(self):
        for value in [{'kind': 'NoLog'}, {'kind': 'ClosedMarkers', 'invalidMarkers': 0, 'markers': []},
                      {'kind': 'ClosedMarkers', 'invalidMarkers': 0, 'markers': STARTUP['markers'] * 2}]:
            self.assertEqual(parser.classify(parser.extract(line()), value, 1)['classification'], 'NotEstablished')

    def test_duplicate_and_oversized_export_markers_refused(self):
        self.assertEqual(parser.extract(line() + '\n' + line())['kind'], 'Unavailable')
        self.assertEqual(parser.extract(parser.PREFIX + 'x' * 4096)['kind'], 'Unavailable')

    def test_extra_private_field_is_never_returned(self):
        value = observation()
        value['secret'] = 'private-sentinel'
        result = parser.extract(line(value))
        self.assertEqual(result['kind'], 'Unavailable')
        self.assertNotIn('sentinel', json.dumps(result))

    def test_clock_invention_and_nonprefix_sequence_refused(self):
        for value in [dict(observation(), elapsed={'kind': 'Measured', 'milliseconds': 3000}),
                      dict(observation(), events=['PeerAwait', 'ReplyGuardWait1'])]:
            self.assertIsNone(parser.snapshot(value))

    def test_ignored_unrelated_lines_are_not_copied(self):
        result = parser.extract('private-unrelated-sentinel\n' + line())
        self.assertEqual(result['kind'], 'ClosedBootObservation')
        self.assertNotIn('sentinel', json.dumps(result))

    def test_owned_private_log_recovery_and_mode_symlink_denial(self):
        with tempfile.TemporaryDirectory(prefix='boot-export-private-') as temporary:
            directory = Path(temporary).resolve() / 'native-integrated-read-boot-v8/round-controlled'
            directory.mkdir(parents=True, mode=0o700)
            path = directory / 'main-private.log'
            path.write_text(line())
            path.chmod(0o600)
            self.assertEqual(parser.read_owned(path, directory)['kind'], 'ClosedBootObservation')
            path.chmod(0o644)
            self.assertEqual(parser.read_owned(path, directory)['kind'], 'Unavailable')
            path.chmod(0o600)
            original = directory / 'original-private.log'
            path.rename(original)
            path.symlink_to(original)
            self.assertEqual(parser.read_owned(path, directory)['kind'], 'Unavailable')


    def test_noncanonical_parent_alias_refused(self):
        with tempfile.TemporaryDirectory(prefix='boot-export-alias-') as temporary:
            canonical = Path(temporary).resolve()
            directory = canonical / 'owned/native-integrated-read-boot-v8/round-controlled'
            directory.mkdir(parents=True, mode=0o700)
            path = directory / 'main-private.log'
            path.write_text(line())
            path.chmod(0o600)
            alias = canonical / 'alias'
            alias.symlink_to(canonical / 'owned', target_is_directory=True)
            aliased_round = alias / 'native-integrated-read-boot-v8/round-controlled'
            self.assertEqual(parser.read_owned(path, directory)['kind'], 'ClosedBootObservation')
            self.assertEqual(parser.read_owned(aliased_round / 'main-private.log', aliased_round)['kind'], 'Unavailable')


if __name__ == '__main__':
    unittest.main(verbosity=2)
