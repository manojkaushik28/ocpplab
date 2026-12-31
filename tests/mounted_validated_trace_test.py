"""Actual dedicated native117/Main + fresh52 opt-in transient HTTP checkpoint.

Default denied/skipped. Bind only Root's NEW frozen binary/metadata/source receipt;
no prior113 artifact, Node backend, real identity stack or normal replacement.
"""
from pathlib import Path
import errno,hashlib,importlib.util,json,os,re,shutil,signal,socket,subprocess,time,unittest
ROOT=Path(__file__).resolve().parents[1]
BINARY=ROOT/'.local/validated-trace-main-v2/control-api'
BINARY_SHA256='1ec66b6c0a8cae2cef1748f3656b663b0e8ff4b58706ca0e15cbb2750edba293'
METADATA_SHA256='fb62652fc7c3d3d4f6d705d7df58f07521e8b9e3aafa0cfa730e63b1cf73c20b'
SOURCE_MANIFEST_SHA256='de9ba91bb7b67cebfef08e5caf4dcdd40d71ece388ccfdadd96fd1f53c269785'
MARKER='EVLAB_MOUNTED_VALIDATED_TRACE'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()

def module(name,path):
 spec=importlib.util.spec_from_file_location(name,path);value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value);return value

def artifacts():
 if 'PENDING'in (BINARY_SHA256,METADATA_SHA256,SOURCE_MANIFEST_SHA256):raise RuntimeError('FRESH_NATIVE_ARTIFACT_PINS_PENDING')
 metadata=BINARY.with_suffix('.build.json');source=BINARY.parent/'source-pins.json'
 for p,digest in [(BINARY,BINARY_SHA256),(metadata,METADATA_SHA256),(source,SOURCE_MANIFEST_SHA256)]:
  if not p.is_file()or p.is_symlink()or p.resolve()!=p or sha(p)!=digest:raise RuntimeError('EXACT_FRESH_NATIVE_ARTIFACT_REQUIRED')
 if json.loads(metadata.read_text())['binary_sha256']!=BINARY_SHA256:raise RuntimeError('EXACT_NATIVE_METADATA_BINDING_REQUIRED')
 manifest=json.loads(source.read_text())
 if manifest['format']!='validated-trace-main-source-inputs@1'or manifest['actualBundleInputs']!=348 or manifest['migrationCount']!=52:raise RuntimeError('NATIVE117_SOURCE_CLOSURE_REQUIRED')
 for name,digest in manifest['sourcePins'].items():
  p=ROOT/name
  if not p.is_file()or p.is_symlink()or p.resolve()!=p or sha(p)!=digest:raise RuntimeError('FROZEN_NATIVE_SOURCE_REQUIRED')
 return manifest

def protected():
 paths=[ROOT/n for n in ['.local/native/control-api','.local/native/lab','dist/site-manifest.json','.local/identity/app.json','.local/identity/providers.json','.local/identity/secrets.json','.local/identity/smtp.json','.local/identity/compose.env','.local/assistant/config.json','.local/assistant/native-qualification.json']]
 paths += [p for folder in ['runtime','artifacts']for p in (ROOT/'.local/ocpp201-runtime'/folder).rglob('*')if p.is_file()]
 return {str(p.relative_to(ROOT)):sha(p)for p in paths if p.is_file()}

