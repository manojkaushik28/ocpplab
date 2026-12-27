"""Pure original-producer policy/transaction doubles; no actual SQL/IAM/runtime proof."""
from pathlib import Path
import json, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201ProvenanceTests(unittest.TestCase):
    def test_closed_original_producers_and_transaction_boundaries(self):
        tool=ROOT/'node_modules/.bin/esbuild'
        self.assertTrue(tool.is_file(), 'Install the existing locked development tools before this pure test.')
        (ROOT/'.local').mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='device201-provenance-',dir=ROOT/'.local') as output:
            bundle=Path(output)/'provenance.cjs'
            subprocess.run([str(tool),str(ROOT/'tests/fixtures/device201_provenance/tests.ts'),'--bundle','--platform=node','--format=cjs','--outfile='+str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
            result=subprocess.run(['node',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            report=json.loads(result.stdout)
            self.assertEqual(report['classification'],'PureControlledAdapters')
            self.assertEqual(report['tests'],73)
            self.assertEqual(report['passed'],73)
            self.assertEqual(len(report['results']),73)
            self.assertTrue(all(case['passed'] is True for case in report['results']))
if __name__=='__main__':unittest.main(verbosity=2)
