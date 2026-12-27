"""Actual SQL original-inventory reader; synthetic admitted rows, no actor/IAM/native/network traffic."""
from pathlib import Path
import importlib.util,json,os,shutil,subprocess,time,unittest,uuid,hashlib
ROOT=Path(__file__).resolve().parents[1];BASE=ROOT/'.local/qualification'/('device201-drain-frontier-'+uuid.uuid4().hex[:12])
spec=importlib.util.spec_from_file_location('canonical_volume_fixture_only',ROOT/'tests/device201_evidence_volume_sql_test.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
OwnedPG=module.OwnedPG;Fixture=module.Fixture;text=module.text;js=module.js;sha=module.sha;encoded=module.encoded
@unittest.skipUnless(os.environ.get('EVLAB_DRAIN_FRONTIER_PG')=='root-slot-approved','Requires explicitly released owned SQL slot')
@unittest.skipUnless(all((ROOT/p).is_file() for p in module.SCHEMA_PATHS) and module.SQLFILE.is_file() and (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file(),'Inactive source/authority/effect/provenance/connection/Step/volume prerequisites or artifact metadata unavailable; no substitute')
class ReaderSqlTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  BASE.mkdir(parents=True,exist_ok=False);subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'tests/fixtures/device201_drain_frontier/sql_probe.ts'),'--bundle','--platform=node','--format=cjs','--external:pg','--outfile='+str(BASE/'reader-probe.cjs')],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30);cls.lab=None;cls.cases=[];cls.before={p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in module.PROTECTED_NAMES if (ROOT/p).is_file()};cls.started=time.monotonic();cls.schemaPins=module.INV['schemas'].copy();cls.volumePin=module.filehash(module.SQLFILE);cls.probePin=module.filehash(BASE/'reader-probe.cjs');cls.sourcePins={n:module.filehash(ROOT/n) for n in ['apps/api/device201/effects/drain-members.ts','apps/api/device201/effects/drain-frontier.ts','apps/api/device201/effects/drain-policy.ts','apps/api/device201/effects/cleanup.ts','apps/api/device201/effects/cleanup-transactions.ts','tests/fixtures/device201_drain_frontier/sql_probe.ts']};(BASE/'reader-schema-start-pins.json').write_text(json.dumps(cls.schemaPins,indent=2)+'\n')
  if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('DISK_FLOOR')
  try:cls.lab=OwnedPG();cls.lab.initialize();cls.f=Fixture(cls.lab)
  except BaseException:cls.cleanup();raise
 @classmethod
 def cleanup(cls):
  if cls.lab:
   cls.lab.close();data=cls.lab.db.DATA.resolve();stopped=subprocess.run([cls.lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode!=0
   if not stopped:raise RuntimeError('OWNED_READER_PG_STILL_RUNNING')
   if data.exists() and data.is_relative_to(cls.lab.output.resolve()):shutil.rmtree(data)
   (BASE/'sql-cleanup.json').write_text(json.dumps({'port':int(cls.lab.db.PORT),'stopped':stopped,'dataRemoved':not data.exists(),'noApiIdpNative':True,'output':str(cls.lab.output)},indent=2)+'\n')
 @classmethod
 def tearDownClass(cls):
  cls.cleanup();after={p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in cls.before};assert cls.before==after
  (BASE/'reader-sql-report.json').write_text(json.dumps({'classification':'ActualPostgreSqlOriginalInventoryReader','cases':cls.cases,'caseCount':len(cls.cases),'elapsed':round(time.monotonic()-cls.started,3),'observedProtectedFiles':len(cls.before),'observedProtectionUnchanged':True,'actorIamNative':'Not run','loadedSchemaPins':cls.schemaPins,'loadedVolumeSchemaSha256':cls.volumePin,'probeBundleSha256':cls.probePin,'sourcePins':cls.sourcePins,'sourcePinsUnchanged':all(module.filehash(ROOT/n)==h for n,h in cls.sourcePins.items()),'schemaSourceUnchanged':all(module.filehash(ROOT/p)==h for p,h in cls.schemaPins.items()),'scope':'Actual query/locking/cardinality/fingerprint SQL path on original synthetic admitted allocations; no actual actor-produced RPCs'},indent=2)+'\n')
 def setUp(self):self.started=time.monotonic()
 def tearDown(self):self.cases.append({'id':self._testMethodName,'seconds':round(time.monotonic()-self.started,4)})
 def seed(self,count=300,ordinals=None,last_epoch=1,wrong=False):
  x=self.f.seed(start=True);self.alloc(x,ordinals or list(range(1,count+1)),last_epoch,wrong);return x
 def scope(self,x):return self.f.scope(x)
 def key(self,x):return ','.join(text(x['context'][k]) for k in ['workspaceId','environmentId','runId'])
 def alloc(self,x,ordinals,last_epoch=1,wrong=False):
  sql='BEGIN;'
  for i in ordinals:
   raw='reader-original-'+str(i);alias='rpc-'+str(i);ep=last_epoch if i==ordinals[-1] else 1;body={'action':'Heartbeat','epoch':ep,'sender':'Station','requestFingerprint':sha({'different':True}) if wrong and i==ordinals[-1] else sha({}),'controlAlias':None};subject={'kind':'WireIdentity','id':alias,'fingerprint':sha(body),'epoch':ep};binding=self.f.binding(x,subject,[],automatic='Heartbeat')
   sql+=f"INSERT INTO evlab.device201_wire_metadata VALUES({self.key(x)},{text(sha(raw))},{text(alias)},'Heartbeat',{ep},'Station',{text(sha({}))},NULL,clock_timestamp());INSERT INTO evlab.device201_wire_private(workspace_id,environment_id,run_id,wire_hash,raw_rpc_id) VALUES({self.key(x)},{text(sha(raw))},{text(raw)});INSERT INTO evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id,epoch,fingerprint,semantics,byte_length) VALUES({self.key(x)},'WireIdentity',{text(alias)},{ep},{text(sha(body))},'PrivateBinding',{len(encoded(body).encode())});INSERT INTO evlab.device201_entry_payloads VALUES({self.key(x)},'WireIdentity',{text(alias)},{js(body)});"+binding['binding']
  self.lab.sql(sql+'COMMIT;')
 def launch(self,x,**extra):
  payload={'port':int(self.lab.db.PORT),'expectedPgdata':str(self.lab.db.DATA.resolve()),'context':x['context'],'fence':x['fence'],'sourceFingerprint':x['fingerprint'],**extra};path=BASE/('reader-input-'+uuid.uuid4().hex+'.json');path.write_text(json.dumps(payload));path.chmod(0o600)
  return subprocess.Popen(['node',str(BASE/'reader-probe.cjs'),str(path)],cwd=ROOT,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
 def result(self,p,positive=True):
  out,err=p.communicate(timeout=15);value=json.loads(out.strip().splitlines()[-1]);self.assertEqual(p.returncode,0 if positive else 2);self.assertEqual(value['ok'],positive);return value
 def test01_actual300_allocation_inventory_and_first_last_capture_membership(self):
  x=self.seed();a=self.result(self.launch(x,observe=1));b=self.result(self.launch(x,observe=300));self.assertEqual((a['frontier'],a['wireCount'],b['capturedAlias']),(300,300,'rpc-300'));self.assertLess(a['capBytes'],2048)
 def test02_fixed_count_digest_excludes_later_real_allocation(self):
  x=self.seed();a=self.result(self.launch(x));fixed={k:a[k] for k in ['frontier','wireCount','frontierFingerprint']};self.alloc(x,[301]);b=self.result(self.launch(x,fixed=fixed,observe=300));self.assertEqual(b['wireCount'],300);self.assertEqual(self.result(self.launch(x,fixed=fixed,observe=301),False)['code'],'DRAIN_UNALLOCATED_TRAFFIC')
 def test03_highest_id_alone_cannot_replace_full_original_sequence(self):
  x=self.seed(ordinals=[1,300]);self.assertEqual(self.result(self.launch(x),False)['code'],'DRAIN_FRONTIER_SOURCE_MISMATCH')
 def test04_missing_private_body_preserves_metadata_but_denies_reader(self):
  x=self.seed();self.lab.sql(f"DELETE FROM evlab.device201_wire_private WHERE {self.scope(x)} AND wire_hash={text(sha('reader-original-155'))};");self.assertEqual(self.result(self.launch(x),False)['code'],'ORIGINAL_DRAIN_PRIVATE_RPC_MISSING')
 def test05_missing_source_payload_denies_without_reconstruction(self):
  x=self.seed();self.lab.sql(f"DELETE FROM evlab.device201_entry_payloads WHERE {self.scope(x)} AND kind='WireIdentity' AND id='rpc-155';");self.assertEqual(self.result(self.launch(x),False)['code'],'ORIGINAL_DRAIN_PRIVATE_RPC_MISSING')
 def test06_original_metadata_source_tuple_mismatch_denied(self):
  x=self.seed(wrong=True);self.assertEqual(self.result(self.launch(x),False)['code'],'DRAIN_FRONTIER_SOURCE_MISMATCH')
 def test07_current_epoch_membership_preserves_global_original_count(self):
  x=self.seed(last_epoch=2);a=self.result(self.launch(x,epoch=2,observe=300));self.assertEqual((a['frontier'],a['wireCount'],a['first']),(300,1,'rpc-300'));self.assertEqual(self.result(self.launch(x,epoch=2,observe=1),False)['code'],'DRAIN_UNALLOCATED_TRAFFIC')
 def test08_private_source_share_locks_block_purge_until_reader_commit(self):
  x=self.seed();release=BASE/('release-'+uuid.uuid4().hex);probe=self.launch(x,releaseFile=str(release));self.assertIn('OriginalRowsLocked',probe.stdout.readline());deletion=self.lab.launch(f"DELETE FROM evlab.device201_wire_private WHERE {self.scope(x)} AND wire_hash={text(sha('reader-original-155'))};");locked=False
  try:
   for _ in range(30):
    if int(self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock';"))>0:locked=True;break
    time.sleep(.02)
   self.assertTrue(locked);release.touch();self.result(probe);out,err=deletion.communicate(timeout=10);self.assertEqual(deletion.returncode,0)
  finally:
   release.touch()
   if probe.poll() is None:probe.kill();probe.wait()
   if deletion.poll() is None:deletion.kill();deletion.wait()
 def test09_wrong_original_source_fingerprint_cannot_read_existing_inventory(self):
  x=self.seed();self.assertEqual(self.result(self.launch(x,sourceFingerprint='0'*64),False)['code'],'DRAIN_ORIGINAL_SOURCE_MISMATCH')
 def test10_wrong_original_execution_fence_cannot_read_existing_inventory(self):
  x=self.seed();self.assertEqual(self.result(self.launch(x,fence='wrong-original-fence'),False)['code'],'DRAIN_ORIGINAL_SOURCE_MISMATCH')
 def test11_orphan_source_inventory_is_not_hidden_by_complete_allocation_join(self):
  x=self.seed();body={'action':'Heartbeat','epoch':1,'sender':'Station','requestFingerprint':sha({}),'controlAlias':None};insert=f"INSERT INTO evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id,epoch,fingerprint,semantics,byte_length) VALUES({self.key(x)},'WireIdentity','rpc-301',1,{text(sha(body))},'PrivateBinding',{len(encoded(body).encode())});INSERT INTO evlab.device201_entry_payloads VALUES({self.key(x)},'WireIdentity','rpc-301',{js(body)});"
  ordinary=self.lab.psql('BEGIN;'+insert+'COMMIT;');self.assertNotEqual(ordinary.returncode,0)
  # Explicit owner-only negative corruption fixture, never a valid producer birth.
  self.lab.sql('ALTER TABLE evlab.device201_entry_metadata DISABLE TRIGGER device201_producer_entry_complete;')
  try:self.lab.sql('BEGIN;'+insert+'COMMIT;')
  finally:self.lab.sql('ALTER TABLE evlab.device201_entry_metadata ENABLE TRIGGER device201_producer_entry_complete;')
  self.assertEqual(self.result(self.launch(x),False)['code'],'DRAIN_FRONTIER_SOURCE_MISMATCH')
 def test12_later_orphan_source_cannot_hide_outside_existing_fixed_frontier(self):
  x=self.seed();prior=self.result(self.launch(x));fixed={k:prior[k] for k in ['frontier','wireCount','frontierFingerprint']};body={'action':'Heartbeat','epoch':1,'sender':'Station','requestFingerprint':sha({}),'controlAlias':None};insert=f"INSERT INTO evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id,epoch,fingerprint,semantics,byte_length) VALUES({self.key(x)},'WireIdentity','rpc-301',1,{text(sha(body))},'PrivateBinding',{len(encoded(body).encode())});INSERT INTO evlab.device201_entry_payloads VALUES({self.key(x)},'WireIdentity','rpc-301',{js(body)});"
  self.lab.sql('ALTER TABLE evlab.device201_entry_metadata DISABLE TRIGGER device201_producer_entry_complete;')
  try:self.lab.sql('BEGIN;'+insert+'COMMIT;')
  finally:self.lab.sql('ALTER TABLE evlab.device201_entry_metadata ENABLE TRIGGER device201_producer_entry_complete;')
  self.assertEqual(self.result(self.launch(x,fixed=fixed,observe=300),False)['code'],'DRAIN_FRONTIER_SOURCE_MISMATCH')
if __name__=='__main__':unittest.main(verbosity=2)