@unittest.skipUnless(os.environ.get(MARKER)=='root-slot-approved','Root release + exact fresh native117 artifact required')
class MountedValidatedTrace(unittest.TestCase):
 def test_native117_fresh52_transient_validation_workflow(self):
  if sys_optimize():raise RuntimeError('ASSERTIONS_ENABLED_REQUIRED')
  manifest=artifacts() # Before WorkspaceLab/localDB/fixture constructors/imports.
  if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('ONE_GIB_FLOOR_REQUIRED')
  before=protected();self.assertGreaterEqual(len(before),164)
  fixtures=ROOT/'tests/fixtures/mounted_validated_trace'
  files=[Path(__file__).resolve(),*sorted(fixtures.glob('*.py')),ROOT/'scripts/workspace_lab.py',ROOT/'scripts/local_db.py',ROOT/'scripts/local_config.py',ROOT/'tests/fixtures/native_journal_iam_http/resources.py',ROOT/'tests/fixtures/offline_trace/qualification/owned-group-v2.py']
  fixture_pins={str(p.relative_to(ROOT)):sha(p)for p in files}
  migrations={p.name:sha(p)for p in sorted((ROOT/'apps/api/migrations').glob('*.sql'))};self.assertEqual(len(migrations),52)
  lab_module=module('mounted_validation_lab',fixtures/'owned_lab.py');scenarios=module('mounted_validation_scenarios',fixtures/'scenarios.py')
  started=time.monotonic();lab=None;stage=['OwnedSetup'];observed=None;failure=None;cleanup={};partial={'checks':[],'requests':[]}
  def live():
   if time.monotonic()-started>180:raise TimeoutError('MOUNTED_VALIDATION_BODY_DEADLINE')
   if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('ONE_GIB_FLOOR_REQUIRED')
   if sha(BINARY)!=BINARY_SHA256:raise RuntimeError('FROZEN_NATIVE_BINARY_REQUIRED')
  def deadline(*_):raise TimeoutError('MOUNTED_VALIDATION_BODY_DEADLINE')
  def record(checks,requests):
   partial['checks']=list(checks);partial['requests']=list(requests)
   (lab.output/'mounted-validated-progress.json').write_text(json.dumps(partial,indent=2)+'\n')
  previous=signal.signal(signal.SIGALRM,deadline);signal.setitimer(signal.ITIMER_REAL,180)
  try:
   lab=lab_module.create(ROOT,BINARY,live);lab.initialize()
   observed=scenarios.run(lab,live,record,stage);self.assertEqual(observed['caseCount'],13);stage[0]='Completed'
  except BaseException as error:
   failure={'stage':stage[0],'code':type(error).__name__};raise
  finally:
   signal.setitimer(signal.ITIMER_REAL,0);signal.signal(signal.SIGALRM,previous)
   if lab:
    try:
     # Only this fixture's tracked new-session children are ever signalled.
     lab.close();results=list(lab.group_results.values());cleanup['nativeGroupsGone']=len(results)==len(lab.children)and all(r['gone']and r['mainExited']for r in results);cleanup['groups']=results
     status=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True,timeout=10).returncode;cleanup['pgStatusBeforeDelete']=status
     if status==3 and not(lab.db.DATA/'postmaster.pid').exists()and not lab.db.DATA.is_symlink()and lab.db.DATA.resolve().is_relative_to(lab.output.resolve()):shutil.rmtree(lab.db.DATA)
     cleanup['dataRemoved']=not lab.db.DATA.exists();cleanup['socketRemoved']=not lab.socket.exists()
     for label,port in [('pg',int(lab.db.PORT)),('api',lab.port)]:
      with socket.socket()as s:s.settimeout(.3);cleanup[label+'PortClosed']=s.connect_ex(('127.0.0.1',port))==errno.ECONNREFUSED
     cleanup['ownedAbsentConfigs']=all(not(lab.output/name).exists()for name in ['absent-identity.json','absent-assistant.json','absent-enquiry.json','absent-webhook.json'])
    except BaseException as error:cleanup['failureClass']=type(error).__name__
    sources=all((ROOT/name).is_file()and sha(ROOT/name)==digest for name,digest in fixture_pins.items());normal=before==protected();source_manifest_stable=all((ROOT/name).is_file()and sha(ROOT/name)==digest for name,digest in manifest['sourcePins'].items());artifacts_stable=sha(BINARY)==BINARY_SHA256 and sha(BINARY.with_suffix('.build.json'))==METADATA_SHA256 and sha(BINARY.parent/'source-pins.json')==SOURCE_MANIFEST_SHA256
    report={'status':'Passed'if observed and not failure and all(v is True for k,v in cleanup.items()if k not in {'pgStatusBeforeDelete','groups'})and normal and sources and source_manifest_stable and artifacts_stable else'Failed','failure':failure,'observed':observed,'partial':partial,'cleanup':cleanup,'seconds':round(time.monotonic()-started,3),'binarySha256':BINARY_SHA256,'metadataSha256':METADATA_SHA256,'sourceManifestSha256':SOURCE_MANIFEST_SHA256,'compiledSourceCount':len(manifest['sourcePins']),'compiledSourcesUnchanged':source_manifest_stable,'fixturePins':fixture_pins,'fixtureSourcesUnchanged':sources,'migrations':migrations,'normalProtectedCount':len(before),'normalProtectedUnchanged':normal,'nativeArtifactsUnchanged':artifacts_stable,'normalArtifactsReplaced':False,'scope':'ActualFrozenNativeMain117/Fresh52HTTPWithDevelopmentCurrentMembershipExportSQL','notRun':['RealIAM','NativeDeviceFourActions','Browser','OSWideLogsOrEgress','FullReleaseAcceptance']}
    (lab.output/'mounted-validated-report.json').write_text(json.dumps(report,indent=2)+'\n');print('Mounted validated trace checkpoint: '+str((lab.output/'mounted-validated-report.json').relative_to(ROOT)))
    self.assertTrue(cleanup.get('nativeGroupsGone'));self.assertEqual(cleanup.get('pgStatusBeforeDelete'),3);self.assertTrue(cleanup.get('dataRemoved'));self.assertTrue(cleanup.get('pgPortClosed'));self.assertTrue(cleanup.get('apiPortClosed'));self.assertTrue(normal);self.assertTrue(sources);self.assertTrue(source_manifest_stable);self.assertTrue(artifacts_stable)

def sys_optimize():
 import sys
 return sys.flags.optimize
if __name__=='__main__':unittest.main(verbosity=2)
