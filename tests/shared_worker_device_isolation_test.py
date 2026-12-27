"""Pure defaults; full imported runner/real PG only behind an explicit owned-fixture gate."""
from pathlib import Path
import hashlib,json,os,socket,subprocess,sys,tempfile,time,unittest,uuid,importlib.util,shutil
ROOT=Path(__file__).resolve().parents[1];PROJECT=Path.cwd().resolve();FIXTURE=ROOT/'tests/fixtures/shared_worker_isolation';sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
EXPECTED=['ClosedAlias','ActualFiveProfileDispatchSink',*['IndependentMarker'+str(i)for i in range(6)],'ExpiredDeviceOriginalUnchanged','DeviceQuarantineNotTimerReleased','CapacityOriginal1','CapacityOriginal2','CapacityQueuedLegacy','LegacyQueueExpiryPreserved','LegacyRecoveryPreserved','LegacyReconciliationPreserved','ActualUnavailableExecutor','ActualRepeatedWorkerObservation']
def checked_build(out,mode):
 built=subprocess.run(['node',str(FIXTURE/'build.mjs'),str(ROOT),str(out),mode],cwd=PROJECT,capture_output=True,text=True,timeout=60)
 if built.returncode:raise AssertionError(built.stdout+built.stderr)
 r=json.loads(Path(str(out)+'.review.json').read_text())
 if r['format']!='portable-shared-runner-test-build@1' or r['mode']!=mode or r['productionBodiesExtracted'] or r['realAuth'] or r['deviceActor']:raise AssertionError('UNREVIEWED_SHARED_TEST_METADATA')
 if sha(out)!=r['bundleSha256'] or sha(Path(str(out)+'.meta.json'))!=r['metadataSha256']:raise AssertionError('BUNDLE_METADATA_BINDING_REQUIRED')
 for base,key in [(ROOT,'sourcePins'),(PROJECT,'dependencyPins')]:
  for name,digest in r[key].items():
   p=(base/name).resolve()
   if not p.is_relative_to(base.resolve()) or sha(p)!=digest:raise AssertionError('ACTUAL_SOURCE_INPUT_CHANGED')
 if any('.local/'in n or n.endswith('/auth.ts')for n in r['sourcePins']):raise AssertionError('HIDDEN_OR_REAL_AUTH_SOURCE_REFUSED')
 if mode=='pure' and (r['authEdges'] or r['actualFullRunner']):raise AssertionError('PURE_RUNTIME_IMPORT_REFUSED')
 if mode=='daemon':
  if r['actualFullRunner'] is not True or sorted(r['authEdges'],key=lambda x:x['importer'])!=[{'importer':'apps/api/operation_authority.ts','specifier':'./auth'},{'importer':'apps/api/run_store.ts','specifier':'./auth'}]:raise AssertionError('EXACT_TWO_DENY_AUTH_EDGES_REQUIRED')
 return r
def verify_inputs(r):
 for base,key in [(ROOT,'sourcePins'),(PROJECT,'dependencyPins')]:
  for n,d in r[key].items():
   if sha(base/n)!=d:raise AssertionError('ACTUAL_SOURCE_INPUT_CHANGED')
