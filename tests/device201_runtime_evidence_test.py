"""Controlled same-scope CAS/source/intent doubles, selected payload verdicts; no actual PG/IAM/socket/native proof."""
from pathlib import Path
import subprocess
import tempfile
import unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201RuntimeEvidenceTests(unittest.TestCase):
    def test_same_scope_ready_open_transition_original_sources(self):
        if not (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file():
            self.skipTest('Selected private artifacts unavailable; no download or substitute validator.')
        (ROOT/'.local').mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='device201-runtime-evidence-',dir=ROOT/'.local') as directory:
            bundle=Path(directory)/'evidence.cjs'
            subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_runtime_evidence/tests.ts'),
                '--bundle','--platform=node','--format=cjs',
                '--alias:@evlab/ocpp201-private-validator=./.local/ocpp201-runtime/runtime/private-validations.js',
                '--alias:@evlab/ocpp201-private-build=./.local/ocpp201-runtime/runtime/pinned_build.js',
                '--outfile='+str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
            result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            for label,count in [('tests',38),('pass',38),('fail',0),('skipped',0)]:
                self.assertRegex(result.stdout,rf'(?m)^# {label} {count}$')
if __name__=='__main__':unittest.main(verbosity=2)
