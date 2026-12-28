"""One explicit disposable PostgreSQL/private-schema checkpoint, no mounted HTTP.

The development identities are declared fixtures; current membership, environment,
export and exact credential SQL remain original. No real IAM/native/actor claim.
"""
from pathlib import Path
import contextlib,errno,hashlib,importlib.util,json,os,shutil,socket,subprocess,sys,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]

def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

def protected():
 files=[ROOT/n for n in ['.local/native/control-api','.local/native/lab','dist/site-manifest.json','.local/identity/app.json','.local/identity/providers.json','.local/identity/secrets.json','.local/identity/smtp.json','.local/identity/compose.env','.local/assistant/config.json','.local/assistant/native-qualification.json']]
 files += [p for folder in ['runtime','artifacts'] for p in (ROOT/'.local/ocpp201-runtime'/folder).rglob('*') if p.is_file()]
 return {str(p.relative_to(ROOT)):digest(p) for p in files if p.is_file()}

def reserve_port():
 import secrets
 start=secrets.randbelow(11848)
 for offset in range(400):
  port=49152+(start+offset)%11848
  if port in {55439,61527,61529}:continue
  with socket.socket() as probe:
   try:probe.bind(('127.0.0.1',port));return port
   except OSError:pass
 raise RuntimeError('BOUNDED_OWNED_PORT_REQUIRED')

