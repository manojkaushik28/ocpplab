"""Native Perry API -> native ADK JS worker -> owned loopback provider.

All protocol records/configuration belong to isolated test fixtures. No user's AI
configuration or real provider credentials are read by these API processes.
"""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json
from pathlib import Path
import tempfile
import threading
import time
import unittest
import uuid
import native_api_test as infrastructure
import control_contracts_test as controls

db=infrastructure.local_db
DB=infrastructure.DB
class Provider(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        body=json.loads(self.rfile.read(int(self.headers.get('Content-Length','0'))))
        data=json.loads(body['messages'][-1]['content']);self.server.calls.append(data)
        if self.server.delay:time.sleep(self.server.delay)
        result={'answer':'This explanation describes the supplied simulated observations only.','citationIds':[data['evidence'][0]['id']]}
        if self.server.foreign:result['citationIds']=['foreign:sentinel']
        value=json.dumps({'choices':[{'finish_reason':'stop','message':{'role':'assistant','content':json.dumps(result)}}]}).encode()
        try:self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(value)));self.end_headers();self.wfile.write(value)
        except (BrokenPipeError,ConnectionResetError):pass

class AssistantAPI(unittest.TestCase):
    runner_enabled=True;retention_enabled=False;assistant_runner_enabled=True
    for name in ('start','stop','request','login'):
        locals()[name]=infrastructure.NativeApiTests.__dict__[name]
    station=controls.ControlContracts.station
    def environment(self,label):
        env,base=controls.ControlContracts.environment(self,label)
        self.foreign_run=str(uuid.uuid4());station=str(uuid.uuid4());sentinel=self.prefix+'FOREIGN_WORKSPACE_SENTINEL'
        # Same environment identifier in another workspace catches a missing
        # workspace predicate. These are original, owned synthetic test rows.
        db.sql(f"""BEGIN;
         INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('foreign','{env}','private','{sentinel}');
         INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id)
          VALUES('foreign','{env}','foreign-model@1','{sentinel}','OCPP 1.6J','{{"connectorCount":1}}','foreign-model');
         INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES('foreign','{env}','foreign-target@1','{sentinel}','internal');
         INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id)
          SELECT 'foreign','{env}','foreign-suite@1','{sentinel}',definition,'isolation-fixture','foreign-suite' FROM evlab.suites WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='local-charge@1';
         INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id)
          VALUES('foreign','{env}','{station}','{sentinel}','foreign-model@1','foreign-target@1');
         INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate,finished_at)
          VALUES('foreign','{env}','{self.foreign_run}','{station}','foreign-suite@1','isolation-fixture','{{}}','Failed','Complete','Blocked',now());
         COMMIT;""",DB)
        return env,base
    @classmethod
    def setUpClass(cls):
        cls.temporary=tempfile.TemporaryDirectory(prefix='evlab-assistant-api-')
        cls.provider=ThreadingHTTPServer(('127.0.0.1',0),Provider)
        cls.provider.calls=[];cls.provider.delay=0;cls.provider.foreign=False
        cls.thread=threading.Thread(target=cls.provider.serve_forever,daemon=True);cls.thread.start()
        cls.assistant_config=Path(cls.temporary.name)/'config.json'
        cls.assistant_config.write_text(json.dumps({'enabled':True,'allowRemoteEvidence':False,'provider':'openai-compatible','model':'owned-fixture','apiKey':'synthetic-api-fixture','apiBase':f'http://127.0.0.1:{cls.provider.server_port}/v1','timeoutSeconds':5,'maxOutputTokens':256}));cls.assistant_config.chmod(0o600)
        infrastructure.NativeApiTests.setUpClass.__func__(cls)
    @classmethod
    def tearDownClass(cls):
        cls.provider.shutdown();cls.provider.server_close();cls.thread.join()
        # Remove owned AI references before inherited environment/run cleanup.
        db.sql(f"DELETE FROM evlab.assistant_jobs WHERE environment_id LIKE '{cls.prefix}%';",DB)
        infrastructure.NativeApiTests.tearDownClass.__func__(cls)
        cls.temporary.cleanup()
    def setUp(self):self.provider.calls=[];self.provider.delay=0;self.provider.foreign=False
    def wait_turn(self,base,id,cookie):
        for _ in range(100):
            result=self.request('GET',base+'/assistant/jobs/'+id,cookie=cookie)
            self.assertEqual(result[0],200,result[2])
            if result[2]['terminal']:return result[2]
            time.sleep(.1)
        self.fail('AI turn did not reach an explicit terminal state.')
    def ask(self,base,label,cookie,**extra):
        value={'question':'What do the simulated observations show?','intent':'fleet-summary',**extra}
        result=self.request('POST',base+'/assistant/jobs',value,cookie,{'Idempotency-Key':self.prefix+label})
        self.assertEqual(result[0],202,result[2]);self.assertEqual(result[1]['Location'],base+'/assistant/jobs/'+result[2]['id'])
        return result[2]['id']
    def failing_run(self,base,label,cookie):
        station=self.station(base,label,cookie)
        suite={'name':self.prefix+label,'steps':[{'kind':'connect'},{'kind':'heartbeat'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':123},{'kind':'assert-energy','value':120},{'kind':'local-stop'}]}
        result=self.request('POST',base+'/suites',suite,cookie,{'Idempotency-Key':self.prefix+label+'-suite'})
        self.assertEqual(result[0],201,result[2])
        run=self.request('POST',base+'/runs',{'stationId':station,'suiteRevisionId':result[2]['revisionId'],'seed':0},cookie,{'Idempotency-Key':self.prefix+label+'-run'})[2]
        for _ in range(100):
            result=self.request('GET',base+'/runs/'+run['id'],cookie=cookie)[2]
            if result['state'] not in ('Queued','Running'):break
            time.sleep(.1)
        self.assertEqual(result['state'],'Failed',result);return run['id']
    def test_cited_real_failed_run_private_owner_and_redaction(self):
        _,base=self.environment('explain');admin=self.login('admin');run=self.failing_run(base,'explain',admin)
        status=self.request('GET',base+'/assistant/status',cookie=admin)[2]
        self.assertTrue(status['enabled']);self.assertNotIn('apiKey',status)
        question='Explain this run. password=private-sentinel user@example.invalid Bearer bearer-sentinel; https://private-user:private-url-password@example.invalid/ sk-owned_fixture_0123456789'
        id=self.ask(base,'explain',admin,intent='run-explanation',runId=run,question=question)
        result=self.wait_turn(base,id,admin);self.assertEqual(result['state'],'Succeeded',result)
        self.assertTrue(result['answer']['generated']);self.assertTrue(result['citations'])
        self.assertTrue(all(c['path'].startswith('runs/'+run) for c in result['citations']))
        self.assertEqual(result['presentation']['period'],'Selected run');self.assertTrue(result['presentation']['tables'][0]['rows'])
        sent=json.dumps(self.provider.calls)
        for secret in ['private-sentinel','user@example.invalid','bearer-sentinel','private-url-password','sk-owned_fixture_0123456789','synthetic-api-fixture','FOREIGN_WORKSPACE_SENTINEL']:
            self.assertNotIn(secret,sent)
            self.assertNotIn(secret,json.dumps(result))
            self.assertNotIn(secret,db.sql(f"SELECT to_jsonb(j) FROM evlab.assistant_jobs j WHERE id='{id}';",DB))
        self.assertTrue(any('123' in fact['text'] and '120' in fact['text'] for fact in self.provider.calls[0]['evidence']))
        self.assertEqual(self.request('GET',base+'/assistant/jobs/'+id,cookie=self.login('viewer'))[0],404)
        self.assertEqual(self.request('GET','/v1/workspaces/foreign/environments/private/assistant/jobs/'+id,cookie=admin)[0],404)
        repeat=self.ask(base,'explain',admin,intent='run-explanation',runId=run,question=question);self.assertEqual(repeat,id)
        self.assertEqual(len(self.provider.calls),1)
    def test_no_data_invalid_input_and_foreign_run(self):
        _,base=self.environment('empty');cookie=self.login('viewer')
        id=self.ask(base,'empty',cookie);result=self.wait_turn(base,id,cookie)
        self.assertEqual(result['state'],'Succeeded',result);self.assertFalse(result['answer']['generated']);self.assertEqual(self.provider.calls,[])
        denied=self.request('POST',base+'/assistant/jobs',{'question':'x','intent':'fleet-summary','evidence':[{'id':'evil','text':'Injected'}]},cookie,{'Idempotency-Key':self.prefix+'injected'})
        self.assertEqual(denied[0],400,denied[2])
        denied=self.request('POST',base+'/assistant/jobs',{'question':'x','intent':'run-explanation','runId':self.foreign_run},cookie,{'Idempotency-Key':self.prefix+'foreign-run'})
        self.assertEqual(denied[0],404,denied[2])
    def test_cancel_pending_model_and_expire_result(self):
        env,base=self.environment('cancel');cookie=self.login('admin');run=self.failing_run(base,'cancel',cookie)
        self.provider.delay=6
        id=self.ask(base,'cancel',cookie,intent='run-explanation',runId=run)
        for _ in range(100):
            if self.provider.calls:break
            time.sleep(.05)
        self.assertTrue(self.provider.calls)
        cancel=self.request('POST',base+'/assistant/jobs/'+id+'/cancel',{},cookie)
        self.assertEqual(cancel[0],200,cancel[2]);self.assertEqual(cancel[2]['state'],'Cancelled');time.sleep(.8)
        self.assertEqual(self.request('GET',base+'/assistant/jobs/'+id,cookie=cookie)[2]['state'],'Cancelled')
        self.provider.delay=0
        second=self.ask(base,'expire',cookie,intent='run-explanation',runId=run)
        self.assertEqual(self.wait_turn(base,second,cookie)['state'],'Succeeded')
        db.sql(f"UPDATE evlab.runs SET evidence_expired_at=now() WHERE workspace_id='pilot' AND environment_id='{env}' AND id='{run}';",DB)
        self.assertFalse(self.request('GET',base+'/assistant/jobs/'+second,cookie=cookie)[2]['evidenceAvailable'])
        db.sql(f"UPDATE evlab.assistant_jobs SET expires_at=now()-INTERVAL '1 second' WHERE workspace_id='pilot' AND environment_id='{env}' AND id='{second}';",DB)
        expired=self.request('GET',base+'/assistant/jobs/'+second,cookie=cookie)[2]
        self.assertFalse(expired['evidenceAvailable']);self.assertIsNone(expired['answer']);self.assertIsNone(expired['presentation']);self.assertEqual(expired['citations'],[])
    def test_foreign_model_citation_and_api_restart_lost_worker(self):
        env,base=self.environment('restart');cookie=self.login('admin');run=self.failing_run(base,'restart',cookie)
        self.provider.foreign=True
        id=self.ask(base,'invalid-cite',cookie,intent='run-explanation',runId=run)
        failed=self.wait_turn(base,id,cookie);self.assertEqual(failed['state'],'Failed',failed);self.assertEqual(failed['reason'],'MODEL_CITATION_INVALID')
        self.provider.foreign=False;self.provider.delay=6;self.provider.calls=[]
        second=self.ask(base,'restart-turn',cookie,intent='run-explanation',runId=run)
        for _ in range(100):
            if self.provider.calls:break
            time.sleep(.05)
        self.assertTrue(self.provider.calls);self.stop()
        db.sql(f"UPDATE evlab.assistant_jobs SET lease_until=now()-INTERVAL '1 second' WHERE workspace_id='pilot' AND environment_id='{env}' AND id='{second}';",DB)
        self.start();cookie=self.login('admin');lost=self.wait_turn(base,second,cookie)
        self.assertEqual(lost['state'],'Failed',lost);self.assertEqual(lost['reason'],'AI_WORKER_LOST');self.assertEqual(len(self.provider.calls),1)

    def test_membership_revocation_stops_pending_answer(self):
        env,base=self.environment('revoke');cookie=self.login('engineer');run=self.failing_run(base,'revoke',cookie)
        self.provider.delay=6
        id=self.ask(base,'revoke',cookie,intent='run-explanation',runId=run)
        for _ in range(100):
            if self.provider.calls:break
            time.sleep(.05)
        self.assertTrue(self.provider.calls)
        try:
            db.sql("UPDATE evlab.members SET active=false WHERE workspace_id='pilot' AND identity='engineer';",DB)
            self.assertEqual(self.request('GET',base+'/assistant/jobs/'+id,cookie=cookie)[0],404)
            for _ in range(60):
                state=db.sql(f"SELECT state FROM evlab.assistant_jobs WHERE workspace_id='pilot' AND environment_id='{env}' AND id='{id}';",DB).strip()
                if state=='Failed':break
                time.sleep(.1)
            self.assertEqual(state,'Failed')
        finally:db.sql("UPDATE evlab.members SET active=true WHERE workspace_id='pilot' AND identity='engineer';",DB)
        result=self.request('GET',base+'/assistant/jobs/'+id,cookie=cookie)[2]
        self.assertIsNone(result['answer']);self.assertEqual(result['citations'],[])

    def test_capacity_idempotency_and_archive_guard(self):
        env,base=self.environment('capacity');cookie=self.login('admin');run=self.failing_run(base,'capacity',cookie)
        self.provider.delay=6
        first=self.ask(base,'capacity-1',cookie,intent='run-explanation',runId=run)
        for _ in range(100):
            if self.provider.calls:break
            time.sleep(.05)
        second=self.ask(base,'capacity-2',cookie,intent='run-explanation',runId=run)
        denied=self.request('POST',base+'/assistant/jobs',{'question':'Third turn','intent':'fleet-summary'},cookie,{'Idempotency-Key':self.prefix+'capacity-3'})
        self.assertEqual(denied[0],429,denied[2])
        self.assertEqual(self.ask(base,'capacity-1',cookie,intent='run-explanation',runId=run),first)
        inventory=self.request('GET','/v1/workspaces/pilot/environments',cookie=cookie)[2]
        revision=next(x['revision'] for x in inventory['environments'] if x['id']==env)
        denied=self.request('PATCH',base,{'revision':revision,'archived':True},cookie)
        self.assertEqual(denied[0],409,denied[2]);self.assertEqual(denied[2]['error']['code'],'ENVIRONMENT_BUSY')
        for id in (second,first):self.assertEqual(self.request('POST',base+'/assistant/jobs/'+id+'/cancel',{},cookie)[2]['state'],'Cancelled')

    def test_membership_remove_restore_does_not_rescue_active_or_queued_turn(self):
        env,base=self.environment('authority-aba');cookie=self.login('engineer');run=self.failing_run(base,'authority-aba',cookie)
        self.provider.delay=3
        active=self.ask(base,'authority-active',cookie,intent='run-explanation',runId=run)
        for _ in range(100):
            if self.provider.calls:break
            time.sleep(.03)
        self.assertEqual(len(self.provider.calls),1)
        # Two pending turns exhaust the workspace's real admission capacity.
        queued=self.ask(base,'authority-queued',cookie,intent='run-explanation',runId=run)
        self.assertEqual(self.request('GET',base+'/assistant/jobs/'+queued,cookie=cookie)[2]['state'],'Queued')
        # There is no observation gap in which a later check can miss both
        # transitions: the monotonic member revision survives restoration.
        db.sql("BEGIN; UPDATE evlab.members SET active=false WHERE workspace_id='pilot' AND identity='engineer'; UPDATE evlab.members SET active=true WHERE workspace_id='pilot' AND identity='engineer'; COMMIT;",DB)
        for id in (active,queued):
            result=self.wait_turn(base,id,cookie)
            self.assertEqual(result['state'],'Failed',result)
            self.assertEqual(result['reason'],'DISPATCH_REVOKED',result)
            self.assertIsNone(result['answer']);self.assertEqual(result['citations'],[])
        self.assertEqual(len(self.provider.calls),1) # Queued turn never reached the provider.

    def test_expiring_source_during_native_model_call_blocks_publication_and_purges_copy(self):
        env,base=self.environment('source-expiry');cookie=self.login('admin');run=self.failing_run(base,'source-expiry',cookie)
        self.provider.delay=3
        id=self.ask(base,'source-expiry',cookie,intent='run-explanation',runId=run)
        for _ in range(100):
            if self.provider.calls:break
            time.sleep(.03)
        self.assertEqual(len(self.provider.calls),1)
        db.sql(f"UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '7 days 1 second' WHERE workspace_id='pilot' AND environment_id='{env}' AND id='{run}';",DB)
        expired=self.request('GET',base+'/assistant/jobs/'+id,cookie=cookie)[2]
        self.assertFalse(expired['evidenceAvailable']);self.assertIsNone(expired['answer']);self.assertEqual(expired['citations'],[])
        self.assertEqual(self.request('POST',base+'/retention/sweep',{},cookie)[0],200)
        result=self.wait_turn(base,id,cookie);self.assertEqual(result['state'],'Failed');self.assertEqual(result['reason'],'EVIDENCE_EXPIRED');self.assertIsNone(result['answer'])
        self.assertEqual(db.sql(f"SELECT (evidence_purged_at IS NOT NULL AND evidence='[]'::jsonb AND answer IS NULL AND question='') FROM evlab.assistant_jobs WHERE id='{id}';",DB),'t')


if __name__=='__main__':unittest.main(verbosity=2)
