"""Controlled DOM privacy/state checks for the unmounted public device result view."""
from pathlib import Path
import json
import re
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class DeviceResultUI(unittest.TestCase):
    def test_states_scope_races_and_private_data_clearing(self):
        fixture = ROOT / 'tests/fixtures/ocpp201_device_results_ui/tests.ts'
        expected = {
            fixture.resolve(),
            (ROOT / 'apps/console/ocpp201_device_results.ts').resolve(),
            (ROOT / 'packages/contracts/ocpp201_device_results.ts').resolve(),
        }
        with tempfile.TemporaryDirectory(prefix='evlab-device-result-ui-') as own:
            output = Path(own) / 'tests.cjs'
            build = subprocess.run(
                ['node', '-e', 'const fs=require("node:fs"); const r=require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:"node",format:"cjs",metafile:true}); fs.writeFileSync(process.argv[3],JSON.stringify(r.metafile));',
                 str(fixture), str(output), str(output) + '.meta.json'],
                cwd=ROOT, capture_output=True, text=True, timeout=20)
            self.assertEqual(build.returncode, 0, build.stderr)
            meta = json.loads(Path(str(output) + '.meta.json').read_text())
            self.assertEqual({(ROOT / p).resolve() for p in meta['inputs']}, expected)
            run = subprocess.run(['node', str(output)], cwd=ROOT,
                                 capture_output=True, text=True, timeout=20)
            self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
            self.assertEqual(run.stderr, '')
            self.assertRegex(run.stdout, re.compile(r'^# tests 56$', re.M))
            self.assertRegex(run.stdout, re.compile(r'^# pass 56$', re.M))
            self.assertRegex(run.stdout, re.compile(r'^# fail 0$', re.M))


if __name__ == '__main__':
    unittest.main()
