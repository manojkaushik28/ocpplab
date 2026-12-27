"""Actual MFA accounts, client/export parity and authority lost during evidence waits."""
import json,os,select,subprocess,unittest,uuid
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import ci_schedule_test as support
ROOT=Path(__file__).resolve().parents[1]
from evcharginglab import Client,LabError
class SessionHistoryAuthority(unittest.TestCase):
 runner_enabled=True
 for name in ['api','fixture','login','otp','setUpClass','cleanup','environment','start','checked','credential','poll','stop_probe']:locals()[name]=support.CiSchedule.__dict__[name]
 def setUp(self):
  support.CiSchedule.setUp(self);self.run=self.checked('POST',self.base+'/runs',self.human,{'stationId':self.station['id'],'suiteRevisionId':'local-charge@1','seed':49},202,str(uuid.uuid4()));self.poll(lambda:self.checked('GET',self.base+'/runs/'+self.run['id'],self.human),lambda row:row['state'] not in ['Running','Queued'],'Owned session did not complete');self.row=self.checked('GET',self.base+'/session-history?runId='+self.run['id'],self.human)['items'][0]
 def tearDown(self):self.lab.sql("UPDATE evlab.schedules SET enabled=false WHERE workspace_id='"+self.workspace+"';")
 def test_01_python_typescript_and_native_cli_read_export_share_current_measurements(self):
  grant=self.credential(['read','export']);client=Client(base_url=self.origin,token=grant['token'],workspace_id=self.workspace,environment_id='local');page=list(client.pages('sessionhistory.list',runId=self.run['id'],limit=1))[0];self.assertEqual(page['items'][0]['id'],self.row['id']);detail=client.call('sessionhistory.get',id=self.row['id']);export=client.call('sessionhistory.export',id=self.row['id']);self.assertEqual(detail['measurements'],export['measurements']);readonly=self.credential(['read']);self.checked('GET',self.base+'/session-history/'+self.row['id']+'/export',readonly['token'],status=403)
  env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_TOKEN']=grant['token'];result=subprocess.run([str(ROOT/'.local/native/lab'),'call','--operation','sessionhistory.export','--port',str(self.port),'--workspace',self.workspace,'--environment','local','--file','-'],input=json.dumps({'id':self.row['id']}),cwd=ROOT,env=env,capture_output=True,text=True,timeout=12);self.assertEqual(result.returncode,0,'Native session export failed.');self.assertEqual(json.loads(result.stdout)['measurements'],detail['measurements']);self.assertNotIn(grant['token'],result.stdout+result.stderr)
  script="import {Client} from './packages/clients/typescript/dist/index.js';const c=JSON.parse(process.env.OWNED_SESSION_CLIENT);const client=new Client(c.config);console.log(JSON.stringify((await client.call('sessionhistory.get',{id:c.id})).measurements));";result=subprocess.run(['node','--input-type=module','-e',script],cwd=ROOT,env=dict(os.environ,OWNED_SESSION_CLIENT=json.dumps({'id':self.row['id'],'config':{'baseUrl':self.origin,'token':grant['token'],'workspaceId':self.workspace,'environmentId':'local'}})),capture_output=True,text=True,timeout=12);self.assertEqual(result.returncode,0,'TypeScript session detail failed.');self.assertEqual(json.loads(result.stdout),detail['measurements']);self.assertNotIn(grant['token'],result.stdout+result.stderr)
 def blocked_read(self,token,path,mutate):
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   lock.stdin.write("BEGIN;LOCK TABLE evlab.frames IN ACCESS EXCLUSIVE MODE;SELECT 'owned-history-wait';SELECT pg_sleep(2);COMMIT;\n");lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),'owned-history-wait')
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.api,'GET',path,token);self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'WITH attempts AS MATERIALIZED%';"),lambda value:value=='1','Evidence query did not reach the actual owned source wait');mutate();status,value=pending.result(timeout=8);self.assertEqual(status,403);self.assertNotIn('measurements',value);self.assertNotIn('items',value)
  finally:lock.stdin.close();lock.wait(timeout=5);lock.stdout.close();lock.stderr.close()
 def test_02_export_entitlement_revoked_during_source_wait_does_not_return_evidence_or_audit(self):
  self.blocked_read(self.grant['token'],self.base+'/session-history/'+self.row['id']+'/export',lambda:self.lab.sql("UPDATE evlab.export_grants SET active=false WHERE workspace_id='"+self.workspace+"';"));self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.audit WHERE workspace_id='"+self.workspace+"' AND action='session.measurements.exported';"),'0')
 def test_03_human_logout_during_source_wait_cannot_read_session_detail(self):
  self.blocked_read(self.human,self.base+'/session-history/'+self.row['id'],lambda:support.identity_setup.http(self.realm+'/users/'+self.owner['id']+'/logout','POST',token=support.identity_setup.admin_token()))
 def test_04_current_operation_narrowing_during_source_wait_cannot_return_rows(self):
  self.blocked_read(self.grant['token'],self.base+'/session-history',lambda:self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='[\"stations.list\"]'::jsonb WHERE id='"+self.grant['id']+"';"))
if __name__=='__main__':unittest.main(verbosity=2)
