"""Real-account fleet reads, actual SDK/CLI parity and authority lost during a read wait."""
import json,os,select,subprocess,sys,unittest,uuid
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import ci_schedule_test as support
ROOT=Path(__file__).resolve().parents[1]
from evcharginglab import Client,LabError
class FleetAuthority(unittest.TestCase):
 for name in ['api','fixture','login','otp','setUpClass','cleanup','environment','start','checked','credential','poll','stop_probe']:locals()[name]=support.CiSchedule.__dict__[name]
 def setUp(self):support.CiSchedule.setUp(self)
 def tearDown(self):self.lab.sql("UPDATE evlab.schedules SET enabled=false WHERE workspace_id='"+self.workspace+"';")
 def inventory(self,token=None):return self.checked('GET',self.base+'/inventory/stations',token or self.human)
 def test_01_read_only_service_grant_and_both_sdks_and_native_cli_agree(self):
  grant=self.credential(['read']);client=Client(base_url=self.origin,token=grant['token'],workspace_id=self.workspace,environment_id='local');value=client.call('fleet.stations',query={'source':'All'});self.assertEqual((value['completeness'],value['returnedCount']),('Partial',1));self.assertEqual(value['items'][0]['id'],self.station['id']);self.assertEqual(len(list(client.pages('fleet.stations',limit=1))),1)
  env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_TOKEN']=grant['token'];result=subprocess.run([str(ROOT/'.local/native/lab'),'call','--operation','fleet.stations','--port',str(self.port),'--workspace',self.workspace,'--environment','local','--file','-'],input=json.dumps({'query':{'source':'All'}}),cwd=ROOT,env=env,capture_output=True,text=True,timeout=12);self.assertEqual(result.returncode,0,'Native fleet query failed.');self.assertEqual(json.loads(result.stdout)['items'][0]['id'],self.station['id']);self.assertNotIn(grant['token'],result.stdout+result.stderr)
  script="import {Client} from './packages/clients/typescript/dist/index.js';const c=new Client(JSON.parse(process.env.OWNED_FLEET_CLIENT));const pages=[];for await(const page of c.pages('fleet.stations',{limit:1,source:'All'}))pages.push({count:page.returnedCount,source:page.sources.map(s=>s.status),id:page.items[0].id});console.log(JSON.stringify(pages));";result=subprocess.run(['node','--input-type=module','-e',script],cwd=ROOT,env=dict(os.environ,OWNED_FLEET_CLIENT=json.dumps({'baseUrl':self.origin,'token':grant['token'],'workspaceId':self.workspace,'environmentId':'local'})),capture_output=True,text=True,timeout=12);self.assertEqual(result.returncode,0,'TypeScript fleet query failed.');self.assertEqual(json.loads(result.stdout),[{'count':1,'source':['Available','NotImplemented','NotImplemented'],'id':self.station['id']}])
 def test_02_current_operation_narrowing_revocation_and_foreign_membership_deny_reads(self):
  grant=self.credential(['read']);self.assertEqual(self.inventory(grant['token'])['returnedCount'],1);self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='[\"stations.list\"]'::jsonb WHERE id='"+grant['id']+"';");self.checked('GET',self.base+'/inventory/stations',grant['token'],status=403);self.checked('POST',self.base+'/credentials/'+grant['id']+'/revoke',self.human,{});self.checked('GET',self.base+'/inventory/stations',grant['token'],status=401);other=self.fixture();token=self.login(other,'2')['access_token'];self.checked('GET',self.base+'/inventory/stations',token,status=404)
 def test_03_real_human_session_revoked_during_observed_source_wait_does_not_return_rows(self):
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   lock.stdin.write("BEGIN;LOCK TABLE evlab.stations IN ACCESS EXCLUSIVE MODE;SELECT 'owned-fleet-lock';SELECT pg_sleep(2);COMMIT;\n");lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),'owned-fleet-lock')
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.api,'GET',self.base+'/inventory/stations',self.human)
    self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'WITH observed AS MATERIALIZED%';"),lambda value:value=='1','Inventory did not reach the owned source wait')
    support.identity_setup.http(self.realm+'/users/'+self.owner['id']+'/logout','POST',token=support.identity_setup.admin_token());status,body=pending.result(timeout=8);self.assertEqual(status,403);self.assertNotIn('items',body)
  finally:lock.stdin.close();lock.wait(timeout=5);lock.stdout.close();lock.stderr.close()
 def test_04_service_operation_removed_during_observed_source_wait_cannot_return_rows(self):
  grant=self.credential(['read']);lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   lock.stdin.write("BEGIN;LOCK TABLE evlab.stations IN ACCESS EXCLUSIVE MODE;SELECT 'owned-service-lock';SELECT pg_sleep(2);COMMIT;\n");lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),'owned-service-lock')
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.api,'GET',self.base+'/inventory/stations',grant['token']);self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'WITH observed AS MATERIALIZED%';"),lambda value:value=='1','Service inventory did not reach the owned source wait');self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='[\"stations.list\"]'::jsonb WHERE id='"+grant['id']+"';");status,body=pending.result(timeout=8);self.assertEqual(status,403);self.assertNotIn('items',body)
  finally:lock.stdin.close();lock.wait(timeout=5);lock.stdout.close();lock.stderr.close()
if __name__=='__main__':unittest.main(verbosity=2)
