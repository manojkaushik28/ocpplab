"""Native CI/schedule fault qualification: owned PG cluster and real temporary OIDC users."""
import http.client,json,os,select,socket,subprocess,sys,time,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timezone
from pathlib import Path
import identity_integration as identity_support
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));sys.path.insert(0,str(ROOT/'packages/clients/python'))
from workspace_lab import WorkspaceLab,free_port
from evcharginglab import Client
identity_setup=identity_support.identity_setup
class CiSchedule(unittest.TestCase):
 for name in ['api','fixture','login','otp']:locals()[name]=identity_support.IdentityTests.__dict__[name]
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.runner_enabled=False;cls.lab.initialize();cls.lab.stop_api();cls.port=free_port();cls.origin=f'http://127.0.0.1:{cls.port}';cls.process=None
  cls.admin=identity_setup.admin_token();cls.users=[];cls.realm='/admin/realms/'+identity_setup.REALM;cls.issuer=identity_setup.BASE+'/realms/'+identity_setup.REALM
  cls.addClassCleanup(cls.cleanup);cls.start()
 @classmethod
 def cleanup(cls):
  if cls.process and cls.process.poll() is None:cls.process.terminate();cls.process.wait(timeout=5)
  for user in cls.users:identity_setup.http(cls.realm+'/users/'+user,'DELETE',token=identity_setup.admin_token())
 @classmethod
 def environment(cls):
  return dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='keycloak',LAB_DB_NAME='ev_charging_lab_test',LAB_DB_PORT=cls.lab.db.PORT,LAB_DB_USER='lab',LAB_API_PORT=str(cls.port),LAB_PREVIEW_ORIGIN=cls.origin,LAB_RUNNER='on' if getattr(cls,'runner_enabled',False) else 'off',LAB_SCHEDULER='off',LAB_RETENTION='off',LAB_ASSISTANT_RUNNER='off',LAB_ENQUIRY_CONFIG=str(cls.lab.output/'no-enquiry.json'),LAB_OWNED_DB_DIRECTORY=str(cls.lab.db.DATA.resolve()))
 @classmethod
 def start(cls):
  cls.process=subprocess.Popen([str(ROOT/'.local/native/control-api')],cwd=ROOT,env=cls.environment(),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
  for _ in range(100):
   try:
    if cls.api('GET','/health/ready')[1]['ready']:return
   except OSError:pass
   if cls.process.poll() is not None:raise RuntimeError('Owned CI API exited.')
   time.sleep(.05)
  raise RuntimeError('Owned CI API readiness failed.')
 def checked(self,method,path,token=None,value=None,status=200,key=None):
  actual,body=self.api(method,path,token,value,key);self.assertEqual(actual,status,'Unexpected status from owned CI fixture');return body
 def setUp(self):
  self.owner=self.fixture();self.human=self.login(self.owner,'2')['access_token']
  org=self.checked('POST','/v1/organizations',self.human,{'organizationName':'Owned CI qualification','workspaceName':'Disposable schedule fixture','entityType':'company','country':'IN'},201,str(uuid.uuid4()));self.workspace=org['workspaceId'];self.base=f'/v1/workspaces/{self.workspace}/environments/local'
  self.station=self.checked('POST',self.base+'/stations',self.human,{'identity':'CI-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201,str(uuid.uuid4()))
  self.grant=self.credential();self.input={'stationId':self.station['id'],'suiteRevisionId':'local-charge@1','seed':39,'trigger':{'kind':'ci','provider':'generic','pipelineId':'owned-local','executionId':uuid.uuid4().hex,'commitSha':'a'*40}}
 def tearDown(self):
  self.lab.sql("UPDATE evlab.schedules SET enabled=false WHERE workspace_id='"+self.workspace+"';")
  for run in self.checked('GET',self.base+'/runs',self.human)['items']:
   if run['state'] in ['Queued','Running']:self.checked('POST',self.base+'/runs/'+run['id']+'/cancel',self.human,{})
 def credential(self,scopes=None):return self.checked('POST',self.base+'/credentials',self.human,{'name':'Owned CI service','scopes':scopes or ['read','write','export'],'expiresAt':datetime.fromtimestamp(time.time()+3600,timezone.utc).isoformat()},201)
 def submit(self,input=None,key=None,token=None):return self.checked('POST',self.base+'/runs',token or self.grant['token'],input or self.input,202,key or str(uuid.uuid4()))
 def counts(self):
  return json.loads(self.lab.sql("SELECT json_build_object('runs',(SELECT count(*) FROM evlab.runs WHERE workspace_id='"+self.workspace+"'),'audits',(SELECT count(*) FROM evlab.audit WHERE workspace_id='"+self.workspace+"' AND action='run.created'),'ci',(SELECT count(*) FROM evlab.ci_triggers WHERE workspace_id='"+self.workspace+"'));"))
 def poll(self,read,ready,message,seconds=8):
  until=time.monotonic()+seconds
  while time.monotonic()<until:
   value=read()
   if ready(value):return value
   time.sleep(.04)
  self.fail(message)
 def test_01_ci_input_is_strict_and_requires_current_service_authority(self):
  self.checked('POST',self.base+'/runs',self.human,self.input,403,str(uuid.uuid4()))
  for change in [{'kind':'schedule'},{'commitSha':'bad'},{'pipelineId':'https://example.test'},{'secret':'not-permitted'},{'executionId':'evlab_'+'b'*64}]:
   body={**self.input,'trigger':{**self.input['trigger'],**change}};self.checked('POST',self.base+'/runs',self.grant['token'],body,400,str(uuid.uuid4()))
  read=self.credential(['read']);self.checked('POST',self.base+'/runs',read['token'],self.input,403,str(uuid.uuid4()))
  self.assertEqual(self.counts(),{'runs':0,'audits':0,'ci':0})
 def test_02_duplicate_ci_identity_and_different_request_keys_have_one_admission(self):
  with ThreadPoolExecutor(max_workers=6) as pool:results=list(pool.map(lambda _:self.api('POST',self.base+'/runs',self.grant['token'],self.input,str(uuid.uuid4())),range(6)))
  self.assertEqual([r[0] for r in results],[202]*6);self.assertEqual(len({r[1]['id'] for r in results}),1);self.assertEqual(self.counts(),{'runs':1,'audits':1,'ci':1})
  result=self.checked('GET',self.base+'/runs/'+results[0][1]['id'],self.grant['token']);self.assertEqual(result['trigger']['provenance'],'caller-supplied');self.assertEqual(result['snapshot']['trigger']['commitSha'],'a'*40)
  self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.run_reservations WHERE workspace_id='"+self.workspace+"';"),'1')
 def test_03_conflicting_commit_input_and_original_key_do_not_create_another_run(self):
  key=str(uuid.uuid4());first=self.submit(key=key)
  for change in [{'seed':40},{'trigger':{**self.input['trigger'],'commitSha':'b'*40}},{'trigger':{**self.input['trigger'],'pipelineId':'owned-local','commitSha':'a'*64}}]:
   status,body=self.api('POST',self.base+'/runs',self.grant['token'],{**self.input,**change},str(uuid.uuid4()));self.assertEqual(status,409);self.assertEqual(body['error']['code'],'CI_TRIGGER_CONFLICT')
  status,body=self.api('POST',self.base+'/runs',self.grant['token'],{**self.input,'seed':40},key);self.assertEqual(status,409);self.assertEqual(body['error']['code'],'IDEMPOTENCY_CONFLICT');self.assertEqual(self.submit()['id'],first['id']);self.assertEqual(self.counts()['runs'],1)
 def test_04_lost_response_restart_and_expired_key_preserve_original_ci_identity(self):
  raw=json.dumps(self.input).encode();key=str(uuid.uuid4());connection=socket.create_connection(('127.0.0.1',self.port),timeout=5)
  request=(f'POST {self.base}/runs HTTP/1.1\r\nHost: 127.0.0.1:{self.port}\r\nOrigin: {self.origin}\r\nAuthorization: Bearer '+self.grant['token']+f'\r\nContent-Type: application/json\r\nIdempotency-Key: {key}\r\nContent-Length: {len(raw)}\r\nConnection: close\r\n\r\n').encode()+raw;connection.sendall(request);connection.close()
  first=self.poll(lambda:self.lab.sql("SELECT run_id FROM evlab.ci_triggers WHERE workspace_id='"+self.workspace+"';"),bool,'Lost-response CI admission was not retained')
  cls=type(self);cls.process.terminate();cls.process.wait(timeout=5);cls.start();self.assertEqual(self.submit()['id'],first)
  self.lab.sql("UPDATE evlab.idempotency SET created_at=now()-INTERVAL '25 hours' WHERE workspace_id='"+self.workspace+"' AND key='"+key+"';")
  self.checked('POST',self.base+'/runs',self.grant['token'],self.input,409,key);self.assertEqual(self.submit()['id'],first);self.assertEqual(self.counts()['runs'],1)
 def test_05_foreign_scope_and_revoked_or_narrow_grant_do_not_replay(self):
  first=self.submit();other=self.fixture();token=self.login(other,'2')['access_token'];self.checked('GET',self.base+'/runs/'+first['id'],token,status=404)
  self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='[\"stations.list\"]'::jsonb WHERE id='"+self.grant['id']+"';")
  self.checked('POST',self.base+'/runs',self.grant['token'],self.input,403,str(uuid.uuid4()));self.checked('POST',self.base+'/credentials/'+self.grant['id']+'/revoke',self.human,{})
  self.checked('POST',self.base+'/runs',self.grant['token'],self.input,401,str(uuid.uuid4()));self.assertEqual(self.counts()['runs'],1)
 def test_06_python_typescript_and_native_cli_share_the_same_ci_identity(self):
  client=Client(base_url=self.origin,token=self.grant['token'],workspace_id=self.workspace,environment_id='local');first=client.runs.create(self.input,idempotency_key=str(uuid.uuid4()))
  env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env['EVLAB_TOKEN']=self.grant['token']
  result=subprocess.run([str(ROOT/'.local/native/lab'),'runs','create','--port',str(self.port),'--workspace',self.workspace,'--environment','local','--file','-','--key',str(uuid.uuid4())],input=json.dumps(self.input),cwd=ROOT,env=env,capture_output=True,text=True,timeout=10);self.assertEqual(result.returncode,0,'Native CI admission failed');self.assertEqual(json.loads(result.stdout)['id'],first['id']);self.assertNotIn(self.grant['token'],result.stdout+result.stderr)
  script="import {Client} from './.local/clients-js/index.js';const c=JSON.parse(process.env.OWNED_CI_INPUT);const client=new Client(c.config);const run=await client.runs.create(c.input,c.key);console.log(JSON.stringify({id:run.id,trigger:run.trigger}));"
  result=subprocess.run(['node','--input-type=module','-e',script],cwd=ROOT,env=dict(os.environ,OWNED_CI_INPUT=json.dumps({'config':{'baseUrl':self.origin,'token':self.grant['token'],'workspaceId':self.workspace,'environmentId':'local'},'input':self.input,'key':str(uuid.uuid4())})),capture_output=True,text=True,timeout=10);self.assertEqual(result.returncode,0,'TypeScript CI admission failed');self.assertEqual(json.loads(result.stdout)['id'],first['id']);self.assertNotIn(self.grant['token'],result.stdout+result.stderr);self.assertEqual(self.counts(),{'runs':1,'audits':1,'ci':1})
 def schedule(self):
  return self.checked('POST',self.base+'/schedules',self.human,{'name':'Owned recovery schedule','stationId':self.station['id'],'suiteRevisionId':'local-charge@1','seed':39,'credentialId':self.grant['id'],'intervalSeconds':60},201,str(uuid.uuid4()))
 def due(self,schedule,ago=1):self.lab.sql("UPDATE evlab.schedules SET next_at=clock_timestamp()-INTERVAL '"+str(ago)+" seconds' WHERE workspace_id='"+self.workspace+"' AND id='"+schedule['id']+"';")
 def probe(self,mode,row=None):
  args=[str(ROOT/'.local/dev039/schedule-tick'),mode]
  if row is not None:
   path=self.lab.output/'claimed-tick.json';path.write_text(json.dumps(row));args.append(str(path))
  result=subprocess.run(args,cwd=ROOT,env=self.environment(),capture_output=True,text=True,timeout=12);self.assertEqual(result.returncode,0,'Owned native schedule probe failed');return json.loads(result.stdout)
 def tick(self,schedule):return next(t for t in self.checked('GET',self.base+'/schedules',self.human)['ticks'] if t['scheduleId']==schedule['id'])
 def expire(self,schedule):self.lab.sql("UPDATE evlab.schedules SET lease_until=clock_timestamp()-INTERVAL '1 second' WHERE workspace_id='"+self.workspace+"' AND id='"+schedule['id']+"';")
 def test_07_missed_intervals_admit_one_tick_without_a_catchup_burst(self):
  schedule=self.schedule();self.due(schedule,600);row=self.probe('claim')['row'];self.assertEqual(row['id'],schedule['id']);self.probe('dispatch',row)
  tick=self.tick(schedule);self.assertEqual(tick['state'],'Admitted');self.assertTrue(tick['runId']);self.assertEqual(self.counts()['runs'],1);self.assertIsNone(self.probe('claim')['row'])
  run=self.checked('GET',self.base+'/runs/'+tick['runId'],self.human);self.assertEqual(run['trigger']['kind'],'schedule');self.assertEqual(run['trigger']['scheduleId'],schedule['id']);self.assertEqual(datetime.fromisoformat(run['trigger']['tickAt'].replace('Z','+00:00')),datetime.fromisoformat(tick['tickAt'].replace('Z','+00:00')))
  self.assertEqual(self.lab.sql("SELECT (next_at>clock_timestamp())::text FROM evlab.schedules WHERE id='"+schedule['id']+"';"),'true')
 def test_08_overlap_and_disabled_schedule_do_not_admit_new_work(self):
  schedule=self.schedule();self.due(schedule,600);self.probe('dispatch',self.probe('claim')['row']);self.due(schedule);row=self.probe('claim')['row'];self.probe('dispatch',row)
  history=self.checked('GET',self.base+'/schedules',self.human);self.assertTrue(any(t['state']=='Skipped' and t['reason']=='SCHEDULE_OVERLAP' for t in history['ticks']));self.assertEqual(self.counts()['runs'],1)
  self.due(schedule);row=self.probe('claim')['row'];current=next(s for s in history['items'] if s['id']==schedule['id']);self.checked('PATCH',self.base+'/schedules/'+schedule['id'],self.human,{'enabled':False,'revision':current['revision']});self.probe('dispatch',row);self.assertEqual(self.counts()['runs'],1)
 def test_09_competing_claims_dispatches_and_stale_fences_admit_once(self):
  schedule=self.schedule();self.due(schedule)
  with ThreadPoolExecutor(max_workers=2) as pool:claimed=list(pool.map(lambda _:self.probe('claim')['row'],range(2)))
  rows=[r for r in claimed if r];self.assertEqual(len(rows),1);stale=rows[0];self.expire(schedule);current=self.probe('claim')['row'];self.assertNotEqual(stale['fence'],current['fence']);self.probe('dispatch',stale);self.assertEqual(self.counts()['runs'],0)
  path=self.lab.output/'claimed-tick.json';path.write_text(json.dumps(current));command=[str(ROOT/'.local/dev039/schedule-tick'),'dispatch',str(path)]
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda _:subprocess.run(command,cwd=ROOT,env=self.environment(),capture_output=True,text=True,timeout=12),range(2)))
  self.assertTrue(all(r.returncode==0 for r in results));self.assertEqual(self.counts()['runs'],1);self.assertEqual(self.counts()['audits'],1);self.assertTrue(self.tick(schedule)['runId'])
 def stop_probe(self,process):
  if process.poll() is None:process.kill()
  process.wait(timeout=5)
  for stream in [process.stdout,process.stderr]:
   if stream:stream.close()
 def test_10_killed_claimant_reuses_original_tick_after_lease_expiry(self):
  schedule=self.schedule();self.due(schedule);process=subprocess.Popen([str(ROOT/'.local/dev039/schedule-tick'),'claim-wait'],cwd=ROOT,env=self.environment(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);self.addCleanup(self.stop_probe,process)
  self.assertTrue(select.select([process.stdout],[],[],8)[0]);row=json.loads(process.stdout.readline())['row'];process.kill();process.wait(timeout=5);self.assertEqual(process.returncode,-9);self.expire(schedule);recovered=self.probe('claim')['row'];self.assertEqual(recovered['current_tick_at'],row['current_tick_at']);self.assertNotEqual(recovered['fence'],row['fence']);self.probe('dispatch',recovered);self.assertEqual(self.counts()['runs'],1)
 def test_11_committed_link_survives_finalizer_kill_and_revocation(self):
  schedule=self.schedule();self.due(schedule);row=self.probe('claim')['row'];self.lab.sql("CREATE FUNCTION evlab.owned_pause_final() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.fence IS NULL AND OLD.id='"+schedule['id']+"' THEN PERFORM pg_sleep(3); END IF; RETURN NEW; END $$; CREATE TRIGGER owned_pause_final BEFORE UPDATE ON evlab.schedules FOR EACH ROW EXECUTE FUNCTION evlab.owned_pause_final();")
  path=self.lab.output/'claimed-tick.json';path.write_text(json.dumps(row));process=subprocess.Popen([str(ROOT/'.local/dev039/schedule-tick'),'dispatch',str(path)],cwd=ROOT,env=self.environment(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);self.addCleanup(self.stop_probe,process)
  original=self.poll(lambda:self.lab.sql("SELECT run_id FROM evlab.schedule_ticks WHERE schedule_id='"+schedule['id']+"';"),bool,'Atomic tick linkage missing before finalization');process.kill();process.wait(timeout=5)
  self.lab.sql('DROP TRIGGER owned_pause_final ON evlab.schedules; DROP FUNCTION evlab.owned_pause_final();');self.assertEqual(self.counts()['runs'],1)
  self.checked('POST',self.base+'/credentials/'+self.grant['id']+'/revoke',self.human,{});self.expire(schedule);recovered=self.probe('claim')['row'];self.probe('dispatch',recovered);tick=self.tick(schedule);self.assertEqual((tick['state'],tick['runId']),('Admitted',original));self.assertEqual(self.counts()['runs'],1)
  history=self.checked('GET',self.base+'/schedules',self.human);self.assertFalse(next(s for s in history['items'] if s['id']==schedule['id'])['enabled'])
 def test_12_tick_link_storage_failure_rolls_back_admission_and_retries_once(self):
  schedule=self.schedule();self.due(schedule);row=self.probe('claim')['row'];self.lab.sql("CREATE FUNCTION evlab.owned_fail_tick() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.run_id IS NOT NULL AND NEW.schedule_id='"+schedule['id']+"' THEN RAISE EXCEPTION 'owned fixture'; END IF; RETURN NEW; END $$; CREATE TRIGGER owned_fail_tick BEFORE UPDATE ON evlab.schedule_ticks FOR EACH ROW EXECUTE FUNCTION evlab.owned_fail_tick();")
  self.probe('dispatch',row);self.assertEqual(self.counts()['runs'],0);tick=self.tick(schedule);self.assertEqual((tick['state'],tick['runId']),('Pending',None));self.lab.sql('DROP TRIGGER owned_fail_tick ON evlab.schedule_ticks; DROP FUNCTION evlab.owned_fail_tick();');self.expire(schedule);self.probe('dispatch',self.probe('claim')['row']);self.assertEqual(self.counts()['runs'],1)
 def test_13_lease_expiring_while_waiting_for_workspace_lock_cannot_admit(self):
  schedule=self.schedule();self.due(schedule);row=self.probe('claim')['row'];self.lab.sql("UPDATE evlab.schedules SET lease_until=clock_timestamp()+INTERVAL '1 second' WHERE id='"+schedule['id']+"';")
  lock=subprocess.Popen([self.lab.db.tool('psql'),'-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-qAt','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
  path=self.lab.output/'claimed-tick.json';path.write_text(json.dumps(row))
  try:
   lock.stdin.write("BEGIN; SELECT id FROM evlab.workspaces WHERE id='"+self.workspace+"' FOR UPDATE; SELECT 'OWNED_LOCK'; SELECT pg_sleep(2); COMMIT;\n");lock.stdin.flush();self.assertTrue(select.select([lock.stdout],[],[],5)[0]);self.assertEqual(lock.stdout.readline().strip(),self.workspace)
   process=subprocess.Popen([str(ROOT/'.local/dev039/schedule-tick'),'dispatch',str(path)],cwd=ROOT,env=self.environment(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);self.addCleanup(self.stop_probe,process)
   self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE datname='ev_charging_lab_test' AND application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM evlab.workspaces%';"),lambda value:value=='1','Native admission did not actually wait on the owned workspace lock')
   process.communicate(timeout=8);self.assertEqual(process.returncode,0);self.assertEqual(self.counts()['runs'],0)
  finally:lock.stdin.close();lock.wait(timeout=5);lock.stdout.close();lock.stderr.close()
  self.expire(schedule);self.probe('dispatch',self.probe('claim')['row']);self.assertEqual(self.counts()['runs'],1)
 def test_14_narrow_or_expired_schedule_grant_never_admits(self):
  self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='[\"stations.list\"]'::jsonb WHERE id='"+self.grant['id']+"';")
  value={'name':'Invalid grant','stationId':self.station['id'],'suiteRevisionId':'local-charge@1','seed':39,'credentialId':self.grant['id'],'intervalSeconds':60};self.checked('POST',self.base+'/schedules',self.human,value,403,str(uuid.uuid4()))
  self.grant=self.credential();schedule=self.schedule();self.due(schedule);row=self.probe('claim')['row'];self.lab.sql("UPDATE evlab.developer_credentials SET expires_at=clock_timestamp()-INTERVAL '1 second' WHERE id='"+self.grant['id']+"';");self.probe('dispatch',row);self.assertEqual(self.counts()['runs'],0);self.assertEqual(self.tick(schedule)['reason'],'DISPATCH_REVOKED')
 def test_15_provider_neutral_ci_example_preserves_verified_gate_and_secret_boundary(self):
  cls=type(self);cls.process.terminate();cls.process.wait(timeout=5);cls.runner_enabled=True;cls.start()
  try:
   env={k:v for k,v in os.environ.items() if not k.startswith('EVLAB_')};env.update(EVLAB_TOKEN=self.grant['token'],EVLAB_WORKSPACE_ID=self.workspace,EVLAB_ENVIRONMENT_ID='local',EVLAB_STATION_ID=self.station['id'],EVLAB_SUITE_REVISION_ID='local-charge@1',EVLAB_CI_PROVIDER='generic',EVLAB_CI_PIPELINE_ID='owned-example',EVLAB_CI_EXECUTION_ID=uuid.uuid4().hex,EVLAB_CI_COMMIT_SHA='c'*40,EVLAB_CI_REQUEST_KEY=str(uuid.uuid4()),EVLAB_API_PORT=str(self.port),EVLAB_CI_TIMEOUT='10')
   result=subprocess.run([sys.executable,'scripts/ci_run.py'],cwd=ROOT,env=env,capture_output=True,text=True,timeout=18);self.assertEqual(result.returncode,0,'Provider-neutral CI example failed');run=json.loads(result.stdout);self.assertEqual(run['verification']['gate'],'Passed');self.assertEqual(run['trigger']['pipelineId'],'owned-example');self.assertNotIn(self.grant['token'],result.stdout+result.stderr)
   missing=dict(env);missing.pop('EVLAB_TOKEN');result=subprocess.run([sys.executable,'scripts/ci_run.py'],cwd=ROOT,env=missing,capture_output=True,text=True,timeout=5);self.assertEqual(result.returncode,2);self.assertEqual(json.loads(result.stderr)['error']['code'],'CI_CONFIG')
  finally:cls.process.terminate();cls.process.wait(timeout=5);cls.runner_enabled=False;cls.start()
 def test_16_ci_identity_limit_blocks_new_execution_without_eviction(self):
  first=self.submit();self.lab.sql("INSERT INTO evlab.ci_triggers(workspace_id,environment_id,principal,provider,pipeline_id,execution_id,input_sha256,run_id,admission) SELECT workspace_id,environment_id,principal,provider,pipeline_id,'owned-capacity-'||g::text,input_sha256,run_id,admission FROM evlab.ci_triggers CROSS JOIN generate_series(1,9999) g WHERE workspace_id='"+self.workspace+"';")
  changed={**self.input,'trigger':{**self.input['trigger'],'executionId':'beyond-owned-limit'}};status,body=self.api('POST',self.base+'/runs',self.grant['token'],changed,str(uuid.uuid4()));self.assertEqual(status,409);self.assertEqual(body['error']['code'],'CI_TRIGGER_LIMIT');self.assertEqual(self.submit()['id'],first['id']);self.assertEqual(self.counts(),{'runs':1,'audits':1,'ci':10000})
if __name__=='__main__':unittest.main(verbosity=2)
