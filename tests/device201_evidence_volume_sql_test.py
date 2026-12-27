"""Actual isolated PostgreSQL accounting triggers; synthetic original rows, no runtime/IAM/native proof."""
from pathlib import Path
import hashlib,importlib.util,json,os,re,shutil,socket,subprocess,sys,time,types,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests/fixtures/device201_volume')]
import workspace_lab
from fixture import VolumeFixture as Fixture,text,js,sha,encoded
SCHEMA_PATHS=['apps/api/device201/'+n for n in ['source/schema.proposal.sql','authority/schema.proposal.sql','effects/schema.proposal.sql','provenance.schema.proposal.sql','connection/schema.proposal.sql','steps/schema.proposal.sql']]
SQLFILE=ROOT/'apps/api/device201/volume/schema.proposal.sql'
filehash=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
TABLES=[]
for name in SCHEMA_PATHS:
 if (ROOT/name).is_file():
  for m in re.finditer(r'CREATE TABLE evlab\.(\w+)\s*\((.*?)\);',(ROOT/name).read_text(),re.S):
   if re.search(r'\brun_id\s+text\b',m.group(2)):TABLES.append(m.group(1))
PROTECTED_NAMES=['dist/site-manifest.json','.local/native/control-api','.local/native/lab','.local/identity/app.json','.local/identity/providers.json','.local/identity/secrets.json','.local/identity/smtp.json','.local/assistant/config.json','.local/assistant/native-qualification.json','.local/identity/compose.env']
PROTECTION={p:filehash(ROOT/p) for p in PROTECTED_NAMES if (ROOT/p).is_file()}
INV={'schemas':{p:filehash(ROOT/p) for p in SCHEMA_PATHS if (ROOT/p).is_file()},'normalBaseline':{'existingFiles':PROTECTION}}
OUTPUT=ROOT/'.local/qualification'/('device201-volume-evidence-'+uuid.uuid4().hex[:12])
EXCLUDED={55439,8787,8792,18881,8025,*range(61000,61700)}
class OwnedPG(workspace_lab.WorkspaceLab):
 def __init__(self):
  super().__init__();target=self.output.with_name('dev046-volume-'+uuid.uuid4().hex[:12]);self.output.rename(target);self.output=target;self.db.ROOT=target/'workspace';self.db.DATA=self.db.ROOT/'.local/postgres'
  while int(self.db.PORT) in EXCLUDED:self.db.PORT=str(workspace_lab.free_port())
  for p in (self.db.ROOT/'apps/api/migrations').glob('*.sql'):
   if int(p.name[:3])>49:p.unlink()
 def guard(self):
  if self.output.is_symlink() or not self.output.resolve().is_relative_to(ROOT/'.local/qualification') or not self.output.name.startswith('dev046-volume-') or int(self.db.PORT) in EXCLUDED or self.output.stat().st_uid!=os.getuid():raise RuntimeError('FOREIGN_VOLUME_CLUSTER_REFUSED')
 def initialize(self):
  self.guard();self.db.DATA.parent.mkdir(parents=True,exist_ok=True)
  r=subprocess.run([self.db.tool('initdb'),'-D',str(self.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60);(self.output/'initdb.log').write_text(r.stdout+r.stderr)
  if r.returncode:raise RuntimeError('OWNED_INITDB_FAILED')
  self.start_db();self.db.migrate(workspace_lab.DATABASE)
  for p in INV['schemas']:
   if filehash(ROOT/p)!=INV['schemas'][p]:raise RuntimeError('VOLUME_SCHEMA_INPUT_CHANGED')
   self.sql((ROOT/p).read_text())
  self.sql(SQLFILE.read_text())
 def launch(self,sql):
  self.guard();guard="DO $$BEGIN IF current_setting('data_directory')<>"+text(str(self.db.DATA.resolve()))+" THEN RAISE EXCEPTION 'FOREIGN_CLUSTER';END IF;END$$;\n"
  cmd=[self.db.tool('psql'),'-q','-X','-w','-h','127.0.0.1','-p',self.db.PORT,'-U','lab','-d',workspace_lab.DATABASE,'-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate','-A','-t']
  p=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);p.stdin.write(guard+sql);p.stdin.close();p.stdin=None;return p
 def psql(self,sql,timeout=20):
  p=self.launch(sql);out,err=p.communicate(timeout=timeout);return types.SimpleNamespace(returncode=p.returncode,stdout=out,stderr=err)
 def sql(self,sql):
  r=self.psql(sql)
  if r.returncode:
   name='sql-error-'+uuid.uuid4().hex+'.log';p=self.output/name;p.write_text(r.stderr);p.chmod(0o600);raise RuntimeError('OWNED_SQL_FAILED:'+name)
  return r.stdout.strip()
@unittest.skipUnless(os.environ.get('EVLAB_VOLUME_PG')=='root-slot-approved','Owned PostgreSQL release required')
@unittest.skipUnless(all((ROOT/p).is_file() for p in SCHEMA_PATHS) and SQLFILE.is_file() and (ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json').is_file(),'Selected inactive proposals/artifact metadata unavailable; no fetch or substitute')
class VolumeSqlTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  OUTPUT.mkdir(parents=True,exist_ok=False);cls.lab=None;cls.cases=[];cls.protection={k:{p:filehash(ROOT/p) for p in v} for k,v in INV['normalBaseline'].items()};cls.start=time.monotonic();cls.sqlPin=filehash(SQLFILE)
  if cls.protection!=INV['normalBaseline']:raise RuntimeError('PROTECTED_BASELINE_CHANGED')
  if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('VOLUME_PG_DISK_FLOOR')
  try:cls.lab=OwnedPG();cls.lab.initialize();cls.f=Fixture(cls.lab);cls.pgVersion=cls.lab.sql('SHOW server_version;')
  except BaseException:cls.cleanup();raise
 @classmethod
 def cleanup(cls):
  if not cls.lab:return
  cls.lab.close();cls.lab.guard();data=cls.lab.db.DATA.resolve();stopped=subprocess.run([cls.lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode!=0
  if not stopped:raise RuntimeError('OWNED_VOLUME_PG_STILL_RUNNING')
  if data.exists() and data.is_relative_to(cls.lab.output.resolve()) and data.name=='postgres':shutil.rmtree(data)
  (OUTPUT/'cleanup.json').write_text(json.dumps({'port':int(cls.lab.db.PORT),'dataRemoved':not data.exists(),'stopped':stopped,'normalServicesExcluded':True,'noApiIdpNative':True,'output':str(cls.lab.output)},indent=2)+'\n')
 @classmethod
 def tearDownClass(cls):
  cls.cleanup();after={k:{p:filehash(ROOT/p) for p in v} for k,v in cls.protection.items()};assert after==cls.protection;assert filehash(SQLFILE)==cls.sqlPin
  (OUTPUT/'sql-report.json').write_text(json.dumps({'format':'device201-volume-postgresql@1','scope':'Actual PostgreSQL trigger/transaction/DB privilege accounting with synthetic original SQL inputs; no actual runtime/current IAM/native','sqlSha256':cls.sqlPin,'cases':cls.cases,'caseCount':len(cls.cases),'seconds':round(time.monotonic()-cls.start,3),'observedProtectionUnchanged':True,'observedProtectedFiles':len(PROTECTION),'appliedBaseMigrations':49,'postgresqlVersion':cls.pgVersion,'installedRunScopedVolumeTriggers':34,'schemas':INV['schemas'],'cleanup':'cleanup.json','notRun':['Actual retained Source/Effect/Connection/Step services or actor','Live owner/account/developer current IAM','Perry/native/API/catalog/worker activation','Compact drain@2']},indent=2)+'\n')
 def setUp(self):self.caseStart=time.monotonic()
 def tearDown(self):self.cases.append({'id':self._testMethodName,'seconds':round(time.monotonic()-self.caseStart,4)})
 def seed(self,start=False):return self.f.seed(start=start)
 def where(self,x):return self.f.scope(x)
 def key(self,x):return ','.join(text(x['context'][k]) for k in ['workspaceId','environmentId','runId'])
 def spent(self,x):return int(self.lab.sql(f'SELECT spent_bytes FROM evlab.device201_evidence_volume WHERE {self.where(x)};'))
 def charged(self,x):return int(self.lab.sql(f'SELECT charged_rows FROM evlab.device201_evidence_volume WHERE {self.where(x)};'))
 def entry(self,x,id,padding=0,conflict=''):
  body={'padding':'x'*padding};return f"INSERT INTO evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id,epoch,fingerprint,semantics,byte_length) VALUES({self.key(x)},'VolumeFixture',{text(id)},1,{text(sha(body))},'Observation',1){conflict};INSERT INTO evlab.device201_entry_payloads(workspace_id,environment_id,run_id,kind,id,payload) VALUES({self.key(x)},'VolumeFixture',{text(id)},{js(body)}){conflict};"
 def fail(self,sql,state='23514'):
  r=self.lab.psql(sql);self.assertNotEqual(r.returncode,0);self.assertIn('ERROR:  '+state,r.stderr);return r
 def rowcost(self,table,where):
  lower="greatest(octet_length(convert_to(to_jsonb(t)::text,'UTF8'))::bigint,t.byte_length)" if table=='device201_entry_metadata' else "octet_length(convert_to(to_jsonb(t)::text,'UTF8'))::bigint"
  return f"SELECT coalesce(sum({lower}+length('evlab.{table}')+128),0) AS n FROM evlab.{table} t WHERE {where}"
 def fill(self,x,reserve):
  # Original structural rows stay <64KiB; no ledger mutation or limit reduction.
  sql=f"""DO $$DECLARE n integer:=0;remaining bigint;BEGIN LOOP
   SELECT 16777216-spent_bytes INTO remaining FROM evlab.device201_evidence_volume WHERE {self.where(x)};
   EXIT WHEN remaining<60000+1500+{reserve};n:=n+1;
   INSERT INTO evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id,epoch,fingerprint,semantics,byte_length)
    VALUES({self.key(x)},'VolumeFixture','fill-'||n,1,encode(sha256(convert_to('{{\"padding\":\"'||repeat('x',60000)||'\"}}','UTF8')),'hex'),'Observation',1);
   INSERT INTO evlab.device201_entry_payloads(workspace_id,environment_id,run_id,kind,id,payload)
    VALUES({self.key(x)},'VolumeFixture','fill-'||n,jsonb_build_object('padding',repeat('x',60000)));
  END LOOP;END$$;"""
  self.lab.sql(sql)
 def test01_all_static_triggers_and_postgresql_version(self):
  self.assertEqual(self.lab.sql("SELECT count(*) FROM pg_trigger WHERE tgname='device201_volume_account' AND NOT tgisinternal;"),'34')
  self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.schema_migrations;"),'49');self.assertTrue(self.lab.sql('SHOW server_version;').startswith('18.'))
 def test02_exact_birth_includes_metadata_private_authority_seed_extension_and_ledger(self):
  x=self.seed();parts=[self.rowcost(t,self.where(x)) for t in TABLES];query='SELECT sum(n) FROM('+ ' UNION ALL '.join(parts)+') q';rows=int(self.lab.sql(query));ext=int(self.lab.sql(self.rowcost('device201_extension_payloads',"workspace_id="+text(x['context']['workspaceId']))));ledger=int(self.lab.sql(f"SELECT octet_length(convert_to((to_jsonb(v)||jsonb_build_object('spent_bytes',0,'charged_rows',0))::text,'UTF8'))+length('evlab.device201_evidence_volume')+128 FROM evlab.device201_evidence_volume v WHERE {self.where(x)};"));self.assertEqual(self.spent(x),rows+ext+ledger);self.assertEqual(self.charged(x),6)
 def test03_actual_source_unicode_payload_utf8_exact_debit(self):
  x=self.seed();body={'label':'ईवी🔋 café'};id='unicode';before=self.spent(x);self.lab.sql(self.entry(x,id).split('INSERT INTO evlab.device201_entry_payloads')[0]);middle=self.spent(x);self.lab.sql(f"INSERT INTO evlab.device201_entry_payloads VALUES({self.key(x)},'VolumeFixture',{text(id)},{js(body)});");cost=int(self.lab.sql(self.rowcost('device201_entry_payloads',self.where(x)+" AND id='unicode'")));self.assertEqual(self.spent(x)-middle,cost);self.assertGreater(middle,before)
 def test04_actual_generated_step_claim_and_original_command_rows_debit(self):
  x=self.seed(start=True);before=self.spent(x);o=self.f.origin(x,name='Meter');step=self.spent(x);self.assertGreater(step,before);self.assertEqual(self.lab.sql(f"SELECT authority_kind||':'||resource_id FROM evlab.device201_step_metadata WHERE {self.where(x)};"),'ManualStep:'+o['resourceId']);self.f.origin(x,'Command','Reset');self.assertGreater(self.spent(x),step)
 def test05_original_provenance_binding_and_origins_debit_same_transaction(self):
  x=self.seed(start=True);o=self.f.origin(x);s=self.f.entry(x);b=self.f.binding(x,s,[o]);before=self.spent(x);self.lab.sql('BEGIN;'+s['sql']+b['binding']+''.join(b['origins'])+'COMMIT;');expected=sum(int(self.lab.sql(self.rowcost(t,self.where(x)))) for t in ['device201_producer_bindings','device201_producer_origins','device201_entry_metadata','device201_entry_payloads']);self.assertEqual(self.spent(x)-before,expected)
 def test06_runtime_cursor_update_debits_new_row_without_refund(self):
  x=self.seed(start=True);before=self.spent(x);self.lab.sql(f"UPDATE evlab.device201_runtime_state SET phase='Ready',revision=revision+1 WHERE {self.where(x)};");cost=int(self.lab.sql(self.rowcost('device201_runtime_state',self.where(x))));self.assertEqual(self.spent(x)-before,cost)
 def test07_conflict_ignored_rows_do_not_charge(self):
  x=self.seed();self.lab.sql(self.entry(x,'same',10));before=self.spent(x);rows=self.charged(x);self.lab.sql(self.entry(x,'same',10,' ON CONFLICT DO NOTHING'));self.assertEqual(self.spent(x),before);self.assertEqual(self.charged(x),rows)
 def test08_transaction_and_statement_rollbacks_restore_debit_and_rows(self):
  x=self.seed();before=self.spent(x);self.lab.sql('BEGIN;'+self.entry(x,'rolled',300)+'ROLLBACK;');self.assertEqual(self.spent(x),before)
  self.fail('BEGIN;'+self.entry(x,'fail',300)+self.entry(x,'fail',300)+'COMMIT;','23505');self.assertEqual(self.spent(x),before);self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.device201_entry_metadata WHERE {self.where(x)};"),'0')
 def test09_payload_purge_and_reinsert_never_refund_or_renew(self):
  x=self.seed();self.lab.sql(self.entry(x,'purged',300));before=self.spent(x);self.lab.sql(f"DELETE FROM evlab.device201_entry_payloads WHERE {self.where(x)};");self.assertEqual(self.spent(x),before);self.lab.sql(f"INSERT INTO evlab.device201_entry_payloads VALUES({self.key(x)},'VolumeFixture','purged',{js({'padding':'x'*300})});");self.assertGreater(self.spent(x),before)
 def test10_direct_reset_decrease_delete_truncate_and_limit_change_denied(self):
  x=self.seed();before=self.spent(x)
  for sql in [f"UPDATE evlab.device201_evidence_volume SET spent_bytes=0 WHERE {self.where(x)}",f"UPDATE evlab.device201_evidence_volume SET budget_limit=33554432 WHERE {self.where(x)}",f"DELETE FROM evlab.device201_evidence_volume WHERE {self.where(x)}",'TRUNCATE evlab.device201_evidence_volume']:
   self.fail(sql+';');self.assertEqual(self.spent(x),before)
 def test11_missing_ledger_corruption_fails_closed_not_lazy_init(self):
  x=self.seed();before=self.spent(x);r=self.fail('BEGIN;ALTER TABLE evlab.device201_evidence_volume DISABLE TRIGGER device201_volume_guard;'+f"DELETE FROM evlab.device201_evidence_volume WHERE {self.where(x)};"+'ALTER TABLE evlab.device201_evidence_volume ENABLE TRIGGER device201_volume_guard;'+self.entry(x,'missing',1)+'COMMIT;');self.assertEqual(self.spent(x),before);self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.device201_entry_metadata WHERE {self.where(x)};"),'0')
 def test12_distinct_run_budget_isolation(self):
  x=self.seed();y=self.seed();before=self.spent(y);self.lab.sql(self.entry(x,'separate',500));self.assertEqual(self.spent(y),before)
 def test13_exact_budget_equality_and_next_metadata_insert_rolls_back(self):
  x=self.seed();self.fill(x,4000);self.lab.sql(self.entry(x,'top-meta',0).split('INSERT INTO evlab.device201_entry_payloads')[0]);remaining=16777216-self.spent(x)
  base=int(self.lab.sql(f"SELECT octet_length(convert_to(jsonb_build_object('workspace_id',{text(x['context']['workspaceId'])},'environment_id','local','run_id',{text(x['context']['runId'])},'kind','VolumeFixture','id','top-meta','payload',jsonb_build_object('padding',''))::text,'UTF8'))+length('evlab.device201_entry_payloads')+128;"));padding=remaining-base
  self.assertGreaterEqual(padding,0);self.assertLessEqual(padding,65500);self.lab.sql(f"INSERT INTO evlab.device201_entry_payloads VALUES({self.key(x)},'VolumeFixture','top-meta',jsonb_build_object('padding',repeat('x',{padding})));");self.assertEqual(self.spent(x),16777216);self.fail(self.entry(x,'excess',0));self.assertEqual(self.spent(x),16777216);self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.device201_entry_metadata WHERE {self.where(x)} AND id='excess';"),'0')
 def concurrent(self,rollback):
  x=self.seed();self.fill(x,80000);before=self.spent(x);a=self.lab.launch('BEGIN;'+self.entry(x,'writer-a',60000)+"SELECT 'WRITER_A_DEBIT_HELD';SELECT pg_sleep(1.0);"+('ROLLBACK;' if rollback else 'COMMIT;'))
  line=a.stdout.readline();self.assertIn('WRITER_A_DEBIT_HELD',line);b=self.lab.launch('BEGIN;'+self.entry(x,'writer-b',60000)+'COMMIT;');locked=False
  for _ in range(20):
   if int(self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock';"))>0:locked=True;break
   time.sleep(.02)
  outa,erra=a.communicate(timeout=8);outb,errb=b.communicate(timeout=8);self.assertEqual(a.returncode,0);self.assertTrue(locked)
  if rollback:self.assertEqual(b.returncode,0);self.assertIn('writer-b',self.lab.sql(f"SELECT id FROM evlab.device201_entry_metadata WHERE {self.where(x)} AND id LIKE 'writer-%';"))
  else:self.assertNotEqual(b.returncode,0);self.assertIn('ERROR:  23514',errb);self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.device201_entry_metadata WHERE {self.where(x)} AND id='writer-b';"),'0')
  self.assertGreater(self.spent(x),before);self.assertLessEqual(self.spent(x),16777216)
 def test14_concurrent_commit_serializes_and_overflow_loser_rolls_back(self):self.concurrent(False)
 def test15_concurrent_rollback_releases_original_capacity_to_waiter(self):self.concurrent(True)
 def test16_restricted_db_writer_can_insert_but_not_mutate_ledger(self):
  x=self.seed();self.lab.sql('CREATE ROLE volume_accounting_writer NOLOGIN;GRANT USAGE ON SCHEMA evlab TO volume_accounting_writer;GRANT SELECT ON ALL TABLES IN SCHEMA evlab TO volume_accounting_writer;GRANT INSERT ON evlab.device201_entry_metadata,evlab.device201_entry_payloads TO volume_accounting_writer;');before=self.spent(x);self.lab.sql('SET ROLE volume_accounting_writer;'+self.entry(x,'role-write',100));self.assertGreater(self.spent(x),before)
  for verb in [f"UPDATE evlab.device201_evidence_volume SET spent_bytes=0 WHERE {self.where(x)}",f"DELETE FROM evlab.device201_evidence_volume WHERE {self.where(x)}",'TRUNCATE evlab.device201_evidence_volume']:
   self.fail('SET ROLE volume_accounting_writer;'+verb+';','42501')
 def test17_parent_run_cascade_removes_ledger_without_reusing_run(self):
  x=self.seed();self.lab.sql(f"DELETE FROM evlab.runs WHERE {self.f.runscope(x)};");self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.device201_evidence_volume WHERE {self.where(x)};"),'0')
 def test18_nonempty_profile_installation_fails_without_backfill_or_budget_reset(self):
  x=self.seed();before=self.spent(x);self.fail(SQLFILE.read_text());self.assertEqual(self.spent(x),before)
if __name__=='__main__':unittest.main(verbosity=2)
