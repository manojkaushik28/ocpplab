"""Execute the published SDK snippets with a real native API, tenant and Keycloak machine grant."""
from pathlib import Path
import json,os,sys,subprocess,tempfile,time,unittest
from datetime import datetime,timezone
from identity_integration import IdentityTests,ROOT
from test_public_website import Page

class WebsiteExamples(IdentityTests):
 def test_published_sdk_examples_and_capability_claims(self):
  human=self.login(self.fixture(),'2')['access_token']
  status,org=self.api('POST','/v1/organizations',human,{'organizationName':'Public guide QA','workspaceName':'Snippet qualification','entityType':'company','country':'IN'},'guide-onboard')
  self.assertEqual(status,201,org);base=f'/v1/workspaces/{org["workspaceId"]}/environments/local'
  status,station=self.api('POST',base+'/stations',human,{'identity':'GUIDE-STATION-001','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},'guide-station');self.assertEqual(status,201,station)
  status,key=self.api('POST',base+'/credentials',human,{'name':'Public guide read only','scopes':['read'],'expiresAt':datetime.fromtimestamp(time.time()+3600,timezone.utc).isoformat()});self.assertEqual(status,201,key)
  token=key['token'];env=dict(os.environ,EVLAB_TOKEN=token,EVLAB_WORKSPACE_ID=org['workspaceId'],EVLAB_ENVIRONMENT_ID='local')
  sdk=Page((ROOT/'dist/developers/sdk/index.html').read_text())
  # Only origin/import placement changes for this disposable checkout; the published client calls stay exact.
  python=sdk.codes['sdk-python'].replace('http://127.0.0.1:8787',self.origin)
  result=subprocess.run([sys.executable,'-c',python],cwd=ROOT,env=dict(env,PYTHONPATH=str(ROOT/'packages/clients/python')),text=True,capture_output=True,timeout=15)
  self.assertEqual(result.returncode,0,result.stderr);self.assertIn(station['id'],result.stdout)
  with tempfile.TemporaryDirectory(prefix='website-example-',dir=ROOT/'.local') as temp:
   path=Path(temp);source=path/'example.mts';source.write_text(sdk.codes['sdk-ts'].replace("'@ev-charging-lab/client'",repr(str(ROOT/'packages/clients/typescript/dist/index.js'))).replace('http://127.0.0.1:8787',self.origin))
   compiled=subprocess.run([str(ROOT/'node_modules/.bin/tsc'),str(source),'--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext','--skipLibCheck','--outDir',str(path/'out')],cwd=ROOT,text=True,capture_output=True,timeout=20)
   self.assertEqual(compiled.returncode,0,compiled.stdout+compiled.stderr)
   result=subprocess.run(['node',str(path/'out/example.mjs')],cwd=ROOT,env=env,text=True,capture_output=True,timeout=15);self.assertEqual(result.returncode,0,result.stderr);self.assertIn(station['id'],result.stdout)
  status,catalog=self.api('GET','/v1/catalog',token);self.assertEqual(status,200,catalog);self.assertEqual(catalog['revision'],'local-v1.26');self.assertEqual(len(catalog['operations']),73)
  status,actions=self.api('GET',base+'/protocol/actions',token);self.assertEqual(status,200,actions);self.assertEqual(len(actions['items']),28);self.assertEqual(set(actions['executionActions']),{'BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction'})
  # Documentation does not confer permission to mutate, even through the same native API.
  self.assertEqual(self.api('POST',base+'/stations',token,{'identity':'DENIED-GUIDE','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},'denied-guide')[0],403)

def load_tests(loader,tests,pattern):return unittest.TestSuite([WebsiteExamples('test_published_sdk_examples_and_capability_claims')])
if __name__=='__main__':unittest.main()
