"""Controlled current result access/projection tests; no retained-source/PG/IAM claim."""
from pathlib import Path
import json, os, subprocess, tempfile, unittest

ROOT = Path(__file__).resolve().parents[1]


class DeviceResultResourceTests(unittest.TestCase):
    def test_current_read_export_and_metadata_states(self):
        (ROOT / '.local').mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='device201-result-read-', dir=ROOT / '.local') as directory:
            bundle = Path(directory) / 'tests.cjs'
            subprocess.run(['node', str(ROOT / 'tests/fixtures/device201_plan_resources/build.mjs'),
                            str(ROOT), 'result_service_tests.ts', str(bundle)], cwd=ROOT,
                           check=True, capture_output=True, text=True, timeout=30)
            # Refuse hidden authentication/actor/draft inputs BEFORE executing the controlled bundle.
            boundary = json.loads(Path(str(bundle) + '.registry.json').read_text())
            meta = json.loads(Path(str(bundle) + '.meta.json').read_text())
            self.assertFalse(boundary['realAuthModuleBundled'])
            self.assertFalse(boundary['actorModuleBundled'])
            self.assertFalse(boundary['draftInput'])
            self.assertTrue(boundary['namespaceBodyMatches'])
            self.assertEqual(set(boundary['exactRegistryConsumers']), {'apps/api/device201/results/resource-access.ts', 'apps/api/run_store.ts', 'apps/api/operation_authority.ts', 'apps/api/device201/authority/postgres.ts'})
            resolved = [(Path(p) if Path(p).is_absolute() else ROOT / p).resolve() for p in meta['inputs']]
            inputs = [str(p.relative_to(ROOT)) if p.is_relative_to(ROOT) else str(p) for p in resolved]
            self.assertFalse(any(p == 'apps/api/auth.ts' or p.startswith('.local/') or p in ['apps/api/device201/runtime.ts', 'apps/api/device201/owned-runtime.ts', 'apps/api/device201/retained-runtime.ts', 'apps/api/device201/results/assessed-factory.ts'] for p in inputs))
            for required in ['apps/api/device201/results/service.ts', 'apps/api/device201/results/queued-original.ts', 'apps/api/device201/results/queued-namespace.ts']:
                self.assertEqual(inputs.count(required), 1)
            result = subprocess.run(['node', '--test', '--test-concurrency=1', str(bundle)],
                                    cwd=ROOT, env=dict(os.environ, LAB_AUTH_MODE='development'),
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            for key, value in [('tests', 45), ('pass', 45), ('fail', 0), ('skipped', 0)]:
                self.assertRegex(result.stdout, rf'(?m)^# {key} {value}$')


if __name__ == '__main__':
    unittest.main(verbosity=2)
