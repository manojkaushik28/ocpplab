"""Actual native201 admission/current-policy tests, no mainworker activation."""
from concurrent.futures import ThreadPoolExecutor
import hashlib,json,os,shutil,subprocess,sys,threading,unittest,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab,DATABASE
from ocpp201_resource_store_test import model,suite
OUT=ROOT/'.local/dev045-admission';NATIVE=OUT/'native-admission'
SOURCES=['apps/api/ocpp201-admission-qualification.ts','apps/api/ocpp201_admission.ts','apps/api/ocpp201_resources.ts','packages/contracts/ocpp201_resources.ts','apps/api/ocpp201_validation.ts']
def quoted(value):return "'"+str(value).replace("'","''")+"'"
def encoded(value):return quoted(json.dumps(value))+'::jsonb'

class Admission201(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  if not NATIVE.is_file():raise RuntimeError('Build dedicated native admission helper first.')
  OUT.mkdir(parents=True,exist_ok=True);cls.lab=WorkspaceLab();cls.addClassCleanup(cls.cleanup_owned);cls.lab.guard()
  for path in (cls.lab.db.ROOT/'apps/api/migrations').glob('*.sql'):
   if int(path.name[:3])>47:path.unlink()
  cls.lab.db.DATA.parent.mkdir(parents=True,exist_ok=True)
  done=subprocess.run([cls.lab.db.tool('initdb'),'-D',str(cls.lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
  if done.returncode:raise RuntimeError('Owned admission init failed.')
  cls.lab.start_db();cls.lab.db.migrate(DATABASE)
  cls.lab.sql("CREATE TABLE evlab.admission201_fixture_gates(workspace_id text NOT NULL,identity text NOT NULL,operation text NOT NULL,allowed boolean NOT NULL DEFAULT true,PRIMARY KEY(workspace_id,identity,operation)); INSERT INTO evlab.users(id,issuer,subject,email,display_name) VALUES('engineer','owned-test','engineer','operator@invalid','Owned operator') ON CONFLICT DO NOTHING;")
  cls.env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=cls.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=DATABASE,LAB_QUALIFICATION_DATA_DIR=str(cls.lab.db.DATA))
  cls.pins={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in SOURCES};cls.binary=hashlib.sha256(NATIVE.read_bytes()).hexdigest();cls.results=[];cls.resultLock=threading.Lock()
 @classmethod
 def cleanup_owned(cls):
  cls.lab.close();cls.lab.guard();data=cls.lab.db.DATA
  if subprocess.run([cls.lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode==0 or data.is_symlink() or not data.resolve().is_relative_to(cls.lab.output.resolve()):raise RuntimeError('Refusing foreign/running admission PGDATA removal.')
  shutil.rmtree(data)
  (OUT/'postgres-fixture-receipt.json').write_text(json.dumps({'fixture':str(cls.lab.output.relative_to(ROOT)),'port':int(cls.lab.db.PORT),'normalPortExcluded':int(cls.lab.db.PORT)!=55439,'stopped':True,'ownedPgdataRemoved':not data.exists(),'appliedMigrations':[p.name for p in sorted((cls.lab.db.ROOT/'apps/api/migrations').glob('*.sql'))],'migrations':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in (cls.lab.db.ROOT/'apps/api/migrations').glob('*.sql') if p.name.startswith(('045_','046_','047_'))}},indent=2)+'\n')
 def context(self):
  w='admit-'+uuid.uuid4().hex[:14]
  self.lab.sql(f"INSERT INTO evlab.workspaces VALUES('{w}','Original admission fixture'); INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{w}','engineering','Engineering'); INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{w}','local','engineering','Local'); INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{w}','engineer','Operator'),('{w}','viewer','Viewer'); SELECT evlab.ensure_internal_201_target('{w}','local'); INSERT INTO evlab.admission201_fixture_gates SELECT '{w}',p,o,true FROM unnest(ARRAY['engineer','viewer'])p CROSS JOIN unnest(ARRAY['models201.create','suites201.create','runs201.create'])o;")
  return w
 def setUp(self):
  self.workspace=self.context();self.selection=self.call([{'kind':'prepare','model':model(),'suite':suite()}])[0];self.key=uuid.uuid4().hex
 def call(self,operations,expected=None,workspace=None,principal='engineer',**options):
  path=OUT/('input-'+uuid.uuid4().hex+'.json');path.write_text(json.dumps({'workspaceId':workspace or self.workspace,'principal':principal,'operations':operations,**options})+'\n')
  done=subprocess.run([str(NATIVE),str(path)],cwd=ROOT,env=self.env,capture_output=True,text=True,timeout=35);self.assertEqual(done.stderr,'');body=json.loads(done.stdout);self.assertEqual(done.returncode,2 if expected else 0,body)
  if expected:self.assertEqual(body['code'],expected,body)
  else:self.assertTrue(body['ok']);self.assertFalse(body['apiActivated']);self.assertFalse(body['protocolExecution']);self.assertTrue(body['dispatchComponentRequiresOwnedExecution'])
  for name,sha in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),sha,name+' changed during qualification')
  with self.resultLock:
   self.results.append({'test':self.id().split('.')[-1],'expectedCode':expected,'code':body.get('code'),'matchedExpected':True,'completed':body['completed'],'gateCalls':body['gateCalls']});(OUT/'native-admission-results.json').write_text(json.dumps({'binarySha256':self.binary,'sourceHashes':self.pins,'cases':self.results,'scope':'isolated native/PG admission and resource-policy component; OwnedExecution remains required for validator/private source and effects'},indent=2)+'\n')
  return body if expected else body['results']
 def admit(self,key=None,expected=None,**options):
  value=options.pop('value',{'stationId':self.selection['stationId'],'suiteRevisionId':self.selection['suiteRevisionId'],'seed':17});return self.call([{'kind':'admit','value':value,'key':key or self.key}],expected=expected,**options)
 def counts(self):return json.loads(self.lab.sql(f"SELECT json_build_array((SELECT count(*) FROM evlab.runs WHERE workspace_id='{self.workspace}'),(SELECT count(*) FROM evlab.ocpp201_run_secrets WHERE workspace_id='{self.workspace}'),(SELECT count(*) FROM evlab.idempotency WHERE workspace_id='{self.workspace}' AND operation='runs201.create'),(SELECT count(*) FROM evlab.audit WHERE workspace_id='{self.workspace}' AND action='run201.created'),(SELECT count(*) FROM evlab.frames WHERE workspace_id='{self.workspace}'));"))
 def claim(self,run):
  fence=uuid.uuid4().hex;self.lab.sql(f"UPDATE evlab.runs SET state='Running',execution_phase='Executing',started_at=clock_timestamp(),lease_until=clock_timestamp()+INTERVAL '3 minutes',fence='{fence}' WHERE workspace_id='{self.workspace}' AND id='{run['id']}';");return {'kind':'dispatch','runId':run['id'],'fence':fence}
 def grant(self):
  key='owned-'+uuid.uuid4().hex
  self.lab.sql(f"INSERT INTO evlab.developer_credentials(id,workspace_id,environment_id,owner_id,name,token_hash,token_hint,scopes,role_ceiling,expires_at,allowed_operations) VALUES('{key}','{self.workspace}','local','engineer','Owned current grant','{uuid.uuid4().hex+uuid.uuid4().hex}','owned-only','[\"write\"]','Operator',clock_timestamp()+INTERVAL '1 hour','[\"runs201.create\"]');")
  return key,'credential:'+key+':1'
 def test_01_atomic_admission_exact_source_and_private_seed_separation(self):
  run=self.admit()[0];self.assertEqual((run['state'],run['protocol'],run['baselineId']),('Queued','OCPP 2.0.1','ocpp201-ed4-errata-2026-11-app15'));self.assertEqual(self.counts(),[1,1,1,1,0])
  row=json.loads(self.lab.sql(f"SELECT json_build_object('snapshot',r.snapshot,'seedShapeValid',s.identity_seed ~ '^[a-f0-9]{{64}}$','snapshotLeaksSeed',position(s.identity_seed in r.snapshot::text)>0,'receiptLeaksSeed',position(s.identity_seed in i.result::text)>0) FROM evlab.runs r JOIN evlab.ocpp201_run_secrets s ON s.run_id=r.id JOIN evlab.idempotency i ON i.workspace_id=r.workspace_id AND i.operation='runs201.create' WHERE r.id='{run['id']}';"))
  self.assertTrue(row['seedShapeValid']);self.assertFalse(row['snapshotLeaksSeed']);self.assertFalse(row['receiptLeaksSeed']);self.assertEqual(len(row['snapshot']['validator']['schemas']),10);self.assertEqual(row['snapshot']['station']['id'],self.selection['stationId'])
  second=self.call([{'kind':'prepare','model':model(),'suite':suite()}])[0]
  self.admit(key=uuid.uuid4().hex,value={'stationId':second['stationId'],'suiteRevisionId':second['suiteRevisionId'],'seed':17})
  self.assertEqual(self.lab.sql(f"SELECT count(DISTINCT identity_seed) FROM evlab.ocpp201_run_secrets WHERE workspace_id='{self.workspace}';"),'2')
 def test_02_exact_replay_conflict_and_concurrent_creation(self):
  first=self.admit()[0];self.assertEqual(self.admit()[0],first);self.admit(value={'stationId':self.selection['stationId'],'suiteRevisionId':self.selection['suiteRevisionId'],'seed':18},expected='IDEMPOTENCY_CONFLICT');self.assertEqual(self.counts(),[1,1,1,1,0])
  with ThreadPoolExecutor(max_workers=3) as pool:rows=list(pool.map(lambda _:self.admit()[0],range(3)))
  self.assertEqual(len({row['id'] for row in rows}),1)
 def test_03_receipt_replay_gate_denied_before_and_after_receipt_load(self):
  first=self.admit()[0];before=self.counts();body=self.admit(expected='ADMISSION_GATE_REVOKED',denyAt=2);self.assertEqual(body['completed'],0);self.assertNotIn('results',body);self.assertEqual(self.counts(),before)
  self.lab.sql(f"UPDATE evlab.admission201_fixture_gates SET allowed=false WHERE workspace_id='{self.workspace}' AND operation='runs201.create';");self.admit(expected='ADMISSION_GATE_REVOKED');self.assertEqual(self.counts(),before)
 def test_04_gate_loss_after_run_and_seed_rolls_back(self):
  self.admit(expected='ADMISSION_GATE_REVOKED',denyAt=3);self.assertEqual(self.counts(),[0,0,0,0,0])
 def test_05_current_membership_wrong_role_and_foreign_sources(self):
  self.admit(principal='viewer',staleRole='Operator',expected='ACCESS_DENIED');foreign=self.context();self.admit(workspace=foreign,expected='NOT_FOUND')
  self.lab.sql(f"UPDATE evlab.members SET active=false WHERE workspace_id='{self.workspace}' AND identity='engineer';");self.admit(expected='NOT_FOUND');self.assertEqual(self.counts(),[0,0,0,0,0])
 def test_06_archived_station_and_mixed_legacy_model_do_not_fallback(self):
  self.lab.sql(f"UPDATE evlab.stations SET archived_at=clock_timestamp() WHERE id='{self.selection['stationId']}';");self.admit(expected='NOT_FOUND')
  self.lab.sql(f"INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id) VALUES('{self.workspace}','local','legacy@1','Legacy','OCPP 1.6J','{{}}','legacy'); UPDATE evlab.stations SET archived_at=NULL,model_revision_id='legacy@1' WHERE id='{self.selection['stationId']}';")
  self.admit(expected='NOT_FOUND');self.assertEqual(self.counts(),[0,0,0,0,0])
 def test_07_legacy_suite_and_unsupported_target_refused(self):
  self.lab.sql(f"INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id) VALUES('{self.workspace}','local','legacy-suite@1','Legacy','{{}}','engineer','legacy-suite');")
  self.admit(value={'stationId':self.selection['stationId'],'suiteRevisionId':'legacy-suite@1','seed':17},expected='NOT_FOUND')
  self.lab.sql(f"INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES('{self.workspace}','local','legacy-target@1','Legacy','internal'); UPDATE evlab.stations SET target_revision_id='legacy-target@1' WHERE id='{self.selection['stationId']}';")
  self.admit(expected='TARGET_NOT_APPROVED');self.assertEqual(self.counts(),[0,0,0,0,0])
 def test_08_insert_failures_leave_no_orphan_run_seed_or_receipt(self):
  for table in ['runs','ocpp201_run_secrets']:
   self.lab.sql(f"CREATE OR REPLACE FUNCTION evlab.admission_owned_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.workspace_id='{self.workspace}' THEN RAISE EXCEPTION 'Owned admission failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER admission_owned_failure BEFORE INSERT ON evlab.{table} FOR EACH ROW EXECUTE FUNCTION evlab.admission_owned_failure();")
   try:self.admit(expected='ADMISSION_FIXTURE_FAILED')
   finally:self.lab.sql(f'DROP TRIGGER admission_owned_failure ON evlab.{table}; DROP FUNCTION evlab.admission_owned_failure();')
   self.assertEqual(self.counts(),[0,0,0,0,0])
 def test_09_active_dispatch_composition_and_real_reservation(self):
  run=self.admit()[0];operation=self.claim(run);result=self.call([operation])[0];self.assertTrue(result['currentResourcePolicyPassed']);self.assertTrue(result['requiresOwnedExecutionValidatorAndPrivateSource']);self.assertEqual(self.counts()[-1],0)
  self.lab.sql(f"DELETE FROM evlab.run_reservations WHERE run_id='{run['id']}';");self.call([operation],expected='DISPATCH_REVOKED')
 def test_10_dispatch_stale_fence_expiry_and_physical_run_bound(self):
  run=self.admit()[0];operation=self.claim(run);self.call([{**operation,'fence':'wrong-fence'}],expected='LEASE_LOST')
  self.lab.sql(f"UPDATE evlab.runs SET started_at=clock_timestamp()-INTERVAL '6 minutes' WHERE id='{run['id']}';");self.call([operation],expected='RUN_TIMEOUT')
  self.lab.sql(f"UPDATE evlab.runs SET started_at=clock_timestamp(),lease_until=clock_timestamp()-INTERVAL '1 second' WHERE id='{run['id']}';");self.call([operation],expected='LEASE_LOST')
 def test_11_dispatch_membership_revision_cancel_and_role(self):
  run=self.admit()[0];operation=self.claim(run);self.lab.sql(f"UPDATE evlab.members SET role='Viewer' WHERE workspace_id='{self.workspace}' AND identity='engineer';");self.call([operation],expected='DISPATCH_REVOKED')
  self.lab.sql(f"UPDATE evlab.members SET role='Operator' WHERE workspace_id='{self.workspace}' AND identity='engineer';");self.call([operation],expected='DISPATCH_REVOKED')
  self.lab.sql(f"UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{{membershipRevision}}',to_jsonb((SELECT revision FROM evlab.members WHERE workspace_id='{self.workspace}' AND identity='engineer'))),cancel_requested=true WHERE id='{run['id']}';");self.call([operation],expected='RUN_CANCELLED')
 def test_12_dispatch_sealed_policy_and_station_binding(self):
  run=self.admit()[0];operation=self.claim(run);self.lab.sql(f"UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{{engineRevision}}','\"local-native-runner@11\"') WHERE id='{run['id']}';");self.call([operation],expected='OCPP201_DISPATCH_POLICY_MISSING')
  self.lab.sql(f"UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{{engineRevision}}','\"local-native-runner201@1\"') WHERE id='{run['id']}'; UPDATE evlab.stations SET identity='CHANGED-OWNED' WHERE id='{self.selection['stationId']}';");self.call([operation],expected='OCPP201_STATION_BINDING_CHANGED')
 def test_13_current_credential_exact_operation_and_revocation(self):
  grant,authority=self.grant();run=self.admit(authority=authority)[0];operation=self.claim(run);self.call([operation]);self.lab.sql(f"UPDATE evlab.developer_credentials SET allowed_operations='[]' WHERE id='{grant}';");self.call([operation],expected='ADMISSION_GRANT_REVOKED')
  self.lab.sql(f"UPDATE evlab.developer_credentials SET allowed_operations='[\"runs201.create\"]',revoked_at=clock_timestamp() WHERE id='{grant}';");self.call([operation],expected='ACCESS_DENIED')
 def test_14_dispatch_changed_resource_seal_blocks_without_effects(self):
  run=self.admit()[0];operation=self.claim(run);self.lab.sql(f"UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{{model,fingerprint}}',to_jsonb(repeat('0',64))) WHERE id='{run['id']}';");self.call([operation],expected='OCPP201_DISPATCH_SOURCE_CHANGED');self.assertEqual(self.counts()[-1],0)
 def test_15_unselected_legacy_override_fields_refused_and_source_seal_actual(self):
  self.admit(value={'stationId':self.selection['stationId'],'suiteRevisionId':self.selection['suiteRevisionId'],'seed':17,'reference':{'protocol':'ocpp1.6'}},expected='VALIDATION_FAILED')
  seal=self.call([{'kind':'validator-seal'}])[0];manifest=json.loads((ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').read_text());self.assertEqual(seal['buildId'],manifest['buildId']);self.assertEqual(len(seal['schemas']),10);self.assertEqual(self.counts(),[0,0,0,0,0])

if __name__=='__main__':unittest.main(verbosity=2)
