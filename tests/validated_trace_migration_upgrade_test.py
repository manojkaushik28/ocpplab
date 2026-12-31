"""Explicit isolated PostgreSQL fresh52/49→52/51→52 and failed053 rollback.

No API, actor, identity or normal database. Original51 test/helpers are read-only.
"""
from contextlib import redirect_stdout
from pathlib import Path
import hashlib,json,os,re,shutil,signal,socket,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/'scripts'),str(ROOT/'tests')]
from device_offline_migration_upgrade_test import UpgradeDatabaseOnly
from workspace_lab import DATABASE
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
RELEASE='EVLAB_VALIDATED_TRACE_MIGRATION_UPGRADE_PG'
class ValidatedDatabaseOnly(UpgradeDatabaseOnly):
 def __init__(self,baseline):
  if baseline not in (49,51,52):raise RuntimeError('CLOSED_MIGRATION_BASELINE_REQUIRED')
  super().__init__()
  for p in (ROOT/'apps/api/migrations').glob('*.sql'):
   if int(p.name[:3])<=baseline:shutil.copy2(p,self.migrations/p.name)
  for p in self.migrations.glob('*.sql'):
   if int(p.name[:3])>baseline:p.unlink()
@unittest.skipUnless(os.environ.get(RELEASE)=='root-slot-approved','Explicit owned PostgreSQL52 migration release required; no API fallback.')
class ValidatedTraceMigrationUpgrade(unittest.TestCase):
 def test_fresh49_and51_paths_preserve_originals_and_rollback_failed053(self):
  def need(value,code):
   if not value:raise RuntimeError(code)
  need(shutil.disk_usage(ROOT).free>=1024**3,'OWNED_MIGRATION_DISK_FLOOR')
  migrations=sorted((ROOT/'apps/api/migrations').glob('*.sql'));need(len(migrations)==52 and [int(p.name[:3])for p in migrations]==list(range(1,53)),'EXACT_CANONICAL52_REQUIRED');canonical={str(p.relative_to(ROOT)):sha(p)for p in migrations};selected=next(p for p in migrations if p.name.startswith('052_'));need(selected.name=='052_offline_trace_payloads.sql','EXACT_SELECTED052_REQUIRED')
  new_tables=re.findall(r'CREATE TABLE evlab\.([a-z_][a-z0-9_]*)\s*\(',selected.read_text());need(set(new_tables)=={'offline_trace_payload_imports','offline_trace_payload_contents','offline_trace_payload_keys'}and len(new_tables)==3,'EXACT052_THREE_TABLES_REQUIRED')
  sources={p:sha(ROOT/p)for p in ['tests/validated_trace_migration_upgrade_test.py','tests/device_offline_migration_upgrade_test.py','scripts/workspace_lab.py','scripts/local_db.py','scripts/local_config.py']};normal_names=json.loads((ROOT/'.local/dev046-entry-prepared-native-compile/review-v3.json').read_text())['protectedPaths'];normal={p:sha(ROOT/p)for p in normal_names};need(len(normal)==164,'EXACT_CURRENT_PROTECTED164_REQUIRED')
  base=ROOT/'.local/qualification';base.mkdir(exist_ok=True);report_dir=base/('validated-trace-upgrade-'+uuid.uuid4().hex[:12]);report_dir.mkdir(mode=0o700);started=time.monotonic();deadline=started+180;old_alarm=signal.getsignal(signal.SIGALRM);cases=[];failure=None;tools={};fresh_schema=None
  def save(path,value):path.write_text(json.dumps(value,indent=2)+'\n');path.chmod(0o600)
  def alarm(_s,_f):raise TimeoutError('OWNED_MIGRATION_BODY_180S_BOUND')
  def live():need(time.monotonic()<deadline and shutil.disk_usage(ROOT).free>=1024**3,'OWNED_MIGRATION_CLOCK_OR_DISK_BOUND')
  def tables(lab):return lab.sql("SELECT table_name FROM information_schema.tables WHERE table_schema='evlab' AND table_type='BASE TABLE' ORDER BY table_name;").splitlines()
  def rows(lab,names,baseline):
   branches=[]
   for name in names:
    need(re.fullmatch('[a-z_][a-z0-9_]*',name)is not None,'CLOSED_TABLE_NAME_REQUIRED');condition=" WHERE substring(x.name from 1 for 3)::integer<="+str(baseline)if name=='schema_migrations'else''
    branches.append("SELECT '"+name+"' AS name,(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY to_jsonb(x)::text),'[]'::jsonb) FROM evlab."+name+' x'+condition+') AS data')
   return lab.sql('SELECT jsonb_object_agg(name,data ORDER BY name)::text FROM ('+' UNION ALL '.join(branches)+') original_rows;')
  def schema(lab):return lab.sql("""SELECT jsonb_build_object(
   'columns',(SELECT jsonb_agg(to_jsonb(c) ORDER BY table_name,ordinal_position) FROM information_schema.columns c WHERE table_schema='evlab'),
   'constraints',(SELECT jsonb_agg(jsonb_build_object('table',c.relname,'name',k.conname,'definition',pg_get_constraintdef(k.oid,true)) ORDER BY c.relname,k.conname) FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='evlab'),
   'triggers',(SELECT jsonb_agg(jsonb_build_object('table',c.relname,'name',t.tgname,'definition',pg_get_triggerdef(t.oid,true)) ORDER BY c.relname,t.tgname) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='evlab' AND NOT t.tgisinternal),
   'indexes',(SELECT jsonb_agg(jsonb_build_object('table',tablename,'name',indexname,'definition',indexdef) ORDER BY tablename,indexname) FROM pg_indexes WHERE schemaname='evlab'))::text;""")
  def legacy(lab,baseline):
   token=uuid.uuid4().hex[:12];station='validated-upgrade-'+token;run='validated-upgrade-run-'+token;model='validated-upgrade-model-'+token+'@1'
   lab.sql(f"""BEGIN;
    INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind,schema_revision)
     SELECT workspace_id,environment_id,'{model}','Original migration legacy model',protocol,configuration,'validated-model-{token}',kind,schema_revision FROM evlab.models WHERE(workspace_id,environment_id,revision_id)=('pilot','local','generic-ac@1');
    INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('pilot','local','{station}','VALIDATED-UPGRADE-{token}','{model}','internal-reference@1');
    INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot)
     SELECT 'pilot','local','{run}','{station}','local-charge@1','engineer',jsonb_build_object('version',2,'baseline','original-validated-upgrade-fixture','engineRevision','local-native-runner@4','station',jsonb_build_object('id','{station}','identity','VALIDATED-UPGRADE-{token}','configuration',m.configuration,'kind','internal'),'suite',jsonb_build_object('definition',s.definition),'seed',1)
     FROM evlab.models m JOIN evlab.suites s ON(s.workspace_id,s.environment_id)=(m.workspace_id,m.environment_id) WHERE(m.workspace_id,m.environment_id,m.revision_id,s.revision_id)=('pilot','local','{model}','local-charge@1');
    COMMIT;""")
   need(lab.sql("SELECT count(*) FROM evlab.runs WHERE id='"+run+"' AND state='Queued';")=='1','GENUINE_LEGACY_RUN_REQUIRED')
   if baseline>=51:
    bundle=json.dumps({'format':'local-offline-trace-envelope@1','protocol':'OCPP1.6J','coverage':'EnvelopeAndCorrelationOnly','payloadPolicy':'AllBodiesOmitted','validation':'WireSchemaNotValidated','clock':'DeclaredUnverifiedUTC','events':[{'ordinal':1,'line':1,'connection':'connection-1','direction':'StationToCSMS','rpc':'rpc-1','kind':'Call','action':'Heartbeat','correlation':'Call','observedAt':None,'relativeMicros':None,'payload':'Omitted','errorDescription':'Omitted'}],'connections':1,'rpcAliases':1,'timestampRegressions':0},separators=(',',':'));quoted="'"+bundle.replace("'","''")+"'";identifier='legacy-trace-'+token
    lab.sql("BEGIN; INSERT INTO evlab.offline_trace_imports(workspace_id,environment_id,id,created_by,protocol,bundle_sha256,byte_length,event_count,connections,rpc_aliases,timestamp_regressions) VALUES('pilot','local','"+identifier+"','engineer','OCPP1.6J',encode(sha256(convert_to("+quoted+",'UTF8')),'hex'),octet_length("+quoted+"),1,1,1,0); INSERT INTO evlab.offline_trace_import_payloads SELECT workspace_id,environment_id,id,bundle_sha256,byte_length,"+quoted+" FROM evlab.offline_trace_imports WHERE id='"+identifier+"'; INSERT INTO evlab.offline_trace_import_keys(workspace_id,environment_id,principal,operation,key,bundle_sha256,resource_id) SELECT workspace_id,environment_id,'engineer','traceImports.create','legacy-key-"+token+"',bundle_sha256,id FROM evlab.offline_trace_imports WHERE id='"+identifier+"'; COMMIT;")
    need(lab.sql("SELECT content_created FROM evlab.offline_trace_imports WHERE id='"+identifier+"';")=='t','GENUINE051_CONTENT_BIRTH_REQUIRED')
  try:
   signal.signal(signal.SIGALRM,alarm);signal.alarm(180)
   for baseline in [52,49,51]:
    live();lab=ValidatedDatabaseOnly(baseline);name='Fresh52'if baseline==52 else str(baseline)+'To52';case={'name':name,'baseline':baseline,'checks':[],'cleanup':{},'failure':None,'port':int(lab.db.PORT),'output':str(lab.output.relative_to(ROOT)),'dataDirectory':str(lab.db.DATA),'socketDirectory':str(lab.socket)};cases.append(case);next_path=None
    def mark(label):case['checks'].append(label)
    def migrate():
     live()
     with(lab.output/'validated-migrate-private.log').open('a')as stream:
      os.chmod(stream.name,0o600)
      with redirect_stdout(stream):lab.db.migrate(DATABASE)
    try:
     for tool in ['initdb','pg_ctl','psql','postgres']:
      path=lab.db.tool(tool);tools[tool]={'path':path,'sha256':sha(path)}
     with(lab.output/'validated-migrate-private.log').open('w')as stream:
      os.chmod(stream.name,0o600)
      with redirect_stdout(stream):lab.initialize()
     need(lab.sql('SELECT count(*) FROM evlab.schema_migrations;')==str(baseline),'EXACT_BASELINE_RECEIPT_COUNT_REQUIRED');need(lab.process is None and lab.log is None,'NO_API_REQUIRED');need(lab.sql('SHOW fsync;')=='on'and lab.sql('SHOW synchronous_commit;')=='on','DURABLE_OWNED_PG_REQUIRED');mark('BaselineInstalledWithoutAPI')
     legacy(lab,baseline);old_tables=tables(lab);original=rows(lab,old_tables,baseline);old_receipts=lab.sql('SELECT jsonb_agg(to_jsonb(m) ORDER BY name)::text FROM evlab.schema_migrations m;');save(lab.output/'baseline-whole-rows.json',json.loads(original));save(lab.output/'baseline-receipts.json',json.loads(old_receipts));mark('WholeBaselineRowsAndReceiptsCaptured')
     if baseline<52:
      need(not(set(new_tables)&set(old_tables)),'052_TABLES_MUST_BE_ABSENT_BEFORE_UPGRADE')
      for path in migrations:
       if int(path.name[:3])>baseline:shutil.copy2(path,lab.migrations/path.name)
      migrate()
     expected_added=set()
     for migration in migrations:
      if int(migration.name[:3])>baseline:expected_added.update(re.findall(r'(?m)^CREATE TABLE evlab\.([a-z_][a-z0-9_]*)\s*\(',migration.read_text()))
     case['expectedAddedTableCount']=len(expected_added);after_tables=set(tables(lab));case['actualAddedTableCount']=len(after_tables-set(old_tables))
     need(lab.sql('SELECT count(*) FROM evlab.schema_migrations;')=='52','EXACT52_RECEIPTS_REQUIRED');need(after_tables==set(old_tables)|expected_added,'EXACT_APPLIED_TABLE_SET_REQUIRED');need(rows(lab,old_tables,baseline)==original,'ORIGINAL_WHOLE_ROWS_CHANGED');need(lab.sql('SELECT jsonb_agg(to_jsonb(m) ORDER BY name)::text FROM evlab.schema_migrations m WHERE substring(name from 1 for 3)::integer<='+str(baseline)+';')==old_receipts,'ORIGINAL_RECEIPTS_CHANGED');mark('ActualMigration52PreservesEveryOriginalRowAndReceipt')
     for path in migrations:need(lab.sql("SELECT sha256 FROM evlab.schema_migrations WHERE name='"+path.name+"';")==canonical[str(path.relative_to(ROOT))],'EXACT_MIGRATION_SHA_RECEIPT_REQUIRED')
     current_schema=schema(lab)
     if fresh_schema is None:fresh_schema=current_schema
     else:need(current_schema==fresh_schema,'FRESH_AND_UPGRADE_SCHEMA_DIFFER')
     mark('Exact52ReceiptsAndFreshUpgradeSchemaParity');all_receipts=lab.sql('SELECT jsonb_agg(to_jsonb(m) ORDER BY name)::text FROM evlab.schema_migrations m;');migrate();need(lab.sql('SELECT jsonb_agg(to_jsonb(m) ORDER BY name)::text FROM evlab.schema_migrations m;')==all_receipts and schema(lab)==current_schema and rows(lab,old_tables,baseline)==original,'REPEATED_MIGRATION_CHANGED_ORIGINALS');mark('RepeatedMigrationIsIdempotent')
     next_path=lab.migrations/'053_owned_validated_failure.sql';need(not next_path.exists(),'FRESH_OWNED_NEXT_COPY_REQUIRED');body="BEGIN; CREATE TABLE evlab.owned_validated_rollback_probe(id integer PRIMARY KEY); INSERT INTO evlab.owned_validated_rollback_probe VALUES(1); ALTER TABLE evlab."+new_tables[0]+" ADD COLUMN owned_rollback_marker integer; DO $owned$ BEGIN IF NOT EXISTS(SELECT 1 FROM evlab.owned_validated_rollback_probe WHERE id=1) OR NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='evlab' AND table_name='"+new_tables[0]+"' AND column_name='owned_rollback_marker') THEN RAISE EXCEPTION 'WRONG_VALIDATED_ROLLBACK_FRONTIER';END IF; RAISE EXCEPTION 'OWNED_VALIDATED_MIGRATION_ROLLBACK_SENTINEL' USING ERRCODE='23514'; END $owned$; COMMIT;";next_path.write_text(body);next_hash=sha(next_path)
     try:migrate()
     except RuntimeError as error:need('OWNED_VALIDATED_MIGRATION_ROLLBACK_SENTINEL'in str(error),'EXACT_OWNED_ROLLBACK_SENTINEL_REQUIRED')
     else:raise RuntimeError('OWNED_NEXT_MIGRATION_MUST_FAIL')
     need(lab.sql("SELECT to_regclass('evlab.owned_validated_rollback_probe') IS NULL;")=='t','PARTIAL_ROLLBACK_TABLE_SURVIVED');need(lab.sql("SELECT count(*) FROM evlab.schema_migrations WHERE name='053_owned_validated_failure.sql';")=='0','FAILED_RECEIPT_SURVIVED');need(schema(lab)==current_schema,'PARTIAL_PRODUCT_SCHEMA_CHANGE_SURVIVED');need(lab.sql('SELECT jsonb_agg(to_jsonb(m) ORDER BY name)::text FROM evlab.schema_migrations m;')==all_receipts and rows(lab,old_tables,baseline)==original,'FAILED_MIGRATION_CHANGED_ORIGINAL_ROWS');mark('Failed053RollsBackProbeProductColumnAndReceipt')
     need(sha(next_path)==next_hash,'OWNED_NEXT_COPY_CHANGED');next_path.unlink();next_path=None;migrate();need(lab.sql('SELECT count(*) FROM evlab.schema_migrations;')=='52'and schema(lab)==current_schema,'RESTORED_COPY_MUST_REMAIN52');mark('OwnMigrationCopyRestoredAndStill52');case['legacyRowsSha256']=hashlib.sha256(original.encode()).hexdigest();case['baselineTableCount']=len(old_tables);case['port']=int(lab.db.PORT);case['output']=str(lab.output.relative_to(ROOT))
    except BaseException as error:case['failure']=str(error)if type(error)is RuntimeError and re.fullmatch('[A-Z0-9_]{1,100}',str(error))else type(error).__name__;raise
    finally:
     if next_path and next_path.exists():next_path.unlink()
     lab.close();status=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True,timeout=15).returncode;case['cleanup']['pgStatusBeforeDataRemoval']=status;need(status==3 or status==4 and not(lab.db.DATA/'PG_VERSION').exists(),'OWNED_PG_STOP_NOT_PROVEN');lab.guard();need(not(lab.db.DATA/'postmaster.pid').exists()and not lab.db.DATA.is_symlink()and lab.db.DATA.resolve().is_relative_to(lab.output.resolve()),'OWN_STOPPED_DATA_REQUIRED')
     if lab.db.DATA.exists():shutil.rmtree(lab.db.DATA)
     with socket.socket()as sock:sock.settimeout(.3);closed=sock.connect_ex(('127.0.0.1',int(lab.db.PORT)))!=0
     case['cleanup'].update(dataRemoved=not lab.db.DATA.exists(),socketRemoved=not lab.socket.exists(),portClosed=closed,apiNeverStarted=lab.process is None and lab.log is None);need(all(case['cleanup'][k]for k in ['dataRemoved','socketRemoved','portClosed','apiNeverStarted']),'OWNED_CLEANUP_INCOMPLETE')
  except BaseException as error:failure=str(error)if type(error)is RuntimeError and re.fullmatch('[A-Z0-9_]{1,100}',str(error))else type(error).__name__
  finally:
   signal.alarm(0);signal.signal(signal.SIGALRM,old_alarm);unchanged=canonical=={str(p.relative_to(ROOT)):sha(p)for p in sorted((ROOT/'apps/api/migrations').glob('*.sql'))};source_equal=all(sha(ROOT/p)==h for p,h in sources.items());normal_equal=all(sha(ROOT/p)==h for p,h in normal.items());tool_equal=all(sha(v['path'])==v['sha256']for v in tools.values());passed=failure is None and len(cases)==3 and all(len(c['checks'])==7 and c['failure']is None and c['cleanup'].get('pgStatusBeforeDataRemoval')==3 for c in cases)and unchanged and source_equal and normal_equal and tool_equal
   record={'format':'validated-trace-migration-upgrade52@1','status':'Passed'if passed else'Failed','failure':failure,'cases':cases,'completedCheckpoints':sum(len(c['checks'])for c in cases),'seconds':round(time.monotonic()-started,3),'canonicalMigrationPins':canonical,'canonicalMigrationsUnchanged':unchanged,'fixtureSourcePins':sources,'fixtureSourcesUnchanged':source_equal,'toolPins':tools,'toolsUnchanged':tool_equal,'protected164Unchanged':normal_equal,'selected052Tables':new_tables,'bodySecondsBound':180,'scope':'Actual disposable PostgreSQL18 migrations/data/schema/rollback only; no API/actor/IAM or guard semantics qualification'};save(report_dir/'report.json',record);print('Validated migration receipt: '+str((report_dir/'report.json').relative_to(ROOT)))
  self.assertTrue(passed,'VALIDATED_MIGRATION_QUALIFICATION_FAILED')
if __name__=='__main__':unittest.main(verbosity=2)
