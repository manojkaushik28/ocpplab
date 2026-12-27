"""Original actual-native resource store qualification, one disposable cluster."""
from concurrent.futures import ThreadPoolExecutor
import hashlib,json,os,shutil,subprocess,sys,threading,unittest,uuid
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab,DATABASE
OUTPUT=ROOT/'.local/dev045-resources201';NATIVE=OUTPUT/'resource-qualification'
BASELINE='ocpp201-ed4-errata-2026-11-app15';PROFILE='local-ocpp201-internal@1'
OPS=['models201.create','models201.revise','models201.list','models201.get','suites201.create','suites201.revise','suites201.list','suites201.get','targets201.list']
SOURCES=['apps/api/ocpp201-resource-qualification.ts','apps/api/ocpp201_resources.ts','packages/contracts/ocpp201_resources.ts','packages/contracts/ocpp201_runtime.ts']
def sqltext(value):return "'"+str(value).replace("'","''")+"'"
def model(**changes):return {'format':'local-ocpp201-model@1','protocol':'OCPP 2.0.1','baselineId':BASELINE,'profile':PROFILE,'name':'Owned model201','description':'Original local model definition','kind':'AC','maxPowerKw':7.4,'connectorType':'Type2','vendorName':'EV Charging Lab','wireModel':'EVLabVirtual201','firmwareVersion':None,**changes}
def fixture():return {'format':'local-ocpp201-reference@1','profile':PROFILE,'bootResponses':[{'status':'Accepted','intervalSeconds':60}],'identities':[{'alias':'LocalDriver','decision':'Accepted','validUntil':None,'cacheExpiry':None,'evseIds':[1]}],'logicalEpoch':'2026-12-26T00:00:00.000Z','meterUnit':'Wh','initialEnergyWh':1000}
def suite(**changes):return {'format':'local-ocpp201-suite@1','protocol':'OCPP 2.0.1','baselineId':BASELINE,'profile':PROFILE,'name':'Owned suite201','description':'Original local suite definition','fixture':fixture(),
 'steps':[{'id':'Connect','title':'Connect','description':'Owned loopback','kind':'connect'},{'id':'Boot','title':'Boot','description':'Observe registration','kind':'boot'}],
 'assertions':[{'id':'Accepted','title':'Accepted','description':'Actual result','afterStep':1,'subject':'registration','expected':'Accepted','required':True}],**changes}

