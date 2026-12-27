"""Real-account original-model discovery/create parity and current authority at waits."""
import json,os,select,subprocess,unittest,uuid
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import ci_schedule_test as support
ROOT=Path(__file__).resolve().parents[1]
from evcharginglab import Client
class ModelCatalogAuthority(unittest.TestCase):
 for name in ['api','fixture','login','otp','setUpClass','cleanup','environment','start','checked','credential','poll','stop_probe']:locals()[name]=support.CiSchedule.__dict__[name]
 def setUp(self):support.CiSchedule.setUp(self)
 def tearDown(self):self.lab.sql("UPDATE evlab.schedules SET enabled=false WHERE workspace_id='"+self.workspace+"';")
 def client(self,token):return Client(base_url=self.origin,token=token,workspace_id=self.workspace,environment_id='local')
 def cli(self,grant,operation,envelope):
  env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_TOKEN']=grant['token'];result=subprocess.run([str(ROOT/'.local/native/lab'),'call','--operation',operation,'--port',str(self.port),'--workspace',self.workspace,'--environment','local','--file','-'],input=json.dumps(envelope),cwd=ROOT,env=env,capture_output=True,text=True,timeout=12);self.assertEqual(result.returncode,0,'Native original-model operation failed.');self.assertNotIn(grant['token'],result.stdout+result.stderr);return json.loads(result.stdout)
 def test_01_read_only_service_and_both_clients_discover_original_source_without_write_access(self):
  grant=self.credential(['read']);client=self.client(grant['token']);page=client.call('modelcatalog.list',query={'kind':'DC'});self.assertEqual(page['items'][0]['id'],'original-dc-50');self.assertEqual(self.cli(grant,'modelcatalog.get',{'id':'original-dc-50'}),page['items'][0]);self.checked('POST',self.base+'/model-catalog/original-dc-50/models',grant['token'],{'catalogRevision':'evlab-original-models@1','itemRevision':1},403,str(uuid.uuid4()))
  script="import {Client} from './packages/clients/typescript/dist/index.js';const c=new Client(JSON.parse(process.env.OWNED_MODEL_CLIENT));console.log(JSON.stringify(await c.call('modelcatalog.list',{query:{kind:'DC'}})));";result=subprocess.run(['node','--input-type=module','-e',script],cwd=ROOT,env=dict(os.environ,OWNED_MODEL_CLIENT=json.dumps({'baseUrl':self.origin,'token':grant['token'],'workspaceId':self.workspace,'environmentId':'local'})),capture_output=True,text=True,timeout=12);self.assertEqual(result.returncode,0,'TypeScript original-model discovery failed.');self.assertEqual(json.loads(result.stdout),page);self.assertNotIn(grant['token'],result.stdout+result.stderr)
 def test_02_python_and_native_cli_replay_one_original_template_materialization(self):
  key=str(uuid.uuid4());body={'catalogRevision':'evlab-original-models@1','itemRevision':1};model=self.client(self.grant['token']).call('modelcatalog.create',id='original-ac-74',body=body,idempotency_key=key);again=self.cli(self.grant,'modelcatalog.create',{'id':'original-ac-74','body':body,'idempotencyKey':key});self.assertEqual(again,model);self.assertEqual(model['catalogProvenance']['itemId'],'original-ac-74');self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.models WHERE workspace_id='"+self.workspace+"' AND catalog_provenance IS NOT NULL;"),'1')
 def waiting_create(self,token,mutate):
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   lock.stdin.write("BEGIN;SELECT id FROM evlab.workspaces WHERE id='"+self.workspace+"' FOR UPDATE;SELECT pg_sleep(2);COMMIT;\n");lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),self.workspace)
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.api,'POST',self.base+'/model-catalog/original-ac-74/models',token,{'catalogRevision':'evlab-original-models@1','itemRevision':1},str(uuid.uuid4()));self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM evlab.workspaces%';"),lambda value:value=='1','Original-model creation did not reach the owned workspace wait');mutate();status,value=pending.result(timeout=8);self.assertEqual(status,403);self.assertNotIn('revisionId',value)
  finally:lock.stdin.close();lock.wait(timeout=5);lock.stdout.close();lock.stderr.close()
  self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.models WHERE workspace_id='"+self.workspace+"' AND catalog_provenance IS NOT NULL;"),'0');self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.audit WHERE workspace_id='"+self.workspace+"' AND action='model.catalog_revision.created';"),'0')
 def test_03_service_operation_removed_during_wait_cannot_create_original_model(self):
  self.waiting_create(self.grant['token'],lambda:self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='[\"modelcatalog.list\"]'::jsonb WHERE id='"+self.grant['id']+"';"))
 def test_04_human_logout_during_wait_cannot_create_original_model(self):
  self.waiting_create(self.human,lambda:support.identity_setup.http(self.realm+'/users/'+self.owner['id']+'/logout','POST',token=support.identity_setup.admin_token()))
if __name__=='__main__':unittest.main(verbosity=2)
