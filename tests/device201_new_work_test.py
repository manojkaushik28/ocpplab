"""Actual classes with controlled non-network ports; no retained, PostgreSQL or IAM proof."""
from pathlib import Path
import hashlib
import json
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
PROJECT = Path.cwd().resolve()
FIXTURE = ROOT / 'tests/fixtures/device201_new_work'
SELECTED = {'.local/ocpp201-runtime/runtime/private-validations.js', '.local/ocpp201-runtime/runtime/pinned_build.js'}
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()


def validator_pins():
    paths = [PROJECT / 'docs/standards/ocpp201-device-action-selection.json']
    paths += sorted(p for name in ['artifacts', 'runtime']
                    for p in (PROJECT / '.local/ocpp201-runtime' / name).rglob('*') if p.is_file())
    if not paths or not all(p.is_file() and not p.is_symlink() for p in paths):
        raise AssertionError('Exact selected validation files required; no fetch or replacement.')
    return {str(p.relative_to(PROJECT)): sha(p) for p in paths}


class DeviceNewWorkControlledTests(unittest.TestCase):
    def group(self, entry, count):
        if not (PROJECT / '.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Original selected private validation unavailable; no download or substitute.')
        selected_before = validator_pins()
        private = PROJECT / '.local'
        private.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='device201-new-work-controlled-', dir=private) as directory:
            bundle = Path(directory) / 'tests.cjs'
            tools = {name: sha(FIXTURE / name) for name in ['build.mjs', 'input-policy.mjs', 'network-denied.cjs']}
            built = subprocess.run(['node', str(FIXTURE / 'build.mjs'), str(ROOT), str(PROJECT), entry, str(bundle)],
                                   cwd=PROJECT, capture_output=True, text=True, timeout=30)
            self.assertEqual(built.returncode, 0, built.stdout + built.stderr)
            self.assertEqual(built.stderr, '')
            boundary = json.loads(Path(str(bundle) + '.boundaries.json').read_text())
            self.assertEqual(boundary['format'], 'device201-new-work-controlled-boundaries@2')
            self.assertEqual(boundary['entry'], entry)
            self.assertEqual(boundary['expectedCases'], count)
            self.assertFalse(boundary['realAuthInput'])
            self.assertEqual(boundary['actualOwnedPairModule'], entry == 'owned-pair-tests.ts')
            self.assertFalse(boundary['realNetwork'])
            self.assertEqual(boundary['socketImplementation'], 'ControlledAsyncMemoryWs' if entry == 'owned-pair-tests.ts' else 'VolatileInMemoryPeerPort')
            self.assertTrue(boundary['singleNewWorkSealModule'])
            self.assertTrue(boundary['singleSelectedValidatorClass'])
            self.assertEqual(boundary['actualPeerModule'], entry in {'core-tests.ts', 'owned-pair-tests.ts'})
            self.assertEqual(boundary['authReplacements'], [])
            self.assertEqual(boundary['pairEdges'], [{
                'importer': 'apps/api/device201/runtime.ts', 'specifier': './owned-pair',
                'replacement': 'tests/fixtures/device201_new_work/volatile-pair.ts'}])
            self.assertFalse(any('.local' in Path(name).parts for name in boundary['sourcePins']))
            self.assertEqual(SELECTED, {name for name in boundary['projectPins'] if name.startswith('.local/')})
            self.assertNotIn('apps/api/auth.ts', boundary['sourcePins'])
            if entry == 'owned-pair-tests.ts':
                self.assertIn('apps/api/device201/owned-pair.ts', boundary['sourcePins'])
                self.assertEqual(set(boundary['wsEdges']), {'apps/api/device201/owned-pair.ts', 'apps/api/device201/transport.ts', 'apps/api/ocpp201_transport.ts', 'apps/api/reference_csms201.ts'})
                self.assertEqual(len(boundary['wsEdges']), 4)
            else:
                self.assertNotIn('apps/api/device201/owned-pair.ts', boundary['sourcePins'])
                self.assertEqual(boundary['wsEdges'], [])
            self.assertEqual(boundary['networkPreloader'], 'tests/fixtures/device201_new_work/network-denied.cjs')
            self.assertEqual(sha(bundle), boundary['bundleSha256'])
            self.assertEqual(sha(Path(str(bundle) + '.metadata.json')), boundary['metadataSha256'])
            for name, digest in boundary['sourcePins'].items():
                self.assertEqual(sha(ROOT / name), digest, name)
            for name, digest in boundary['projectPins'].items():
                self.assertEqual(sha(PROJECT / name), digest, name)
            self.assertEqual(validator_pins(), selected_before)
            result = subprocess.run(['node', '--require', str(FIXTURE / 'network-denied.cjs'),
                                     '--test', '--test-concurrency=1', str(bundle)],
                                    cwd=PROJECT, capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertEqual(result.stderr, '')
            for label, value in [('tests', count), ('pass', count), ('fail', 0), ('cancelled', 0), ('skipped', 0)]:
                self.assertRegex(result.stdout, rf'(?m)^# {label} {value}$')
            for name, digest in boundary['sourcePins'].items():
                self.assertEqual(sha(ROOT / name), digest, name)
            for name, digest in boundary['projectPins'].items():
                self.assertEqual(sha(PROJECT / name), digest, name)
            self.assertEqual({name: sha(FIXTURE / name) for name in tools}, tools)
            self.assertEqual(validator_pins(), selected_before)

    def test_actual_actor_twenty_controlled_new_work_boundaries(self):
        self.group('actor-tests.ts', 20)

    def test_actual_core_eleven_controlled_last_mutation_boundaries(self):
        self.group('core-tests.ts', 11)

    def test_four_preappend_and_inflight_intent_boundaries(self):
        self.group('guard-append.ts', 4)

    def test_two_original_connection_rejection_cleanup_boundaries(self):
        self.group('owned-pair-tests.ts', 2)


if __name__ == '__main__':
    unittest.main(verbosity=2)