@unittest.skipUnless(os.environ.get('EVLAB_VALIDATED_TRACE_PG')=='root-slot-approved','Explicit Root-coordinated isolated PG checkpoint required')
class ValidatedTraceService(unittest.TestCase):
 def test_private_schema_atomic_product_review_and_lifecycle(self):
  self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
  before=protected();self.assertGreaterEqual(len(before),164)
  out=Path(tempfile.mkdtemp(prefix='validated-trace-',dir=ROOT/'.local/qualification')).resolve();out.chmod(0o700)
  bounded=load('validated_trace_bounded',ROOT/'tests/fixtures/offline_trace/qualification/bounded-child-v2.py')
  node=Path(shutil.which('node')).resolve()
  env={k:v for k,v in os.environ.items() if not k.startswith(('LAB_','EVLAB_','NODE_','PG','PERRY_','DYLD_'))}
  env.update(PATH=str(node.parent)+os.pathsep+env.get('PATH',''),LAB_MODE='local',LAB_AUTH_MODE='development',LAB_IDENTITY_CONFIG=str(out/'NEVER_READ_IDENTITY_CONFIG'),EVLAB_VALIDATED_TRACE_PG='root-slot-approved',PYTHONDONTWRITEBYTECODE='1',PYTHONOPTIMIZE='0')
  children={};observed=None;failure=None;db=None;port=None;private=out/'input.json';pins={};tools={};cleanup={}
  def child(name,command,seconds=90,environment=None,code=0):
   receipt=bounded.run(command,ROOT,environment or env,seconds);children[name]=receipt
   (out/(name+'.json')).write_text(json.dumps(receipt,indent=2)+'\n')
   self.assertFalse(receipt['timedOut']);self.assertFalse(receipt['diskFloorAborted']);self.assertTrue(receipt['ownedProcessGroupGone']);self.assertEqual(receipt['returncode'],code,name+': '+receipt['stdout']);self.assertEqual(receipt['stderr'],'',name);return receipt['stdout']
  try:
   child('strict',[str(node),str(ROOT/'node_modules/typescript/bin/tsc'),'--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--skipLibCheck','--esModuleInterop','apps/api/ocpp201-private.d.ts','tests/fixtures/trace_validated_service/probe.ts'])
   child('bundle',[str(node),'tests/fixtures/trace_validated_service/build.mjs',str(out)],15)
   poisoned={**env,'LAB_AUTH_MODE':'CONSTRUCTOR_MUST_NOT_RUN'};poisoned.pop('EVLAB_VALIDATED_TRACE_PG')
   denied=json.loads(child('denied-noargs',[str(node),str(out/'probe.cjs')],15,poisoned,64));self.assertEqual(denied,{'status':'Denied','stage':'Gate','caseCount':0,'code':'EXPLICIT_VALIDATED_TRACE_PG_REQUIRED'})
   metadata=json.loads((out/'metadata.json').read_text());inputs=[ROOT/n for n in metadata['inputs']]
   inputs += [Path(__file__).resolve(),ROOT/'tests/fixtures/trace_validated_service/build.mjs',ROOT/'apps/api/offline_trace/validated_schema.proposal.sql',ROOT/'apps/api/ocpp201-private.d.ts',ROOT/'scripts/local_db.py',ROOT/'scripts/local_config.py',ROOT/'tests/fixtures/offline_trace/qualification/bounded-child-v2.py',ROOT/'tests/fixtures/offline_trace/qualification/owned-group-v2.py',ROOT/'package-lock.json',ROOT/'package.json',out/'probe.cjs',out/'metadata.json']
   inputs += sorted((ROOT/'apps/api/migrations').glob('*.sql'))
   manifest=json.loads((ROOT/'docs/standards/ocpp16-baseline-candidate.json').read_text());inputs.append(ROOT/'docs/standards/ocpp16-baseline-candidate.json');inputs += [ROOT/'.local/standards/OCPP_1.6_documentation'/a['path'] for a in manifest['artifacts'] if a['path'].startswith('schemas/json/')]
   # External pg and its installed runtime dependency source; no whole node_modules copy.
   pending=['pg'];seen=set()
   while pending:
    package=pending.pop()
    if package in seen:continue
    seen.add(package);folder=ROOT/'node_modules'/package;info=json.loads((folder/'package.json').read_text());inputs += [p for p in folder.rglob('*') if p.is_file() and p.suffix in {'.js','.json','.node'}]
    pending += list(info.get('dependencies',{}))
   for p in inputs:self.assertFalse(p.is_symlink());self.assertEqual(p.resolve(),p)
   pins={str(p.relative_to(ROOT)):digest(p) for p in sorted(set(inputs))}
   sys.path.insert(0,str(ROOT/'scripts'));db=load('validated_trace_owned_pg',ROOT/'scripts/local_db.py');db.ROOT=out/'workspace';db.DATA=db.ROOT/'.local/postgres';db.SOCKET=Path(tempfile.mkdtemp(prefix='evlab-validated-',dir='/private/tmp'));db.SOCKET.chmod(0o700);port=reserve_port();db.PORT=str(port);env['LAB_DB_PORT']=str(port)
   migrations=db.ROOT/'apps/api/migrations';migrations.mkdir(parents=True)
   originals=sorted((ROOT/'apps/api/migrations').glob('*.sql'));self.assertEqual(len(originals),51)
   for p in originals:shutil.copyfile(p,migrations/p.name)
   tools={'node':{'path':str(node),'sha256':digest(node)}}
   for name in ['initdb','pg_ctl','psql','postgres']:
    tool=Path(db.tool(name)).resolve();tools[name]={'path':str(tool),'sha256':digest(tool)}
   (out/'input-pins.json').write_text(json.dumps({'sourcePins':pins,'tools':tools},indent=2)+'\n')
   with (out/'setup.log').open('w') as log,contextlib.redirect_stdout(log):
    db.start();db.migrate('ev_charging_lab_test');db.sql((ROOT/'apps/api/offline_trace/validated_schema.proposal.sql').read_text(),'ev_charging_lab_test')
   self.assertEqual(db.sql('SHOW fsync;','ev_charging_lab_test'),'on');self.assertEqual(db.sql('SHOW synchronous_commit;','ev_charging_lab_test'),'on')
   private.write_text(json.dumps({'port':port,'dataDirectory':str(db.DATA),'sourcePins':pins})+'\n');private.chmod(0o600)
   observed=json.loads(child('actual',[str(node),str(out/'probe.cjs'),str(private)]));self.assertEqual(observed['status'],'Passed',observed);self.assertEqual(observed['caseCount'],23,observed)
  except BaseException as error:failure=type(error).__name__;raise
  finally:
   try:
    if db and(db.DATA/'PG_VERSION').is_file():
     db.stop();state=subprocess.run([db.tool('pg_ctl'),'-D',str(db.DATA),'status'],capture_output=True,timeout=10);cleanup['pgStatusBeforeDelete']=state.returncode
     if state.returncode==3 and not(db.DATA/'postmaster.pid').exists():shutil.rmtree(db.DATA)
    cleanup['dataRemoved']=not db or not db.DATA.exists()
    if port:
     with socket.socket() as probe:probe.settimeout(.3);cleanup['databasePortClosed']=probe.connect_ex(('127.0.0.1',port))==errno.ECONNREFUSED
    if db and db.SOCKET.exists():db.SOCKET.rmdir()
    cleanup['socketRemoved']=not db or not db.SOCKET.exists()
    cleanup['allChildGroupsGone']=all(r['ownedProcessGroupGone']for r in children.values())
    if cleanup['dataRemoved'] and cleanup.get('databasePortClosed',True) and cleanup['allChildGroupsGone'] and private.exists():private.unlink()
    cleanup['privateInputRemoved']=not private.exists()
   finally:
    stable=pins=={n:digest(ROOT/n) for n in pins};protection=before==protected();toolstable=all(digest(Path(v['path']))==v['sha256']for v in tools.values())
    complete=all(v is True for k,v in cleanup.items()if k!='pgStatusBeforeDelete')
    report={'status':'Passed'if observed and observed['status']=='Passed'and not failure and stable and protection and toolstable and complete else'Failed','observed':observed,'failure':failure,'cleanup':cleanup,'sourcePinCount':len(pins),'sourceUnchanged':stable,'normalProtectedFiles':len(before),'normalProtectedUnchanged':protection,'toolIdentitiesUnchanged':toolstable,'tools':tools,'normalArtifactsReplaced':False,'schemaApplied':'001..051 + inactive validated_schema.proposal.sql only in owned cluster','notRun':['RealIAM','NativeMain','HTTP','Browser','OSLogOrEgressCapture','Migration052Activation']}
    (out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print('Validated trace checkpoint: '+str((out/'report.json').relative_to(ROOT)))
    self.assertTrue(stable);self.assertTrue(protection);self.assertTrue(toolstable);self.assertTrue(complete,cleanup)
if __name__=='__main__':unittest.main(verbosity=2)
