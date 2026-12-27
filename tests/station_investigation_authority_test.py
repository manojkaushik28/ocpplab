"""Real MFA/service clients and authority revocation during an observed source wait."""
import json,os,select,subprocess,unittest
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import ci_schedule_test as support
import model_catalog_authority_test as model_support
from evcharginglab import Client
ROOT=Path(__file__).resolve().parents[1]

class StationInvestigationAuthority(unittest.TestCase):
 for name in ['api','fixture','login','otp','setUpClass','cleanup','environment','start','checked','credential','poll','stop_probe']:locals()[name]=support.CiSchedule.__dict__[name]
 cli=model_support.ModelCatalogAuthority.__dict__['cli']
 def setUp(self):support.CiSchedule.setUp(self);self.path=self.base+'/stations/'+self.station['id']+'/investigation'
 def tearDown(self):self.lab.sql("UPDATE evlab.schedules SET enabled=false WHERE workspace_id='"+self.workspace+"';")
 def test_01_read_only_python_typescript_native_cli_and_mcp_discovery_agree(self):
  grant=self.credential(['read']);client=Client(base_url=self.origin,token=grant['token'],workspace_id=self.workspace,environment_id='local');first=client.call('stationinvestigation.get',id=self.station['id']);again=self.cli(grant,'stationinvestigation.get',{'id':self.station['id']});self.assertEqual(first['configuration'],again['configuration']);self.assertEqual(first['history'],again['history']);self.assertIsNone(first['commands']['runAdmissionHref']);self.assertEqual(first['commands']['state'],'NotImplemented')
  script="import {Client} from './packages/clients/typescript/dist/index.js';const c=JSON.parse(process.env.OWNED_INVESTIGATION_CLIENT);const client=new Client(c.config);console.log(JSON.stringify(await client.call('stationinvestigation.get',{id:c.id})));";result=subprocess.run(['node','--input-type=module','-e',script],cwd=ROOT,env=dict(os.environ,OWNED_INVESTIGATION_CLIENT=json.dumps({'id':self.station['id'],'config':{'baseUrl':self.origin,'token':grant['token'],'workspaceId':self.workspace,'environmentId':'local'}})),capture_output=True,text=True,timeout=12);self.assertEqual(result.returncode,0,'TypeScript investigation read failed.');self.assertEqual(json.loads(result.stdout)['configuration'],first['configuration']);self.assertNotIn(grant['token'],result.stdout+result.stderr)
  status,tools=self.api('POST','/mcp',grant['token'],{'jsonrpc':'2.0','id':1,'method':'tools/list','params':{}});self.assertEqual(status,200,tools);self.assertIn('stationinvestigation_get',[tool['name'] for tool in tools['result']['tools']])
 def test_02_exact_operation_grant_removal_denies_further_investigation(self):
  self.checked('GET',self.path,self.grant['token']);self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='[\"stations.get\"]'::jsonb WHERE id='"+self.grant['id']+"';");self.checked('GET',self.path,self.grant['token'],status=403)
 def blocked_read(self,token,mutate):
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   lock.stdin.write("BEGIN;LOCK TABLE evlab.models IN ACCESS EXCLUSIVE MODE;SELECT 'owned-investigation-wait';SELECT pg_sleep(2);COMMIT;\n");lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),'owned-investigation-wait')
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.api,'GET',self.path,token);self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'WITH investigation AS MATERIALIZED%';"),lambda value:value=='1','Investigation query did not reach the actual owned source wait');mutate();status,value=pending.result(timeout=8);self.assertEqual(status,403);self.assertNotIn('configuration',value);self.assertNotIn('history',value)
  finally:lock.stdin.close();lock.wait(timeout=5);lock.stdout.close();lock.stderr.close()
 def test_03_operation_removed_during_source_wait_cannot_release_projection(self):
  self.blocked_read(self.grant['token'],lambda:self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='[\"stations.get\"]'::jsonb WHERE id='"+self.grant['id']+"';"))
 def test_04_human_logout_during_source_wait_cannot_release_projection(self):
  self.blocked_read(self.human,lambda:support.identity_setup.http(self.realm+'/users/'+self.owner['id']+'/logout','POST',token=support.identity_setup.admin_token()))

if __name__=='__main__':unittest.main(verbosity=2)
