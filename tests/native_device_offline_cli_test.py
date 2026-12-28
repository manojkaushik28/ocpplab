"""Dedicated native CLI→owned current Main/fresh51, development human fixtures only.

No service-token/real-IAM or keyring claim. Normal CLI/API/config are untouched.
CLI HTTP timeout stays5s; each Python-managed CLI process is bounded10s.
"""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,socket,subprocess,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tests'))
from mounted_device_offline_test import MountedLab,sanitized_bundle,BINARY
CLI=ROOT/'.local/device-offline-main/lab'
sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
@unittest.skipUnless(os.environ.get('EVLAB_NATIVE_DEVICE_OFFLINE_CLI')=='root-slot-approved','Dedicated native CLI/current Main/owned PG release required')
class NativeDeviceOfflineCLI(unittest.TestCase):
 def test_generic_call_original_key_and_viewer_boundaries(self):
  self.assertTrue(CLI.is_file());self.assertFalse(CLI.is_symlink());self.assertTrue(BINARY.is_file());self.assertFalse(BINARY.is_symlink());self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
  binary_hashes={'cli':sha(CLI),'api':sha(BINARY),'normalCLI':sha(ROOT/'.local/native/lab')}
  for binary in [CLI,BINARY]:self.assertEqual(json.loads(binary.with_suffix('.build.json').read_text())['binary_sha256'],sha(binary))
  names=['tests/native_device_offline_cli_test.py','tests/mounted_device_offline_test.py','scripts/workspace_lab.py','scripts/local_db.py','apps/cli/main.ts','apps/cli/input.ts','apps/cli/call.ts','apps/cli/output.ts','apps/cli/keyring.ts','packages/contracts/catalog.ts','packages/contracts/operation_limits.ts']+[str(p.relative_to(ROOT)) for p in sorted((ROOT/'apps/api/migrations').glob('*.sql'))]
  pins={p:sha(ROOT/p) for p in names};lab=MountedLab();observations=[];passed=False;failure=None;started=time.monotonic();groups=[];inputs=[];stage={'purpose':'BeforeDiscovery'};spec=importlib.util.spec_from_file_location('cli_owned_group',ROOT/'tests/fixtures/shared_worker_isolation/owned-group-v2.py');group=importlib.util.module_from_spec(spec);spec.loader.exec_module(group)
  def save(name,value):
   p=lab.output/name;p.write_text(json.dumps(value,indent=2)+'\n');p.chmod(0o600)
  # Copy and clear in child env only. Do not read a credential value or mutate
  # the parent environment, credential files, keychain or developer settings.
  env={k:v for k,v in os.environ.items() if not k.startswith(('LAB_','DYLD_')) and k not in ['NODE_OPTIONS','NODE_PATH','PYTHONPATH']};env.pop('EVLAB_TOKEN',None)
  for k in list(env):
   if k.startswith('EVLAB_'):env.pop(k)
  def run(args,purpose,exitcode=0,status=None,code=None):
   stage['purpose']=purpose
   self.assertEqual(sha(CLI),binary_hashes['cli']);self.assertEqual(sha(BINARY),binary_hashes['api']);child=None;out='';err='';one=time.monotonic()
   try:
    child=subprocess.Popen([str(CLI),*args],cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
    out,err=child.communicate(timeout=10)
   finally:
    if child:
     result=group.finish_owned_group(child);groups.append(result);self.assertTrue(result['gone'] and result['mainExited']);out,err=child.communicate(timeout=2)
   index=len(observations)+1
   for suffix,content in [('stdout',out),('stderr',err)]:p=lab.output/f'cli-{index:02d}.{suffix}';p.write_text(content);p.chmod(0o600)
   self.assertEqual(child.returncode,exitcode,purpose+': '+out+err)
   if exitcode==0:self.assertEqual(err,'');value=json.loads(out)
   else:
    self.assertEqual(out,'');value=json.loads(err);self.assertEqual(value['error']['status'],status)
    if code:self.assertEqual(value['error']['code'],code)
   observations.append({'purpose':purpose,'exit':child.returncode,'status':None if exitcode==0 else value['error']['status'],'code':None if exitcode==0 else value['error']['code'],'seconds':round(time.monotonic()-one,3),'groupGone':True})
   return value
  def call(operation,envelope,purpose,identity='engineer',status=None,code=None):
   p=lab.output/f'call-{len(inputs)+1:02d}.json';p.write_text(json.dumps(envelope,separators=(',',':')));p.chmod(0o600);inputs.append(p)
   return run(['call','--port',str(lab.port),'--workspace','pilot','--environment','local','--as',identity,'--operation',operation,'--file',str(p)],purpose,0 if status is None else 2,status,code)
  try:
   schema=run(['--schema'],'Schema113BeforeContextOrOSLookup');self.assertEqual(schema['revision'],'local-v1.29');self.assertEqual(len(schema['operations']),113);ops={x['id']:x for x in schema['operations']};self.assertEqual(ops['traceImports.delete']['method'],'DELETE');self.assertIn('If-Match',ops['traceImports.review']['headers']['properties'])
   help=run(['--help'],'HelpSelectedLimitsBeforeContextOrOSLookup');self.assertEqual(help['catalogRevision'],'local-v1.29');limits=help['inputs']['byteLimits'];self.assertEqual(limits['ordinaryRequest'],16384);self.assertEqual(limits['selectedRequests']['traceImports.create'],33554496);self.assertEqual(limits['selectedResponses']['traceImports.export'],16777216)
   lab.initialize();self.assertEqual(lab.sql('SELECT count(*) FROM evlab.schema_migrations;'),'51');self.assertIsNotNone(lab.process)
   bundle=sanitized_bundle();payload={'bundle':json.dumps(bundle,separators=(',',':'))};key=uuid.uuid4().hex;envelope={'body':payload,'idempotencyKey':key}
   record=call('traceImports.create',envelope,'EngineerCreateSanitized');self.assertEqual(record['state'],'Quarantined');rid=record['id']
   self.assertEqual(call('traceImports.create',envelope,'OriginalKeyReplay')['id'],rid)
   listed=call('traceImports.list',{},'EngineerList');self.assertEqual([x['id'] for x in listed['items']],[rid])
   self.assertEqual(call('traceImports.list',{},'ViewerQuarantineList','viewer')['items'],[])
   call('traceImports.get',{'id':rid},'ViewerQuarantineHidden','viewer',404,'NOT_FOUND')
   call('traceImports.create',{'body':payload,'idempotencyKey':uuid.uuid4().hex},'ViewerCreateDenied','viewer',403,'ACCESS_DENIED')
   call('traceImports.review',{'id':rid,'body':{'acknowledge':'EnvelopeAndCorrelationOnly'},'headers':{'If-Match':'"1"'}},'ViewerReviewDenied','viewer',403,'ACCESS_DENIED')
   reviewed=call('traceImports.review',{'id':rid,'body':{'acknowledge':'EnvelopeAndCorrelationOnly'},'headers':{'If-Match':'"1"'}},'EngineerReviewIfMatch');self.assertEqual((reviewed['state'],reviewed['revision']),('Reviewed',2))
   detail=call('traceImports.get',{'id':rid},'EngineerGet');self.assertEqual(json.loads(detail['bundle']),bundle)
   self.assertEqual(json.loads(call('traceImports.get',{'id':rid},'ViewerReviewedGet','viewer')['bundle']),bundle)
   call('traceImports.export',{'id':rid},'ViewerExportDenied','viewer',403,'ACCESS_DENIED')
   self.assertEqual(call('traceImports.export',{'id':rid},'EngineerExport'),bundle)
   call('traceImports.delete',{'id':rid,'headers':{'If-Match':'"2"'}},'ViewerDeleteDenied','viewer',403,'ACCESS_DENIED')
   call('traceImports.delete',{'id':rid,'headers':{'If-Match':'"1"'}},'StaleDeleteRevisionDenied','engineer',409,'REVISION_CONFLICT')
   deleted=call('traceImports.delete',{'id':rid,'headers':{'If-Match':'"2"'}},'EngineerDeleteIfMatch');self.assertEqual((deleted['evidenceState'],deleted['revision']),('Deleted',3))
   call('traceImports.get',{'id':rid},'DeletedGetUnavailable','engineer',410,'TRACE_IMPORT_DELETED')
   self.assertEqual(call('traceImports.create',envelope,'OriginalKeyAfterDeleteNeverRecreates')['id'],rid);self.assertEqual(lab.sql('SELECT count(*) FROM evlab.offline_trace_import_payloads;'),'0');self.assertEqual(lab.sql("SELECT count(*) FROM evlab.offline_trace_import_keys WHERE operation='traceImports.create';"),'1')
   passed=True
  except BaseException as error:failure=type(error).__name__;raise
  finally:
   cleanup_error=None;input_receipts=[];cleanup={}
   try:
    lab.close();lab.guard();pgstatus=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True,timeout=15).returncode
    cleanup['pgStatusBeforeRemoval']=pgstatus
    if lab.db.DATA.exists():
     self.assertEqual(pgstatus,3);self.assertFalse((lab.db.DATA/'postmaster.pid').exists());self.assertFalse(lab.db.DATA.is_symlink());self.assertTrue(lab.db.DATA.resolve().is_relative_to(lab.output.resolve()));shutil.rmtree(lab.db.DATA)
    else:self.assertIn(pgstatus,[3,4])
    with socket.socket() as sock:sock.settimeout(1);pgclosed=sock.connect_ex(('127.0.0.1',int(lab.db.PORT)))!=0
    with socket.socket() as sock:sock.settimeout(1);apiclosed=sock.connect_ex(('127.0.0.1',lab.port))!=0
    cleanup.update(dataRemoved=not lab.db.DATA.exists(),pgPortClosed=pgclosed,apiPortClosed=apiclosed,apiProcessGone=lab.process is None or lab.process.poll()is not None,cliGroupsGone=all(x['gone'] and x['mainExited'] for x in groups))
    self.assertTrue(all(cleanup[k] for k in ['dataRemoved','pgPortClosed','apiPortClosed','apiProcessGone','cliGroupsGone']))
    for q in inputs:
     self.assertEqual(q.stat().st_mode&0o777,0o600);input_receipts.append({'sha256':sha(q),'mode':'0600'});q.unlink()
   except BaseException as error:cleanup_error=type(error).__name__
   unchanged=all(sha(ROOT/q)==h for q,h in pins.items());binaries_unchanged=sha(CLI)==binary_hashes['cli'] and sha(BINARY)==binary_hashes['api'] and sha(ROOT/'.local/native/lab')==binary_hashes['normalCLI']
   save('native-offline-cli-report.json',{'passed':passed and cleanup_error is None and unchanged and binaries_unchanged,'failureClass':failure,'failedPurpose':None if passed else stage['purpose'],'cleanupFailureClass':cleanup_error,'seconds':round(time.monotonic()-started,3),'binaryHashes':binary_hashes,'sourcePins':pins,'sourcesUnchanged':unchanged,'observations':observations,'inputReceiptsRemoved':input_receipts,'ownedPGPort':int(lab.db.PORT),'ownedAPIPort':lab.port,'cleanup':cleanup,'binariesUnchanged':binaries_unchanged,'normalCLIUnchanged':sha(ROOT/'.local/native/lab')==binary_hashes['normalCLI'],'cliHTTPTimeoutMs':5000,'pythonCLIChildTimeoutSeconds':10,'scope':'Actual dedicated native CLI and native Main/fresh PostgreSQL51; --as development engineer/viewer only','notRun':['Service-token/real IAM','OS keyring or credential-file workflow','OS egress capture','Device four-control timing','Unsupported SDK credential methods']})
   if failure is None:self.assertIsNone(cleanup_error);self.assertTrue(unchanged);self.assertTrue(binaries_unchanged)
if __name__=='__main__':unittest.main(verbosity=2)
