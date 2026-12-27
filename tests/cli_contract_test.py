"""Actual native CLI discovery/input/output/gate checks in an owned cluster."""
from pathlib import Path
import json,os,subprocess,sys,tempfile,time,unittest,uuid,xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
BINARY=ROOT/'.local/native/lab'
class NativeCliContract(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.root='/v1/workspaces/pilot/environments/local';cls.prefix='cli038-'+uuid.uuid4().hex[:12]
 def cli(self,*args,input=None,fixture=True,env=None,timeout=12):
  clean={k:v for k,v in os.environ.items() if k not in ['EVLAB_TOKEN','EVLAB_KEYCHAIN_PATH','EVLAB_WORKSPACE_ID','EVLAB_ENVIRONMENT_ID']};clean.update(env or {})
  return subprocess.run([str(BINARY),*args,*(['--port',str(self.lab.port),'--as','engineer'] if fixture else [])],input=input,cwd=ROOT,env=clean,capture_output=True,text=not isinstance(input,bytes),timeout=timeout)
 def test_01_discovery_requires_no_credentials_and_rejects_hidden_flags(self):
  env={'EVLAB_TOKEN':'','EVLAB_KEYCHAIN_PATH':'/owned-no-such-keychain'}
  result=self.cli('--schema',fixture=False,env=env);self.assertEqual(result.returncode,0);self.assertEqual(json.loads(result.stdout),json.loads((ROOT/'packages/clients/operations.json').read_text()))
  for args in [('--help','--output','human'),('runs','watch','--help','--output','human')]:
   result=self.cli(*args,fixture=False,env=env);self.assertEqual(result.returncode,0,result.stderr);self.assertIn('watch',result.stdout)
  for args in [('--schema','--output','human'),('--help','--port','8792'),('--help','--output','json','--output','human'),('--schema','--help'),('--help','--output','yaml')]:
   result=self.cli(*args,fixture=False,env=env);self.assertEqual(result.returncode,2);self.assertEqual(result.stdout,'')
 def test_02_file_and_stdin_alias_replay_preserves_one_original_key(self):
  body={'identity':self.prefix+'-stdin','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'};key=self.prefix+'-stdin'
  result=self.cli('stations','create','--file','-','--key',key,input=json.dumps(body));self.assertEqual(result.returncode,0,result.stderr);station=json.loads(result.stdout)
  with tempfile.TemporaryDirectory(dir=self.lab.output) as temp:
   source=Path(temp)/'input.json';source.write_text(json.dumps(body));replay=self.cli('stations','create','--file',str(source),'--key',key);self.assertEqual(replay.returncode,0,replay.stderr);self.assertEqual(json.loads(replay.stdout)['id'],station['id'])
  self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.stations WHERE identity='"+body['identity']+"';"),'1')
  body['identity']+='-changed';conflict=self.cli('stations','create','--file','-','--key',key,input=json.dumps(body));self.assertEqual(conflict.returncode,2);error=json.loads(conflict.stderr)['error'];self.assertEqual(error['code'],'IDEMPOTENCY_CONFLICT');self.assertTrue(error['requestId']);self.assertEqual(error['status'],409)
 def test_03_bad_stdin_fails_before_authentication_or_dispatch(self):
  fixtures=[(b'', 'INPUT_JSON'),(b'{}{}','INPUT_JSON'),(b'{','INPUT_JSON'),(b' '*16385,'INPUT_LIMIT'),(b'{"x":"\xff"}','INPUT_ENCODING')]
  for value,code in fixtures:
   result=self.cli('stations','create','--workspace','pilot','--environment','local','--port','65123','--file','-','--key','unchanged',input=value,fixture=False,env={'EVLAB_KEYCHAIN_PATH':'/owned-no-such-keychain'});self.assertEqual(result.returncode,2);self.assertEqual(json.loads(result.stderr)['error']['code'],code)
 def test_04_regular_file_only_and_bounded_eof(self):
  with tempfile.TemporaryDirectory(dir=self.lab.output) as temp:
   root=Path(temp);source=root/'input.json';source.write_text('{}');link=root/'link.json';link.symlink_to(source);fifo=root/'fifo';os.mkfifo(fifo)
   for path in [root,link,fifo,root/'absent']:
    result=self.cli('call','--operation','environment.get','--file',str(path));self.assertEqual(result.returncode,2);self.assertEqual(json.loads(result.stderr)['error']['code'],'INPUT_FILE')
  env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};process=subprocess.Popen([str(BINARY),'call','--operation','environment.get','--file','-','--as','viewer','--port','65123'],cwd=ROOT,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  try:
   process.stdin.write('{}');process.stdin.flush();start=time.monotonic();process.wait(timeout=8);self.assertEqual(process.returncode,2);self.assertLess(time.monotonic()-start,6.5);self.assertEqual(json.loads(process.stderr.read())['error']['code'],'INPUT_TIMEOUT');self.assertEqual(process.stdout.read(),'')
  finally:
   if process.poll() is None:process.kill();process.wait(timeout=2)
   for stream in [process.stdin,process.stdout,process.stderr]:stream.close()
 def test_05_generic_contract_errors_precede_auth_and_input_is_not_echoed(self):
  cases=[('absent',{},'INPUT_OPERATION'),('stations.get',{'id':'../bad'},'INPUT_ID'),('environment.get',{'id':'unused'},'INPUT_CONTRACT'),('environment.get',{'body':{}},'INPUT_BODY'),('stations.list',{'query':{'unknown':'value'}},'INPUT_QUERY'),('stations.list',{'query':{'limit':4}},'INPUT_QUERY'),('models.create',{'idempotencyKey':'unchanged','body':{'name':'original-secret-input'}},'INPUT_BODY'),('stations.create',{'body':{}},'VALIDATION_FAILED'),('stations.list',{'secret':'original-secret-input'},'INPUT_CONTRACT')]
  for operation,body,code in cases:
   result=self.cli('call','--operation',operation,'--file','-','--workspace','pilot','--environment','local','--port','65123',input=json.dumps(body),fixture=False,env={'EVLAB_KEYCHAIN_PATH':'/owned-no-such-keychain'});self.assertEqual(result.returncode,2);self.assertEqual(json.loads(result.stderr)['error']['code'],code);self.assertNotIn('original-secret-input',result.stderr)
 def test_06_human_and_json_reads_have_same_scoped_result(self):
  machine=self.cli('context');human=self.cli('context','--output','human');self.assertEqual(machine.returncode,0);self.assertEqual(human.returncode,0,human.stderr)
  result=json.loads(machine.stdout)
  for field in ['workspaceId','environmentId','role']:self.assertIn(field+': '+str(result[field]),human.stdout)
  generic=self.cli('call','--operation','environment.get','--output','json');self.assertEqual(json.loads(generic.stdout),result)
  denied=self.cli('stations','get','--id','absent','--output','human');self.assertEqual(denied.returncode,2);self.assertEqual(denied.stdout,'');self.assertIn('NOT_FOUND',denied.stderr);self.assertIn('requestId:',denied.stderr)
 def test_07_generic_offline_input_supports_approved_api_body_bound(self):
  payload={'body':{'frame':[2,'owned-038','Heartbeat',{'oversize-field':'x'*20000}]}}
  result=self.cli('call','--operation','protocol.validate','--file','-',input=json.dumps(payload));self.assertEqual(result.returncode,0,result.stderr);self.assertFalse(json.loads(result.stdout)['valid'])
  payload['body']['frame'][3]['oversize-field']='x'*67000
  result=self.cli('call','--operation','protocol.validate','--file','-',input=json.dumps(payload));self.assertEqual(result.returncode,2);self.assertEqual(json.loads(result.stderr)['error']['code'],'INPUT_LIMIT')
 def station(self,suffix):
  response=self.lab.request('POST',self.root+'/stations',{'identity':self.prefix+suffix,'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},key=self.prefix+suffix);self.assertEqual(response[0],201);return response[2]['id']
 def admit_run(self,suffix,suite='local-charge@1',wait=True,human=False):
  return self.cli('runs','create','--file','-','--key',self.prefix+suffix,*(['--wait','--timeout','10'] if wait else []),*(['--output','human'] if human else []),input=json.dumps({'stationId':self.station(suffix),'suiteRevisionId':suite,'seed':38}),timeout=18)
 def test_08_verified_pass_and_failed_gate_have_stable_exits_in_both_modes(self):
  passed=self.admit_run('-passed');self.assertEqual(passed.returncode,0,passed.stderr);run=json.loads(passed.stdout);self.assertEqual(run['verification']['gate'],'Passed')
  human=self.cli('runs','watch','--id',run['id'],'--timeout','2','--output','human');self.assertEqual(human.returncode,0,human.stderr);self.assertIn('gate: Passed',human.stdout);self.assertIn('cleanup: Complete',human.stdout)
  suite=self.lab.request('POST',self.root+'/suites',{'name':self.prefix+'-fail','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':10},{'kind':'assert-energy','value':11},{'kind':'local-stop'}]},key=self.prefix+'-fail-suite');self.assertEqual(suite[0],201,suite[2])
  failed=self.admit_run('-failed',suite[2]['revisionId']);self.assertEqual(failed.returncode,1,failed.stderr);run=json.loads(failed.stdout);human=self.cli('runs','watch','--id',run['id'],'--timeout','2','--output','human');self.assertEqual(human.returncode,1);self.assertIn('gate: Blocked',human.stdout);self.assertIn('EXECUTION_NOT_PASSED',human.stdout)
  export=self.cli('call','--operation','runs.report','--file','-','--output','human',input=json.dumps({'id':run['id'],'query':{'format':'junit'}}));self.assertEqual(export.returncode,0,export.stderr);ET.fromstring(export.stdout)
 def test_09_incomplete_capture_cannot_pass_in_human_mode(self):
  passed=self.admit_run('-gap');self.assertEqual(passed.returncode,0,passed.stderr);run=json.loads(passed.stdout)
  self.lab.sql("DELETE FROM evlab.frames WHERE run_id='"+run['id']+"' AND sequence=(SELECT min(sequence) FROM evlab.frames WHERE run_id='"+run['id']+"');")
  machine=self.cli('runs','watch','--id',run['id'],'--timeout','2');human=self.cli('runs','watch','--id',run['id'],'--timeout','2','--output','human');self.assertEqual(machine.returncode,1);self.assertEqual(human.returncode,1);self.assertEqual(json.loads(machine.stdout)['verification']['gate'],'Blocked');self.assertIn('CAPTURE_NOT_COMPLETE',human.stdout)
 def test_10_timeout_does_not_cancel_and_explicit_cancel_remains_required(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
  try:
   queued=self.admit_run('-queued',wait=False);self.assertEqual(queued.returncode,0,queued.stderr);run=json.loads(queued.stdout);timeout=self.cli('runs','watch','--id',run['id'],'--timeout','1','--output','human');self.assertEqual(timeout.returncode,2);self.assertIn('WATCH_TIMEOUT',timeout.stderr)
   self.assertEqual(self.lab.request('GET',self.root+'/runs/'+run['id'])[2]['state'],'Queued');cancel=self.cli('runs','cancel','--id',run['id']);self.assertEqual(cancel.returncode,0,cancel.stderr);self.assertEqual(json.loads(cancel.stdout)['state'],'Cancelled')
  finally:self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def test_11_terminal_output_neutralizes_controls_and_never_prints_service_credentials(self):
  secret='evlab_'+'a'*64
  result=self.cli('call','--operation','models.create','--file','-','--output','human',input=json.dumps({'body':{'name':'owned\u001b[31m'+secret,'kind':'AC','maxPowerKw':7,'connectorType':'Type2'},'idempotencyKey':self.prefix+'-neutral'}));self.assertEqual(result.returncode,0,result.stderr);self.assertNotIn('\x1b',result.stdout);self.assertNotIn(secret,result.stdout);self.assertIn('[credential redacted]',result.stdout)
 def test_12_explicit_empty_ci_token_does_not_fall_back_to_fixture_or_keyring(self):
  result=self.cli('context','--workspace','pilot','--environment','local','--port',str(self.lab.port),fixture=False,env={'EVLAB_TOKEN':'','EVLAB_KEYCHAIN_PATH':'/owned-no-such-keychain'});self.assertEqual(result.returncode,2);self.assertEqual(json.loads(result.stderr)['error']['code'],'CLIENT_CONFIG')
if __name__=='__main__':unittest.main(verbosity=2)
