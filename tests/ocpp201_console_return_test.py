"""Execute the real browser return policy; no browser, identity or DB claim."""
from pathlib import Path
import json,subprocess,tempfile,unittest
from urllib.parse import urlencode
ROOT=Path(__file__).resolve().parents[1]
class Console201Return(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory(prefix='evlab201-return-');cls.addClassCleanup(cls.temp.cleanup)
  target=Path(cls.temp.name)
  subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'--target','ES2022','--module','ES2022','--strict','--skipLibCheck','--outDir',str(target),str(ROOT/'packages/contracts/console_workflow.ts')],cwd=ROOT,capture_output=True,text=True,check=True)
  (target/'package.json').write_text('{"type":"module"}')
  cls.module=(target/'console_workflow.js').as_uri()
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
 def test_session_login_return_preserves_observed_filters_and_original_attempt(self):
  listing='/w/pilot/e/local/sessions'
  attempt=listing+'/00000000-0000-4000-8000-000000000001.12'
  query=listing+'?runState=Passed&transactionState=Stop+acknowledged&limit=25'
  detail=attempt+'?'+urlencode({'sessionReturn':query,'from':'2026-12-29T00:00:00.000Z'})
  valid=[listing,query,attempt,detail,detail+'#main-content']
  self.assertEqual(self.returns(valid),valid)
  invalid=[listing+'?transactionState=Other',listing+'?limit=2&limit=4',
           listing+'?redirect=/platform','//example.invalid/']
  nested=[attempt+'?'+urlencode({'sessionReturn':back}) for back in invalid+['/w/other/e/local/sessions']]
  self.assertEqual(self.returns(invalid+nested),['/platform']*len(invalid+nested))
 def test_fleet_and_site_queries_survive_sign_in_without_reusing_a_cursor(self):
  base='/w/owned/e/local/'
  fleet=base+'stations?source=All&tag=night&q=North+Gate&connection=Ready&siteId=one&sort=identity-desc&limit=25'
  site=base+'sites?source=All&countryCode=IN&favoritesOnly=true&hasCoordinates=false&sort=name-asc&limit=50'
  detail=base+'stations/charger-1?'+urlencode({'inventoryReturn':fleet})
  valid=[site,fleet,detail,detail+'#main-content',base+'stations/charger-1']
  self.assertEqual(self.returns(valid),valid)
  invalid=[site+'&cursor=previous',site+'&favoritesOnly=false',site+'&redirect=/platform',
           base+'sites?source=Physical',base+'stations?source=Managed',base+'stations?limit=0',
           base+'stations?sort=name-asc',base+'stations/new?'+urlencode({'inventoryReturn':fleet})]
  nested=[base+'stations/charger-1?'+urlencode({'inventoryReturn':back})
          for back in [site, fleet+'&cursor=previous',fleet+'#main-content','/w/foreign/e/local/stations',
                       '/w/owned/e/other/stations','//example.invalid/stations']]
  self.assertEqual(self.returns(invalid+nested),['/platform']*len(invalid+nested))
if __name__=='__main__':unittest.main()
