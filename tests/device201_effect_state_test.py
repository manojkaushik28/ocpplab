"""Controlled state/intent validation only; no retained SQL/effect runtime claim."""
from pathlib import Path
import subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Device201EffectStateTests(unittest.TestCase):
 def test_original_state_intent_and_append_only_outcomes(self):
  with tempfile.TemporaryDirectory(prefix='evlab-device-effect-state-') as directory:
   bundle=Path(directory)/'state.cjs'
   subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_effect_state/tests.ts'),'--bundle','--platform=node','--format=cjs','--outfile='+str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertRegex(result.stdout,r'(?m)^# pass 18$');self.assertRegex(result.stdout,r'(?m)^# fail 0$')
if __name__=='__main__':unittest.main()
