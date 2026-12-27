"""Execute the real browser return policy; no browser, identity or DB claim."""
from pathlib import Path
import base64,json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class Console201Return(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory(prefix='evlab201-return-');cls.addClassCleanup(cls.temp.cleanup)
  target=Path(cls.temp.name)
  subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'--target','ES2022','--module','ES2022','--strict','--skipLibCheck','--outDir',str(target),str(ROOT/'packages/contracts/console_workflow.ts')],cwd=ROOT,capture_output=True,text=True,check=True)
  cls.module='data:text/javascript;base64,'+base64.b64encode((target/'console_workflow.js').read_bytes()).decode()
 def returns(self,values):
  code='import {safeConsoleReturn} from '+json.dumps(self.module)+';console.log(JSON.stringify('+json.dumps(values)+'.map(safeConsoleReturn)));'
  result=subprocess.run(['node','--input-type=module','-e',code],cwd=ROOT,capture_output=True,text=True,check=True,timeout=10)
  return json.loads(result.stdout)
 def test_new_sections_keep_the_exact_scoped_return(self):
  base='/w/owned-workspace/e/local/'
  values=[base+screen+fragment for screen in ['ocpp201','ocpp201/models','ocpp201/suites','test-tariffs'] for fragment in ['', '#main-content']]
  self.assertEqual(self.returns(values),values)
 def test_new_namespace_does_not_admit_unknown_paths_or_queries(self):
  base='/w/owned/e/local/'
  values=[base+screen for screen in ['ocpp202','ocpp201/targets','ocpp201/runs','ocpp201/models/revisions','ocpp201?runId=x','ocpp201/models?returnTo=//evil.invalid','ocpp201#frame-1','ocpp201/%6dodels','1ocpp201']]
  self.assertEqual(self.returns(values),['/platform']*len(values))
 def test_external_and_control_character_returns_remain_denied(self):
  values=['https://evil.invalid/w/owned/e/local/ocpp201','//evil.invalid/ocpp201','/\\evil.invalid/ocpp201','/w/owned/e/local/ocpp201\n','/w/owned/e/local/ocpp201%2Fmodels',None,{},42]
  self.assertEqual(self.returns(values),['/platform']*len(values))
 def test_existing_supported_returns_and_trace_context_are_preserved(self):
  values=['/platform','/onboarding','/w/owned/e/local/stations/new','/w/owned/e/local/runs/original-run#frame-12','/w/owned/e/local/traces?action=Heartbeat&direction=out','/w/owned/e/local/suites?cursor=opaque&limit=20']
  self.assertEqual(self.returns(values),values)
if __name__=='__main__':unittest.main()
