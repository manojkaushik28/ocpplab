"""Pure actual diagnostic helper; no selected authority or actor substitutes."""
from pathlib import Path
import importlib.util,json,os,shutil,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class StartDiagnosticTests(unittest.TestCase):
 def test_closed_original_start_diagnostics(self):
  spec=importlib.util.spec_from_file_location('diagnostic_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
  node=shutil.which('node');self.assertIsNotNone(node);env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']='/usr/bin:/bin:/usr/sbin:/sbin'
  with tempfile.TemporaryDirectory(prefix='start-diagnostics-',dir=ROOT/'.local')as tmp:
   out=Path(tmp)/'tests.cjs';meta=Path(tmp)/'meta.json';args=[node,str(ROOT/'node_modules/esbuild/bin/esbuild'),str(ROOT/'tests/fixtures/device201_start_diagnostics/tests.ts'),'--bundle','--platform=node','--outfile='+str(out),'--metafile='+str(meta)]
   result=bounded.run(args,ROOT,env,15);self.assertEqual(result['returncode'],0);self.assertTrue(result['ownedProcessGroupGone']);inputs=set(json.loads(meta.read_text())['inputs']);self.assertEqual(inputs,{'tests/fixtures/device201_start_diagnostics/tests.ts','apps/api/device201/original-start-diagnostics.ts','apps/api/device201/startup-boundary.ts'})
   result=bounded.run([node,'--test',str(out)],ROOT,env,15);self.assertTrue(result['ownedProcessGroupGone']);self.assertEqual(result['returncode'],0,result['stdout']+result['stderr']);self.assertEqual(result['stderrBytes'],0)
   for name,count in [('tests',15),('pass',15),('fail',0),('skipped',0)]:self.assertRegex(result['stdout'],rf'(?m)^# {name} {count}$')
if __name__=='__main__':unittest.main(verbosity=2)
