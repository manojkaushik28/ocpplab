"""Current real-account authorization at actual native source/workspace waits."""
import select,subprocess,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
import ci_schedule_test as support
import authorization_catalog_test as fixtures

class AuthorizationAuthority(unittest.TestCase):
 for name in ['api','fixture','login','otp','setUpClass','cleanup','environment','start','checked','credential','poll','stop_probe']:locals()[name]=support.CiSchedule.__dict__[name]
 def setUp(self):
  support.CiSchedule.setUp(self);self.catalog=self.checked('POST',self.base+'/authorization-catalogs',self.human,fixtures.catalog_body(),201,str(uuid.uuid4()))
 def tearDown(self):self.lab.sql("UPDATE evlab.schedules SET enabled=false WHERE workspace_id='"+self.workspace+"';")
 def blocked(self,method,path,token,body,sql,pattern,mutate):
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   lock.stdin.write("BEGIN;"+sql+";SELECT 'owned-authorization-wait';SELECT pg_sleep(2);COMMIT;\n");lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);first=lock.stdout.readline().strip();self.assertIn(first,[self.workspace,'owned-authorization-wait']);
   if first==self.workspace:self.assertEqual(lock.stdout.readline().strip(),'owned-authorization-wait')
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.api,method,path,token,body,str(uuid.uuid4()));self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE '"+pattern+"';"),lambda value:value=='1','Authorization request did not reach the actual owned wait');mutate();status,value=pending.result(timeout=8);self.assertEqual(status,403,value);self.assertNotIn('definition',value);self.assertNotIn('snapshot',value)
  finally:lock.stdin.close();lock.wait(timeout=5);lock.stdout.close();lock.stderr.close()
 def narrow(self):self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='[\"runs.create\",\"runs.get\"]'::jsonb WHERE id='"+self.grant['id']+"';")
 def test_01_create_operation_removed_during_workspace_wait_creates_no_revision_or_audit(self):
  before=self.lab.sql("SELECT count(*) FROM evlab.authorization_catalogs WHERE workspace_id='"+self.workspace+"';");self.blocked('POST',self.base+'/authorization-catalogs',self.grant['token'],fixtures.catalog_body(),"SELECT id FROM evlab.workspaces WHERE id='"+self.workspace+"' FOR UPDATE",'SELECT id FROM evlab.workspaces%',self.narrow);self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.authorization_catalogs WHERE workspace_id='"+self.workspace+"';"),before)
 def test_02_read_operation_removed_during_source_wait_releases_no_catalog(self):
  self.blocked('GET',self.base+'/authorization-catalogs/'+self.catalog['revisionId'],self.grant['token'],None,'LOCK TABLE evlab.authorization_catalogs IN ACCESS EXCLUSIVE MODE','SELECT * FROM evlab.authorization_catalogs%',self.narrow)
 def test_03_human_logout_during_source_wait_releases_no_catalog(self):
  self.blocked('GET',self.base+'/authorization-catalogs/'+self.catalog['revisionId'],self.human,None,'LOCK TABLE evlab.authorization_catalogs IN ACCESS EXCLUSIVE MODE','SELECT * FROM evlab.authorization_catalogs%',lambda:support.identity_setup.http(self.realm+'/users/'+self.owner['id']+'/logout','POST',token=support.identity_setup.admin_token()))
 def test_04_catalog_read_revoked_during_admission_wait_creates_no_run_or_binding(self):
  body={'stationId':self.station['id'],'suiteRevisionId':'local-charge@1','seed':0,'authorizationSelection':{'catalogRevisionId':self.catalog['revisionId'],'alias':'LAB_MEMBER'}};self.blocked('POST',self.base+'/runs',self.grant['token'],body,"SELECT id FROM evlab.workspaces WHERE id='"+self.workspace+"' FOR UPDATE",'SELECT id FROM evlab.workspaces%',self.narrow);self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.runs WHERE workspace_id='"+self.workspace+"';"),'0');self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.authorization_run_bindings WHERE workspace_id='"+self.workspace+"';"),'0')
 def test_05_queued_run_losing_catalog_read_authority_never_dispatches_protocol(self):
  body={'stationId':self.station['id'],'suiteRevisionId':'local-charge@1','seed':0,'authorizationSelection':{'catalogRevisionId':self.catalog['revisionId'],'alias':'LAB_MEMBER'}};run=self.checked('POST',self.base+'/runs',self.grant['token'],body,202,str(uuid.uuid4()));self.narrow();cls=type(self)
  try:
   cls.process.terminate();cls.process.wait(timeout=5);cls.runner_enabled=True;cls.start();row=self.poll(lambda:self.checked('GET',self.base+'/runs/'+run['id'],self.human),lambda row:row['state'] not in ['Queued','Running'],'Revoked selected authorization run did not terminalize');self.assertEqual((row['state'],row['reason'],row['gate']),('InfrastructureError','DISPATCH_REVOKED','Blocked'));self.assertEqual(self.checked('GET',self.base+'/runs/'+run['id']+'/frames',self.human)['items'],[])
  finally:cls.process.terminate();cls.process.wait(timeout=5);cls.runner_enabled=False;cls.start()

if __name__=='__main__':unittest.main(verbosity=2)
