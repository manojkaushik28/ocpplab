"""Real-account personal preferences, native clients and authority at mutation waits."""
import json,os,select,subprocess,unittest,uuid
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import ci_schedule_test as support
ROOT=Path(__file__).resolve().parents[1]
from evcharginglab import Client
class SiteAuthority(unittest.TestCase):
 for name in ['api','fixture','login','otp','setUpClass','cleanup','environment','start','checked','credential','poll','stop_probe']:locals()[name]=support.CiSchedule.__dict__[name]
 def setUp(self):
  support.CiSchedule.setUp(self);self.site=self.checked('POST',self.base+'/sites',self.human,{'name':'Owned private site','latitude':0,'longitude':0},201,str(uuid.uuid4()))
 def tearDown(self):self.lab.sql("UPDATE evlab.schedules SET enabled=false WHERE workspace_id='"+self.workspace+"';")
 def member(self):
  user=self.fixture();token=self.login(user,'2')['access_token'];invitation=self.checked('POST',self.base+'/invitations',self.human,{'email':user['username'],'role':'Viewer'},201);self.checked('POST','/v1/invitations/accept',token,{'token':invitation['token']});return user,token
 def preference(self,token,value=True,revision=0,key=None,status=200):return self.checked('POST',self.base+'/sites/'+self.site['id']+'/favorite',token,{'favorite':value,'revision':revision},status,key or str(uuid.uuid4()))
 def inspect(self,token=None):return self.checked('GET',self.base+'/sites/'+self.site['id'],token or self.human)
 def test_01_viewer_owns_private_favorite_without_operational_write_authority(self):
  user,token=self.member();self.assertEqual(self.preference(token)['revision'],1);self.assertEqual((self.inspect(token)['favorite'],self.inspect()['favorite']),(True,False));self.assertEqual(self.checked('GET',self.base+'/sites?favoritesOnly=true',token)['items'][0]['id'],self.site['id']);self.assertEqual(self.checked('GET',self.base+'/sites?favoritesOnly=true',self.human)['items'],[])
  for method,path,body in [('POST','/sites',{'name':'Denied'}),('PATCH','/sites/'+self.site['id'],{'revision':1,'name':'Denied'}),('POST','/stations/site-assignment',{'siteId':self.site['id'],'siteRevision':1,'stations':[{'id':self.station['id'],'revision':1}]})]:self.checked(method,self.base+path,token,body,403,str(uuid.uuid4()))
  self.assertEqual((self.inspect()['name'],self.inspect()['stationCount']),('Owned private site',0))
 def test_02_machine_neither_reads_owner_preference_nor_mutates_favorites(self):
  self.preference(self.human);row=self.inspect(self.grant['token']);self.assertEqual((row['favorite'],row['favoriteRevision'],row['personalPreferences']),(None,None,'UnavailableForMachine'));self.checked('GET',self.base+'/sites?favoritesOnly=true',self.grant['token'],status=403);self.preference(self.grant['token'],status=403);other=self.fixture();token=self.login(other,'2')['access_token'];self.checked('GET',self.base+'/sites/'+self.site['id'],token,status=404);self.preference(token,status=404);self.assertTrue(self.inspect()['favorite'])
 def test_03_competing_preference_revisions_and_old_receipt_never_reapply(self):
  path=self.base+'/sites/'+self.site['id']+'/favorite';keys=[str(uuid.uuid4()) for _ in range(2)];body={'favorite':True,'revision':0}
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda key:self.api('POST',path,self.human,body,key),keys))
  self.assertEqual(sorted(row[0] for row in results),[200,409]);winner=next(i for i,row in enumerate(results) if row[0]==200);self.preference(self.human,False,1);again=self.preference(self.human,True,0,keys[winner]);self.assertEqual(again,results[winner][1]);self.assertEqual((self.inspect()['favorite'],self.inspect()['favoriteRevision']),(False,2));self.checked('PATCH',self.base+'/sites/'+self.site['id'],self.human,{'revision':1,'archived':True},key=str(uuid.uuid4()));self.preference(self.human,True,2,status=409);self.preference(self.human,False,2);self.assertEqual(self.inspect()['favoriteRevision'],2)
 def test_04_both_sdks_and_native_cli_share_site_query_update_and_atomic_assignment(self):
  grant=self.credential();client=Client(base_url=self.origin,token=grant['token'],workspace_id=self.workspace,environment_id='local');self.assertEqual(client.call('sites.get',id=self.site['id'])['id'],self.site['id']);self.assertEqual(len(list(client.pages('sites.list',limit=1))),1);updated=client.call('sites.update',id=self.site['id'],body={'revision':1,'operatorLabel':'Owned SDK grouping'},idempotency_key=str(uuid.uuid4()));self.assertEqual(updated['revision'],2)
  env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_TOKEN']=grant['token'];command=[str(ROOT/'.local/native/lab'),'call','--operation','stations.assignsite','--port',str(self.port),'--workspace',self.workspace,'--environment','local','--file','-'];body={'idempotencyKey':str(uuid.uuid4()),'body':{'siteId':self.site['id'],'siteRevision':2,'stations':[{'id':self.station['id'],'revision':1}]}};result=subprocess.run(command,input=json.dumps(body),cwd=ROOT,env=env,capture_output=True,text=True,timeout=12);self.assertEqual(result.returncode,0,'Native assignment command failed.');self.assertEqual(json.loads(result.stdout)['changedCount'],1);self.assertNotIn(grant['token'],result.stdout+result.stderr)
  script="import {Client} from './packages/clients/typescript/dist/index.js';const c=new Client(JSON.parse(process.env.OWNED_SITE_CLIENT));const pages=[];for await(const p of c.pages('sites.list',{limit:1,operatorLabel:'SDK'}))pages.push({id:p.items[0].id,count:p.items[0].stationCount,favorite:p.items[0].favorite});console.log(JSON.stringify(pages));";result=subprocess.run(['node','--input-type=module','-e',script],cwd=ROOT,env=dict(os.environ,OWNED_SITE_CLIENT=json.dumps({'baseUrl':self.origin,'token':grant['token'],'workspaceId':self.workspace,'environmentId':'local'})),capture_output=True,text=True,timeout=12);self.assertEqual(result.returncode,0,'TypeScript site query failed.');self.assertEqual(json.loads(result.stdout),[{'id':self.site['id'],'count':1,'favorite':None}]);self.assertNotIn(grant['token'],result.stdout+result.stderr)
 def paused_mutation(self,token,path,body,revoke):
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   lock.stdin.write("BEGIN;SELECT id FROM evlab.workspaces WHERE id='"+self.workspace+"' FOR UPDATE;SELECT pg_sleep(2);COMMIT;\n");lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),self.workspace)
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.api,'POST' if path.endswith('favorite') else 'PATCH',path,token,body,str(uuid.uuid4()));self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM evlab.workspaces%';"),lambda value:value=='1','Mutation did not actually wait on the owned workspace lock');revoke();status,result=pending.result(timeout=8);self.assertEqual(status,403);self.assertNotIn('recordedAt',result)
  finally:lock.stdin.close();lock.wait(timeout=5);lock.stdout.close();lock.stderr.close()
 def test_05_human_session_lost_during_mutation_wait_cannot_publish_preference(self):
  self.paused_mutation(self.human,self.base+'/sites/'+self.site['id']+'/favorite',{'favorite':True,'revision':0},lambda:support.identity_setup.http(self.realm+'/users/'+self.owner['id']+'/logout','POST',token=support.identity_setup.admin_token()));self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.site_favorites WHERE workspace_id='"+self.workspace+"';"),'0')
 def test_06_service_operation_removed_during_mutation_wait_cannot_edit_site(self):
  self.paused_mutation(self.grant['token'],self.base+'/sites/'+self.site['id'],{'revision':1,'name':'Denied after wait'},lambda:self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='[\"sites.get\"]'::jsonb WHERE id='"+self.grant['id']+"';"));self.assertEqual((self.inspect()['name'],self.inspect()['revision']),('Owned private site',1))
if __name__=='__main__':unittest.main(verbosity=2)
