"""Exercise the published workflow against an owned clean coordinator's actual application DB.
Backend OIDC/HTML integration is explicitly not browser enrollment coverage.
"""
from datetime import datetime,timezone
import hashlib,json,os,sys,time,unittest,uuid
from pathlib import Path
from urllib.request import Request,urlopen
import xml.etree.ElementTree as ET
from identity_integration import IdentityTests,identity_setup,ROOT
sys.path.insert(0,str(ROOT/'scripts'));import local_db
PHASE=os.environ.get('LAB_CUSTOMER_PHASE','create')
RECORD=ROOT/'.local/customer-journey.json'

def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':')).encode()).hexdigest()

class CustomerJourney(IdentityTests):
 @classmethod
 def setUpClass(cls):
  if Path(os.environ.get('LAB_CUSTOMER_OWNED_SNAPSHOT','')).resolve()!=ROOT or ROOT.name!='source' or not ROOT.parent.name.startswith('dev032-') or int(local_db.PORT)==55439:raise RuntimeError('Refusing a non-owned customer qualification installation.')
  local_db.verify_cluster();cls.port=int(os.environ['LAB_CUSTOMER_API_PORT']);assert cls.port!=8792
  cls.origin=f'http://127.0.0.1:{cls.port}';cls.admin=identity_setup.admin_token();cls.users=[];cls.keep_user=None;cls.registered_fixture=None;cls.realm='/admin/realms/'+identity_setup.REALM;cls.issuer=identity_setup.BASE+'/realms/'+identity_setup.REALM
  assert cls.api('GET','/health/ready')[1]['ready'];assert cls.api('GET','/api/auth/config')[1]['mode']=='keycloak';assert cls.api('POST','/api/dev/session',value={'identity':'engineer'})[0]==404
 @classmethod
 def login(cls,fixture,level='1'):
  tokens=IdentityTests.login.__func__(cls,fixture,level)
  if fixture['username'].startswith('signup-'):cls.registered_fixture=dict(fixture)
  return tokens
 @classmethod
 def tearDownClass(cls):
  for user in cls.users:
   if user!=cls.keep_user:identity_setup.http(cls.realm+'/users/'+user,'DELETE',token=identity_setup.admin_token())
 def checked(self,method,path,token=None,value=None,status=200,key=None):
  actual,body=self.api(method,path,token,value,key);self.assertEqual(actual,status,body);return body
 def finish(self,base,run,token):
  for _ in range(200):
   result=self.checked('GET',base+'/runs/'+run['id'],token)
   if result['state'] not in ('Queued','Running'):return result
   time.sleep(.1)
  self.fail('Owned basic run did not reach a terminal result.')
 def test_03_first_result_failure_investigation_and_report(self):
  fixture=self.__class__.registered_fixture;self.assertIsNotNone(fixture,'The first workflow must use the account created through public registration.');token=self.login(fixture,'2')['access_token'];self.__class__.keep_user=fixture['id']
  org=self.checked('POST','/v1/organizations',token,{'organizationName':'Clean customer journey','workspaceName':'Customer first lab','entityType':'company','country':'IN'},201,str(uuid.uuid4()));base=f'/v1/workspaces/{org["workspaceId"]}/environments/local'
  station=self.checked('POST',base+'/stations',token,{'identity':'CUSTOMER-FIRST-001','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201,str(uuid.uuid4()))
  passed=self.finish(base,self.checked('POST',base+'/runs',token,{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':123},202,str(uuid.uuid4())),token)
  self.assertEqual((passed['state'],passed['gate'],passed['cleanup']),('Passed','Passed','Complete'))
  suite=self.checked('POST',base+'/suites',token,{'name':'Deliberate customer energy mismatch','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':123},{'kind':'assert-energy','value':150},{'kind':'local-stop'}]},201,str(uuid.uuid4()))
  failed=self.finish(base,self.checked('POST',base+'/runs',token,{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':123},202,str(uuid.uuid4())),token)
  self.assertEqual((failed['state'],failed['gate'],failed['cleanup']),('Failed','Blocked','Complete'))
  failure=next(c for c in failed['checks'] if not c['passed']);self.assertEqual((failure['expected'],failure['actual']),(150,123))
  frames=self.checked('GET',base+'/runs/'+failed['id']+'/frames',token)['items'];source=next(f for f in frames if str(f['sequence'])==str(failure['frameSequence']));self.assertEqual(source['action'],'MeterValues')
  passedframes=self.checked('GET',base+'/runs/'+passed['id']+'/frames',token)['items'];self.assertTrue(set(f['epoch'] for f in frames).isdisjoint(f['epoch'] for f in passedframes))
  report=self.checked('GET',base+'/runs/'+failed['id']+'/report',token);self.assertEqual(report['gate'],'Blocked')
  request=Request(self.origin+base+'/runs/'+failed['id']+'/report?format=junit',headers={'Authorization':'Bearer '+token,'Origin':self.origin})
  xml=urlopen(request,timeout=10).read().decode();testsuite=ET.fromstring(xml).find('testsuite');self.assertEqual(testsuite.attrib['failures'],'1')
  output=ROOT/'.local/customer-reports';output.mkdir(mode=0o700);(output/'failure.json').write_text(json.dumps(report,indent=2)+'\n');(output/'failure.xml').write_text(xml)
  for file in output.iterdir():file.chmod(0o600)
  grant=self.checked('POST',base+'/credentials',token,{'name':'Owned customer restart verification','scopes':['read','write','export'],'expiresAt':datetime.fromtimestamp(time.time()+3600,timezone.utc).isoformat()},201)
  record={'publicRegistrationUsed':True,'workspace':org['workspaceId'],'base':base,'stationId':station['id'],'passedRun':passed['id'],'failedRun':failed['id'],'failedFramesSha256':digest(frames),'failedEpochs':sorted(set(f['epoch'] for f in frames)),'failure':{'expected':150,'observed':123,'action':'MeterValues','sequence':failure['frameSequence']},'userId':fixture['id'],'token':grant['token'],'restartVerified':False}
  RECORD.write_text(json.dumps(record,indent=2)+'\n');RECORD.chmod(0o600)
 def test_04_restart_retains_original_evidence_and_new_run_is_separate(self):
  record=json.loads(RECORD.read_text());token=record['token'];base=record['base']
  try:
   before=self.checked('GET',base+'/runs/'+record['failedRun'],token);self.assertEqual((before['state'],before['gate']),('Failed','Blocked'))
   frames=self.checked('GET',base+'/runs/'+record['failedRun']+'/frames',token)['items'];self.assertEqual(digest(frames),record['failedFramesSha256'])
   recovered=self.finish(base,self.checked('POST',base+'/runs',token,{'stationId':record['stationId'],'suiteRevisionId':'local-charge@1','seed':123},202,str(uuid.uuid4())),token)
   self.assertEqual((recovered['state'],recovered['gate'],recovered['cleanup']),('Passed','Passed','Complete'))
   newframes=self.checked('GET',base+'/runs/'+recovered['id']+'/frames',token)['items'];self.assertTrue(set(record['failedEpochs']).isdisjoint(f['epoch'] for f in newframes));self.assertEqual(self.checked('GET',base+'/runs/'+record['failedRun'],token)['state'],'Failed')
   record.update(restartVerified=True,recoveredRun=recovered['id'],recoveredEpochs=sorted(set(f['epoch'] for f in newframes)))
  finally:
   identity_setup.http(self.realm+'/users/'+record['userId'],'DELETE',token=identity_setup.admin_token());record.pop('token',None);RECORD.write_text(json.dumps(record,indent=2)+'\n');RECORD.chmod(0o600)

def load_tests(loader,tests,pattern):
 names=['test_02_public_registration_verification_and_recovery','test_01_real_account_and_tenant_isolation','test_03_first_result_failure_investigation_and_report'] if PHASE=='create' else ['test_04_restart_retains_original_evidence_and_new_run_is_separate']
 return unittest.TestSuite(CustomerJourney(name) for name in names)
if __name__=='__main__':unittest.main(verbosity=2)