class SharedWorkerDeviceIsolationTests(unittest.TestCase):
 def test_pure_alias_and_executor_classification(self):
  private=PROJECT/'.local';private.mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='shared-runner-pure-',dir=private)as directory:
   bundle=Path(directory)/'tests.cjs';r=checked_build(bundle,'pure');result=subprocess.run(['node','--test',str(bundle)],cwd=PROJECT,capture_output=True,text=True,timeout=20)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'');self.assertRegex(result.stdout,r'(?m)^# tests 25$');self.assertRegex(result.stdout,r'(?m)^# pass 25$');self.assertRegex(result.stdout,r'(?m)^# fail 0$');verify_inputs(r)
 @unittest.skipUnless(os.environ.get('EVLAB_SHARED_RUNNER_REAL_PG')=='explicit-owned-fixture','Explicit owned real-PG gate is not enabled; no daemon/services run by default.')
 def test_actual_imported_runner_owned_postgresql_18(self):
  # All DB/config helpers are imported only after the explicit opt-in gate.
  sys.path[:0]=[str(PROJECT/'tests'),str(PROJECT/'scripts')]
  from device201_source_store_test import OwnedPG,protected_hashes
  import workspace_lab
  s=importlib.util.spec_from_file_location('portable_shared_bounded',FIXTURE/'bounded-child-v2.py');helper=importlib.util.module_from_spec(s);s.loader.exec_module(helper)
  migrationPins={p.name:sha(p)for p in (PROJECT/'apps/api/migrations').glob('*.sql')if int(p.name[:3])<=49};self.assertEqual(len(migrationPins),49)
  class Schema49(OwnedPG):
   def initialize(self):
    self.guard();self.db.DATA.parent.mkdir(parents=True,exist_ok=True);directory=self.db.ROOT/'apps/api/migrations'
    if {p.name:sha(p)for p in directory.glob('*.sql')}!=migrationPins:raise RuntimeError('EXACT49_MIGRATIONS_REQUIRED')
    init=subprocess.run([self.db.tool('initdb'),'-D',str(self.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,timeout=60);log=self.output/'initdb.log';log.write_bytes(init.stdout+init.stderr);log.chmod(0o600)
    if init.returncode:raise RuntimeError('OWNED_INITDB_FAILED')
    self.start_db();self.db.migrate(workspace_lab.DATABASE)
  out=PROJECT/'.local'/('shared-runner-owned-'+uuid.uuid4().hex[:12]);out.mkdir(mode=0o700);before=protected_hashes();lab=None;source=None;started=time.monotonic();report={'format':'portable-shared-runner-owned-pg@1','passed':False,'classification':'ActualImportedRunnerSyntheticSQLRowsControlledFiveProfileDispatchSink','native':False,'deviceActor':False,'normalActivated':False}
  try:
   if len(before)!=164 or shutil.disk_usage(PROJECT).free<1073741824:raise RuntimeError('PROTECTED_OR_DISK_FLOOR_REQUIRED')
   bundle=out/'tests.cjs';source=checked_build(bundle,'daemon');lab=Schema49()
   while int(lab.db.PORT)in{55439,8787,8792,18881,8025}or 61000<=int(lab.db.PORT)<64000:lab.db.PORT=str(workspace_lab.free_port())
   lab.initialize()
   if lab.sql('SHOW data_directory')!=str(lab.db.DATA.resolve())or not lab.sql('SHOW server_version').startswith('18.')or lab.sql('SELECT count(*) FROM evlab.schema_migrations')!='49'or lab.sql('SHOW fsync')!='on'or lab.sql('SHOW synchronous_commit')!='on':raise RuntimeError('EXACT_DURABLE_OWNED_PG18_REQUIRED')
   request=out/'input.json';request.write_text(json.dumps({'host':'127.0.0.1','port':int(lab.db.PORT),'user':'lab','database':workspace_lab.DATABASE,'dataDirectory':str(lab.db.DATA.resolve())}));request.chmod(0o600)
   env={k:v for k,v in os.environ.items()if not k.startswith('LAB_')};env.update(LAB_DB_PORT=lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=workspace_lab.DATABASE,LAB_AUTH_MODE='development');verify_inputs(source)
   result=helper.run(['node',str(bundle),str(request)],PROJECT,env,90);stdout=result.pop('stdout');stderr=result.pop('stderr');(out/'stdout.log').write_text(stdout);(out/'stderr.log').write_text(stderr);report['boundedChild']=result;report['observed']=json.loads(stdout)
   if result['returncode']!=0 or stderr!=''or not result['ownedProcessGroupGone']or result['failureClass']is not None or result['cleanupFailureClass']is not None or result['timedOut']or result['diskFloorAborted']:raise RuntimeError('OWNED_DAEMON_WINDOW_FAILED')
   if report['observed']!={'format':'shared-worker-native-window@1','status':'Passed','cases':EXPECTED,'caseCount':18,'sourceClass':'SyntheticSQLRows','dispatchSink':'ControlledFiveProfileNoActor','deviceActions':0,'normalActivated':False}:raise RuntimeError('EXACT18_ORIGINAL_OBSERVATIONS_REQUIRED')
   report['passed']=True
  except BaseException as e:report['passed']=False;report['code']=str(e)if isinstance(e,RuntimeError)and str(e).replace('_','').isalnum()else'OWNED_SHARED_RUNNER_TEST_FAILED'
  finally:
   if lab:
    try:
     lab.close();lab.guard();data=lab.db.DATA.resolve();stopped=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True,timeout=10).returncode!=0
     if stopped and data.exists()and data.is_relative_to(lab.output.resolve())and data.name=='postgres'and not data.is_symlink()and not(data/'postmaster.pid').exists():shutil.rmtree(data)
     with socket.socket()as connection:connection.settimeout(.2);portClosed=connection.connect_ex(('127.0.0.1',int(lab.db.PORT)))!=0
     report['cleanup']={'stopped':stopped,'dataRemoved':not data.exists(),'portClosed':portClosed,'port':int(lab.db.PORT)}
    except BaseException:report['cleanup']={'stopped':False,'dataRemoved':False,'portClosed':False};report['passed']=False
   report['seconds']=round(time.monotonic()-started,3);report['protected164Unchanged']=len(before)==164 and before==protected_hashes()
   try:
    if source:verify_inputs(source)
    report['inputsUnchanged']=all(sha(PROJECT/'apps/api/migrations'/n)==d for n,d in migrationPins.items())
   except BaseException:report['inputsUnchanged']=False
   report['passed']=report['passed']and report['protected164Unchanged']and report['inputsUnchanged']and all(report.get('cleanup',{}).get(k)is True for k in ['stopped','dataRemoved','portClosed']);(out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
  self.assertTrue(report['passed'],'Owned shared-runner report: '+str((out/'report.json').relative_to(PROJECT)))
if __name__=='__main__':unittest.main()
