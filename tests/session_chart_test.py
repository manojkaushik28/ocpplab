"""An original scatter chart must preserve real zero, omit gaps and never connect them."""
import base64,json,subprocess,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class SessionChart(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  path=ROOT/'.local/dev049/chart';path.mkdir(parents=True,exist_ok=True);subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'--target','ES2022','--module','ES2022','--strict','--skipLibCheck','--outDir',str(path),str(ROOT/'packages/ui/session_chart.ts')],cwd=ROOT,check=True,capture_output=True);cls.url='data:text/javascript;base64,'+base64.b64encode((path/'session_chart.js').read_bytes()).decode()
 def test_missing_power_is_not_zero_and_known_zero_uses_the_same_original_ordinal(self):
  code="import {sessionChart} from "+json.dumps(self.url)+";const p=[{ordinal:1,capturedAt:'2026-12-25T00:00:00Z',deliveredEnergyWh:0,powerW:null},{ordinal:2,capturedAt:'2026-12-25T00:00:01Z',deliveredEnergyWh:null,powerW:null},{ordinal:3,capturedAt:'2026-12-25T00:00:02Z',deliveredEnergyWh:1.1,powerW:0},{ordinal:4,capturedAt:null,deliveredEnergyWh:10,powerW:200}];console.log(JSON.stringify({energy:sessionChart(p,'energy'),power:sessionChart(p,'power')}));";r=subprocess.run(['node','--input-type=module','-e',code],cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(r.returncode,0,r.stderr);v=json.loads(r.stdout);self.assertEqual([p['ordinal'] for p in v['energy']['points']],[1,3]);self.assertEqual([p['value'] for p in v['power']['points']],[0]);self.assertEqual(v['power']['omitted'],3);self.assertEqual(v['power']['points'][0]['ordinal'],3);self.assertNotIn('segments',v['energy'])
if __name__=='__main__':unittest.main(verbosity=2)
