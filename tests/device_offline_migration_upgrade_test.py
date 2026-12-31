"""Owned PostgreSQL49→51 upgrade/atomic rollback. No API, actor, IAM or normal DB."""
from contextlib import redirect_stdout
from pathlib import Path
import hashlib,io,json,os,re,shutil,signal,socket,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab,DATABASE
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
MIGRATIONS=('050_device_journal_read.sql','051_offline_trace_imports.sql')
class UpgradeDatabaseOnly(WorkspaceLab):
 def __init__(self):
  super().__init__();new=self.output.with_name('dev046-upgrade-'+uuid.uuid4().hex[:12]);self.output.rename(new);self.output=new;self.db.ROOT=new/'workspace';self.db.DATA=self.db.ROOT/'.local/postgres'
  self.migrations=self.db.ROOT/'apps/api/migrations'
  for p in self.migrations.glob('*.sql'):
   if int(p.name[:3])>49:p.unlink()
  excluded={55439,8787,8792,18881,8025,*range(61000,61700)}
  while int(self.db.PORT)in excluded:
   from workspace_lab import free_port
   self.db.PORT=str(free_port())
 def guard(self):
  if self.output.is_symlink() or not self.output.resolve().is_relative_to(ROOT/'.local/qualification') or not self.output.name.startswith('dev046-upgrade-') or int(self.db.PORT)in{55439,8787,8792,18881,8025,*range(61000,61700)} or self.output.stat().st_uid!=os.getuid():raise RuntimeError('OWNED_UPGRADE_CLUSTER_REQUIRED')
 def start_api(self):raise RuntimeError('UPGRADE_API_START_FORBIDDEN')
 def initialize(self):
  self.guard();self.db.DATA.parent.mkdir(parents=True,exist_ok=True)
  p=subprocess.run([self.db.tool('initdb'),'-D',str(self.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=45)
  if p.returncode:raise RuntimeError('OWNED_UPGRADE_INITDB_FAILED')
  self.start_db();self.db.migrate(DATABASE)
@unittest.skipUnless(os.environ.get('EVLAB_DEVICE_MIGRATION_UPGRADE_PG')=='root-slot-approved','Explicit owned PostgreSQL upgrade release required; no API fallback.')
class DeviceOfflineMigrationUpgrade(unittest.TestCase):
 def test_original49_data_and_receipts_survive51_and_failed_next_migration(self):
  self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
  canonical={str(p.relative_to(ROOT)):sha(p) for p in sorted((ROOT/'apps/api/migrations').glob('*.sql'))};self.assertEqual(len(canonical),51)
  sources={p:sha(ROOT/p) for p in ['scripts/workspace_lab.py','scripts/local_db.py','tests/device_offline_migration_upgrade_test.py']}
  normal={str(p.relative_to(ROOT)):sha(p) for p in [ROOT/'.local/identity/app.json',ROOT/'.local/identity/compose.env',ROOT/'.local/identity/providers.json',ROOT/'.local/assistant/config.json'] if p.is_file()}
  lab=UpgradeDatabaseOnly();started=time.monotonic();checks=[];failure=None;cleanup={};saved_next=None;old_handler=signal.getsignal(signal.SIGALRM)
  def timeout(_sig,_frame):raise TimeoutError('OWNED_UPGRADE_BODY_150S_LIMIT')
  def save(name,value):
   p=lab.output/name;p.write_text(json.dumps(value,indent=2)+'\n');p.chmod(0o600)
  def mark(name):checks.append(name)
  def migrate():
   with (lab.output/'migrate.log').open('a') as stream,redirect_stdout(stream):lab.db.migrate(DATABASE)
  try:
   signal.signal(signal.SIGALRM,timeout);signal.alarm(150)
   with (lab.output/'migrate.log').open('w') as stream,redirect_stdout(stream):lab.initialize()
   self.assertEqual(lab.sql('SELECT count(*) FROM evlab.schema_migrations;'),'49');self.assertIsNone(lab.process);self.assertIsNone(lab.log);mark('Original49InstalledWithoutAPI')
   receipts49=lab.sql('SELECT jsonb_agg(to_jsonb(m) ORDER BY name)::text FROM evlab.schema_migrations m;');save('original49-receipts.json',json.loads(receipts49))
   token=uuid.uuid4().hex[:12];station='upgrade-station-'+token;run='upgrade-run-'+token;model='upgrade-model-'+token+'@1'
   # Schema-valid legacy1.6 model/source, original station and original Queued run.
   # No device/private metadata is reconstructed before installing050.
   lab.sql(f"""BEGIN;
    INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind,schema_revision)
     SELECT workspace_id,environment_id,'{model}','Upgrade legacy model',protocol,configuration,'upgrade-model-{token}',kind,schema_revision
     FROM evlab.models WHERE(workspace_id,environment_id,revision_id)=('pilot','local','generic-ac@1');
    INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id)
     VALUES('pilot','local','{station}','UPGRADE-{token}','{model}','internal-reference@1');
    INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot)
     SELECT 'pilot','local','{run}','{station}','local-charge@1','engineer',jsonb_build_object('version',2,'baseline','original-upgrade-fixture','engineRevision','local-native-runner@4',
      'station',jsonb_build_object('id','{station}','identity','UPGRADE-{token}','configuration',m.configuration,'kind','internal'),
      'suite',jsonb_build_object('definition',s.definition),'seed',1)
     FROM evlab.models m JOIN evlab.suites s ON(s.workspace_id,s.environment_id)=(m.workspace_id,m.environment_id)
     WHERE(m.workspace_id,m.environment_id,m.revision_id,s.revision_id)=('pilot','local','{model}','local-charge@1');
    COMMIT;""")
   data_query=f"""SELECT jsonb_build_object(
    'model',(SELECT to_jsonb(m) FROM evlab.models m WHERE(workspace_id,environment_id,revision_id)=('pilot','local','{model}')),
    'station',(SELECT to_jsonb(s) FROM evlab.stations s WHERE(workspace_id,environment_id,id)=('pilot','local','{station}')),
    'run',(SELECT to_jsonb(r) FROM evlab.runs r WHERE(workspace_id,environment_id,id)=('pilot','local','{run}')),
    'reservation',(SELECT to_jsonb(q) FROM evlab.run_reservations q WHERE(workspace_id,environment_id,run_id)=('pilot','local','{run}')),
    'events',(SELECT jsonb_agg(to_jsonb(e) ORDER BY run_sequence) FROM evlab.events e WHERE(workspace_id,environment_id,resource_id)=('pilot','local','{run}')),
    'head',(SELECT to_jsonb(h) FROM evlab.event_heads h WHERE(workspace_id,environment_id,run_id)=('pilot','local','{run}')))::text;"""
   original=lab.sql(data_query);data=json.loads(original);self.assertTrue(all(data.get(k)is not None for k in ['model','station','run','reservation','events','head']));self.assertEqual(data['run']['state'],'Queued');self.assertEqual(data['model']['protocol'],'OCPP 1.6J');save('original-legacy-rows.json',data);mark('OriginalLegacyRowsRetained')
   self.assertEqual(lab.sql("SELECT count(*) FROM information_schema.tables WHERE table_schema='evlab' AND (table_name LIKE 'device201_%' OR table_name LIKE 'offline_trace_%');"),'0')
   for name in MIGRATIONS:shutil.copy2(ROOT/'apps/api/migrations'/name,lab.migrations/name)
   migrate();self.assertEqual(lab.sql('SELECT count(*) FROM evlab.schema_migrations;'),'51');mark('ActualMigratorApplied050And051')
   self.assertEqual(lab.sql("SELECT jsonb_agg(to_jsonb(m) ORDER BY name)::text FROM evlab.schema_migrations m WHERE name<'050_';"),receipts49);self.assertEqual(lab.sql(data_query),original);mark('AllOldReceiptsAndWholeLegacyRowsUnchanged')
   for name in MIGRATIONS:self.assertEqual(lab.sql(f"SELECT sha256 FROM evlab.schema_migrations WHERE name='{name}';"),canonical['apps/api/migrations/'+name])
   names=set()
   for name in MIGRATIONS:names.update(re.findall(r'CREATE TABLE evlab\.(\w+)',(ROOT/'apps/api/migrations'/name).read_text()))
   actual=lab.sql("SELECT table_name FROM information_schema.tables WHERE table_schema='evlab' AND (table_name LIKE 'device201_%' OR table_name LIKE 'offline_trace_%') ORDER BY table_name;").splitlines();self.assertEqual(set(actual),names);mark('ExactPrivateAndTraceTableSetInstalled')
   self.assertEqual(lab.sql("SELECT revision||'|'||proposal_set_sha256 FROM evlab.device201_journal_schema_installation;"),'local-device201-journal-schema@1|bd245ecf55d876b638434bdcaff0d5cd2d81646fbb599a0e381a33df5ce65bf0');mark('DeviceInstallationReceiptExact')
   trace={r.split('|')[0]:r.split('|')[1] for r in lab.sql("SELECT column_name,data_type FROM information_schema.columns WHERE(table_schema,table_name)=('evlab','offline_trace_import_payloads');").splitlines()};self.assertEqual(trace,{'workspace_id':'text','environment_id':'text','id':'text','bundle_sha256':'text','byte_length':'integer','bundle':'text'});self.assertEqual(lab.sql("SELECT count(*) FROM pg_trigger WHERE tgname IN('offline_trace_metadata_guard','offline_trace_payload_birth') AND NOT tgisinternal;"),'2');mark('TracePayloadSchemaAndGuardsInstalled')
   receipts51=lab.sql('SELECT jsonb_agg(to_jsonb(m) ORDER BY name)::text FROM evlab.schema_migrations m;');save('upgraded51-receipts.json',json.loads(receipts51));migrate();self.assertEqual(lab.sql('SELECT jsonb_agg(to_jsonb(m) ORDER BY name)::text FROM evlab.schema_migrations m;'),receipts51);mark('RepeatedUpgradeIdempotent')
   next_migration=lab.migrations/'052_owned_upgrade_failure.sql';self.assertFalse(next_migration.exists());body="""BEGIN;
    CREATE TABLE evlab.owned_upgrade_rollback_probe(id integer PRIMARY KEY);
    INSERT INTO evlab.owned_upgrade_rollback_probe VALUES(1);
    DO $owned$ BEGIN
     IF NOT EXISTS(SELECT 1 FROM evlab.owned_upgrade_rollback_probe WHERE id=1) THEN RAISE EXCEPTION 'WRONG_ROLLBACK_FRONTIER';END IF;
     RAISE EXCEPTION 'OWNED_MIGRATION_ROLLBACK_SENTINEL' USING ERRCODE='23514';
    END $owned$;
    COMMIT;
    """;next_migration.write_text(body);saved_next=(next_migration,sha(next_migration))
   with self.assertRaisesRegex(RuntimeError,'OWNED_MIGRATION_ROLLBACK_SENTINEL'):migrate()
   self.assertEqual(lab.sql("SELECT to_regclass('evlab.owned_upgrade_rollback_probe') IS NULL;"),'t');self.assertEqual(lab.sql("SELECT count(*) FROM evlab.schema_migrations WHERE name='052_owned_upgrade_failure.sql';"),'0');self.assertEqual(lab.sql('SELECT jsonb_agg(to_jsonb(m) ORDER BY name)::text FROM evlab.schema_migrations m;'),receipts51);self.assertEqual(lab.sql(data_query),original);mark('ActualNextMigrationFailureRolledBackTableAndReceipt')
   self.assertEqual(sha(next_migration),saved_next[1]);next_migration.unlink();saved_next=None;migrate();self.assertEqual(lab.sql('SELECT count(*) FROM evlab.schema_migrations;'),'51');self.assertEqual(lab.sql(data_query),original);mark('OwnedMigrationCopyRestoredAndStill51')
  except BaseException as error:failure=type(error).__name__;raise
  finally:
   signal.alarm(0);signal.signal(signal.SIGALRM,old_handler)
   if saved_next:
    path,digest=saved_next
    if path.exists() and sha(path)==digest:path.unlink()
   try:
    lab.close();status=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True,timeout=15).returncode;cleanup['pgStatusBeforeRemoval']=status
    if status!=3:raise RuntimeError('OWNED_UPGRADE_PG_NOT_STOPPED')
    lab.guard();self.assertFalse((lab.db.DATA/'postmaster.pid').exists());shutil.rmtree(lab.db.DATA);cleanup['dataRemoved']=not lab.db.DATA.exists()
    with socket.socket() as sock:sock.settimeout(1);cleanup['portClosed']=sock.connect_ex(('127.0.0.1',int(lab.db.PORT)))!=0
    cleanup['apiNeverStarted']=lab.process is None and lab.log is None;cleanup['socketDirectoryRemoved']=not lab.socket.exists()
    self.assertTrue(all(cleanup[k] for k in ['dataRemoved','portClosed','apiNeverStarted','socketDirectoryRemoved']))
   finally:
    canonical_after={str(p.relative_to(ROOT)):sha(p) for p in sorted((ROOT/'apps/api/migrations').glob('*.sql'))};normal_after={p:sha(ROOT/p) for p in normal};sources_after={p:sha(ROOT/p) for p in sources}
    record={'format':'device-offline-migration-upgrade@1','status':'Passed' if failure is None and len(checks)==10 and cleanup.get('dataRemoved') and cleanup.get('portClosed') else 'Failed','checkpoints':checks,'checkpointCount':len(checks),'seconds':round(time.monotonic()-started,3),'failureClass':failure,'legacyRowSha256':hashlib.sha256(original.encode()).hexdigest() if 'original'in locals() else None,'canonicalMigrationPins':canonical,'canonicalMigrationsUnchanged':canonical==canonical_after,'fixtureSourcePins':sources,'fixtureSourcesUnchanged':sources==sources_after,'normalConfigPinsUnchanged':normal==normal_after,'cleanup':cleanup,'scope':'Actual isolated PostgreSQL18/local_db.migrate49to51/legacy SQL fixture/rollback only; no API, actor, protocol or normal DB.'};save('report.json',record)
    self.assertEqual(canonical,canonical_after);self.assertEqual(sources,sources_after);self.assertEqual(normal,normal_after)
if __name__=='__main__':unittest.main(verbosity=2)