class ResourceStore201(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  if not NATIVE.is_file():raise RuntimeError('Build the dedicated native resource fixture first.')
  OUTPUT.mkdir(parents=True,exist_ok=True);cls.lab=WorkspaceLab();cls.addClassCleanup(cls.cleanup_owned)
  cls.lab.guard()
  # This checkpoint qualifies CRUD against the prior001..046 schema only.
  # Newer central execution migrations are separate qualification scope.
  for path in (cls.lab.db.ROOT/'apps/api/migrations').glob('*.sql'):
   if int(path.name[:3])>46:path.unlink()
  cls.lab.db.DATA.parent.mkdir(parents=True,exist_ok=True)
  done=subprocess.run([cls.lab.db.tool('initdb'),'-D',str(cls.lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
  if done.returncode:raise RuntimeError('Owned resource cluster init failed.')
  cls.lab.start_db();cls.lab.db.migrate(DATABASE)
  cls.lab.sql('CREATE TABLE evlab.resource201_fixture_gates(workspace_id text NOT NULL,identity text NOT NULL,operation text NOT NULL,allowed boolean NOT NULL DEFAULT true,PRIMARY KEY(workspace_id,identity,operation));')
  cls.env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=cls.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=DATABASE,LAB_QUALIFICATION_DATA_DIR=str(cls.lab.db.DATA))
  cls.results=[];cls.resultLock=threading.Lock();cls.pins={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in SOURCES};cls.binary=hashlib.sha256(NATIVE.read_bytes()).hexdigest()
 @classmethod
 def cleanup_owned(cls):
  cls.lab.close();cls.lab.guard();data=cls.lab.db.DATA
  status=subprocess.run([cls.lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode
  if status==0 or data.is_symlink() or not data.resolve().is_relative_to(cls.lab.output.resolve()):raise RuntimeError('Refusing foreign/running resource PGDATA removal.')
  shutil.rmtree(data)
  (OUTPUT/'postgres-fixture-receipt.json').write_text(json.dumps({'fixture':str(cls.lab.output.relative_to(ROOT)),'port':int(cls.lab.db.PORT),'normalPortExcluded':int(cls.lab.db.PORT)!=55439,'stopped':True,'ownedPgdataRemoved':not data.exists(),'appliedMigrations':[p.name for p in sorted((cls.lab.db.ROOT/'apps/api/migrations').glob('*.sql'))],'migrations':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in (cls.lab.db.ROOT/'apps/api/migrations').glob('*.sql') if p.name.startswith(('045_','046_'))}},indent=2)+'\n')
 def setUp(self):self.workspace=self.context()
 def context(self):
  w='resource-'+uuid.uuid4().hex[:14]
  self.lab.sql(f"INSERT INTO evlab.workspaces VALUES('{w}','Original resource fixture'); INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{w}','engineering','Engineering'); INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{w}','local','engineering','Local'); INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{w}','engineer','Operator'),('{w}','viewer','Viewer'); SELECT evlab.ensure_internal_201_target('{w}','local');")
  for principal in ['engineer','viewer']:
   for op in OPS:self.lab.sql(f"INSERT INTO evlab.resource201_fixture_gates VALUES('{w}','{principal}','{op}',true);")
  return w
 def call(self,operations,expected=None,workspace=None,principal='engineer',**options):
  path=OUTPUT/('input-'+uuid.uuid4().hex+'.json');path.write_text(json.dumps({'workspaceId':workspace or self.workspace,'principal':principal,'operations':operations,**options})+'\n')
  done=subprocess.run([str(NATIVE),str(path)],cwd=ROOT,env=self.env,capture_output=True,text=True,timeout=30);self.assertEqual(done.stderr,'');body=json.loads(done.stdout)
  self.assertEqual(done.returncode,2 if expected else 0,body)
  if expected:self.assertEqual(body['code'],expected,body)
  else:self.assertTrue(body['ok']);self.assertFalse(body['apiActivated']);self.assertFalse(body['protocolExecution'])
  for name,sha in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),sha,name+' changed during qualification')
  with self.resultLock:
   self.results.append({'test':self.id().split('.')[-1],'ok':body['ok'],'code':body.get('code'),'expectedCode':expected,'matchedExpected':True,'completed':body['completed'],'gateCalls':body['gateCalls']})
   (OUTPUT/'native-resource-results.json').write_text(json.dumps({'binarySha256':self.binary,'sourceHashes':self.pins,'cases':self.results,'scope':'isolated native/PG resource store, no API activation'},indent=2)+'\n')
  return body['results'] if not expected else body
 def create(self,family='model',key=None,**changes):return self.call([{'kind':family+'-create','value':model(**changes) if family=='model' else suite(**changes),'key':key or uuid.uuid4().hex}])[0]
 def count(self,table):return int(self.lab.sql('SELECT count(*) FROM evlab.'+table+' WHERE workspace_id='+sqltext(self.workspace)+';'))
 def test_01_model_create_get_list_and_immutable_source(self):
  value=self.create();self.assertTrue(value['runtimeCompatible']);self.assertEqual((value['revision'],value['protocol'],value['physicalCapability']),(1,'OCPP 2.0.1','Unverified'));self.assertEqual(len(value['fingerprint']),64)
  got,listing=self.call([{'kind':'model-get','id':value['revisionId']},{'kind':'model-list'}]);self.assertEqual(got,value);self.assertEqual(listing['items'],[value]);self.assertEqual((listing['matchedCount'],listing['returnedCount'],listing['truncated']),(1,1,False))
  with self.assertRaisesRegex(RuntimeError,'immutable'):self.lab.sql('UPDATE evlab.models SET name=\'changed\' WHERE workspace_id='+sqltext(self.workspace)+';')
 def test_02_suite_create_get_list_and_immutable_source(self):
  value=self.create('suite');got,listing=self.call([{'kind':'suite-get','id':value['revisionId']},{'kind':'suite-list'}]);self.assertTrue(value['runtimeCompatible']);self.assertEqual(got,value);self.assertEqual(listing['items'],[value])
  with self.assertRaisesRegex(RuntimeError,'immutable'):self.lab.sql('UPDATE evlab.suites SET name=\'changed\' WHERE workspace_id='+sqltext(self.workspace)+';')
 def test_03_exact_create_receipt_replay_conflict_and_concurrency(self):
  for family in ['model','suite']:
   key=uuid.uuid4().hex;first=self.create(family,key);same=self.create(family,key);self.assertEqual(first,same)
   value=model(name='Changed') if family=='model' else suite(name='Changed');self.call([{'kind':family+'-create','value':value,'key':key}],expected='IDEMPOTENCY_CONFLICT')
  key=uuid.uuid4().hex
  with ThreadPoolExecutor(max_workers=3) as pool:items=list(pool.map(lambda _:self.create('model',key),range(3)))
  self.assertEqual(len({value['revisionId'] for value in items}),1)
 def test_04_exact_parent_revisions_stale_parent_and_replay(self):
  for family in ['model','suite']:
   first=self.create(family);key=uuid.uuid4().hex;value=model(name='Revision two') if family=='model' else suite(name='Revision two');op={'kind':family+'-revise','parent':first['revisionId'],'value':value,'key':key}
   second=self.call([op])[0];self.assertEqual((second['familyId'],second['revision'],second['parentRevisionId']),(first['familyId'],2,first['revisionId']));self.assertEqual(self.call([op])[0],second)
   self.call([{**op,'key':uuid.uuid4().hex}],expected='REVISION_CONFLICT');self.assertEqual(self.call([{'kind':family+'-get','id':first['revisionId']}])[0],first)
 def test_05_gate_revoked_before_receipt_replay_no_new_effect(self):
  for family in ['model','suite']:
   key=uuid.uuid4().hex;self.create(family,key);table='models' if family=='model' else 'suites';before=self.count(table)
   replay=self.call([{'kind':family+'-create','value':model() if family=='model' else suite(),'key':key}],expected='RESOURCE_GATE_REVOKED',denyAt=2);self.assertEqual(replay['completed'],0);self.assertNotIn('results',replay)
   self.lab.sql(f"UPDATE evlab.resource201_fixture_gates SET allowed=false WHERE workspace_id='{self.workspace}' AND identity='engineer' AND operation='{family}s201.create';")
   self.call([{'kind':family+'-create','value':model() if family=='model' else suite(),'key':key}],expected='RESOURCE_GATE_REVOKED');self.assertEqual(self.count(table),before)
 def test_06_mid_operation_gate_loss_rolls_back_resource_audit_and_receipt(self):
  for family in ['model','suite']:
   self.call([{'kind':family+'-create','value':model() if family=='model' else suite(),'key':uuid.uuid4().hex}],expected='RESOURCE_GATE_REVOKED',denyAt=2)
   self.assertEqual(self.count('models' if family=='model' else 'suites'),0)
  self.assertEqual(self.count('idempotency'),0);self.assertEqual(self.count('audit'),0)
 def test_07_current_membership_and_viewer_denial(self):
  value=self.create();self.call([{'kind':'model-get','id':value['revisionId']}],principal='viewer');self.call([{'kind':'model-create','value':model(),'key':uuid.uuid4().hex}],expected='ACCESS_DENIED',principal='viewer',staleRole='Operator')
  self.lab.sql(f"UPDATE evlab.members SET active=false WHERE workspace_id='{self.workspace}' AND identity='engineer';")
  self.call([{'kind':'model-list'}],expected='NOT_FOUND');self.call([{'kind':'suite-create','value':suite(),'key':uuid.uuid4().hex}],expected='NOT_FOUND')
 def test_08_foreign_scope_hides_model_suite_and_target(self):
  item=self.create();other=self.create('suite');foreign=self.context()
  self.call([{'kind':'model-get','id':item['revisionId']}],workspace=foreign,expected='NOT_FOUND');self.call([{'kind':'suite-get','id':other['revisionId']}],workspace=foreign,expected='NOT_FOUND')
  self.call([{'kind':'target-load','id':'missing-target'}],workspace=foreign,expected='NOT_FOUND')
 def test_09_invalid_definitions_never_create_receipts_or_resources(self):
  for value in [model(protocol='OCPP 1.6J'),model(baselineId='unselected'),model(extra=True),model(kind='DC',connectorType='Type2'),model(maxPowerKw=0),model(vendorName='private\ntext')]:self.call([{'kind':'model-create','value':value,'key':uuid.uuid4().hex}],expected='VALIDATION_FAILED')
  for value in [suite(format='local-suite@2'),suite(assertions=[]),suite(steps=[{'id':'Legacy','title':'Legacy','description':'No translate','kind':'StartTransaction'}])]:self.call([{'kind':'suite-create','value':value,'key':uuid.uuid4().hex}],expected='VALIDATION_FAILED')
  self.assertEqual(self.count('models'),0);self.assertEqual(self.count('suites'),0);self.assertEqual(self.count('idempotency'),0)
 def test_10_legacy_rows_stay_separate_and_are_not_reinterpreted(self):
  self.lab.sql(f"INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id) VALUES('{self.workspace}','local','legacy-model@1','Legacy','OCPP 1.6J','{{}}','legacy-model'); INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id) VALUES('{self.workspace}','local','legacy-suite@1','Legacy','{{\"formatRevision\":\"local-suite@2\"}}','engineer','legacy-suite');")
  self.create();self.create('suite');models,suites=self.call([{'kind':'model-list'},{'kind':'suite-list'}]);self.assertEqual((models['matchedCount'],suites['matchedCount']),(1,1))
  self.call([{'kind':'model-get','id':'legacy-model@1'}],expected='NOT_FOUND');self.call([{'kind':'suite-get','id':'legacy-suite@1'}],expected='NOT_FOUND')
  self.assertEqual(self.lab.sql(f"SELECT protocol FROM evlab.models WHERE workspace_id='{self.workspace}' AND revision_id='legacy-model@1';"),'OCPP 1.6J')
 def test_11_exact_internal_target_and_unsupported_target_refused(self):
  rows=self.call([{'kind':'target-list'}])[0]['items'];self.assertEqual(len(rows),1);self.assertEqual(rows[0]['revisionId'],'ocpp201-internal@1');self.assertEqual(self.call([{'kind':'target-load','id':'ocpp201-internal@1'}])[0],rows[0])
  self.lab.sql(f"INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES('{self.workspace}','local','legacy-target@1','Legacy','internal');")
  self.call([{'kind':'target-load','id':'legacy-target@1'}],expected='TARGET_NOT_APPROVED')
 def test_12_transaction_neutral_original_loaders(self):
  for family in ['model','suite']:
   item=self.create(family);result=self.call([{'kind':'neutral-load','family':family,'id':item['revisionId']}])[0];self.assertTrue(result['sameTransaction']);self.assertEqual(result['item'],item)
 def test_13_closed_fixture_validation_and_exact_date_decimal_scope(self):
  first=fixture();first['identities']=[{**first['identities'][0],'alias':'Zed'},{**first['identities'][0],'alias':'Alpha'}];result=self.call([{'kind':'fixture-validate','value':first}])[0];self.assertEqual([row['alias'] for row in result['identities']],['Alpha','Zed'])
  for change in [{'logicalEpoch':'2026-02-30T00:00:00Z'},{'initialEnergyWh':0.5},{'initialEnergyWh':1000000001},{'meterUnit':'MWh'},{'extra':'unselected'}]:self.call([{'kind':'fixture-validate','value':{**fixture(),**change}}],expected='VALIDATION_FAILED')
  expired=fixture();expired['identities'][0].update(decision='Expired',validUntil=None);self.call([{'kind':'fixture-validate','value':expired}],expected='VALIDATION_FAILED')
 def test_14_read_post_gate_denial_does_not_export_computed_data(self):
  item=self.create();body=self.call([{'kind':'model-get','id':item['revisionId']}],expected='RESOURCE_GATE_REVOKED',denyAt=2);self.assertEqual(body['completed'],0);self.assertNotIn('results',body)

if __name__=='__main__':unittest.main(verbosity=2)
