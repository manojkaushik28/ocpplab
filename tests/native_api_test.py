"""Integration checks against the actual Perry binary and isolated test PostgreSQL DB."""
import concurrent.futures
import http.client
import importlib.util
import json
import os
import sys
from pathlib import Path
import socket
import subprocess
import time
import threading
import tempfile
import unittest
import uuid
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
spec = importlib.util.spec_from_file_location('local_db', ROOT / 'scripts/local_db.py')
local_db = importlib.util.module_from_spec(spec)
spec.loader.exec_module(local_db)
preview_spec = importlib.util.spec_from_file_location('local_preview', ROOT / 'scripts/dev.py')
local_preview = importlib.util.module_from_spec(preview_spec)
preview_spec.loader.exec_module(local_preview)


class QuietPreview(local_preview.PreviewHandler):
    def log_message(self, *args):
        pass
DB = 'ev_charging_lab_test'


class NativeApiTests(unittest.TestCase):
    runner_enabled = True
    retention_enabled = False
    @classmethod
    def setUpClass(cls):
        binary = ROOT / '.local/native/control-api'
        if not binary.is_file():
            raise RuntimeError('Build the native API first: npm run api:build')
        local_db.migrate(DB)
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            cls.port = s.getsockname()[1]
        cls.origin = f'http://127.0.0.1:{cls.port}'
        cls.prefix = 'it-' + uuid.uuid4().hex[:12] + '-'
        cls.preview = local_preview.ThreadingHTTPServer(('127.0.0.1', 0), QuietPreview)
        cls.preview.api_port = cls.port
        cls.preview_origin = f'http://127.0.0.1:{cls.preview.server_port}'
        cls.start()
        cls.preview_thread = threading.Thread(target=cls.preview.serve_forever, daemon=True)
        cls.preview_thread.start()

    @classmethod
    def start(cls):
        env = dict(os.environ)
        env.update(LAB_MODE='local', LAB_AUTH_MODE='development', LAB_API_PORT=str(cls.port), LAB_DB_NAME=DB,
                   LAB_PREVIEW_ORIGIN=cls.preview_origin, LAB_RUNNER='on' if cls.runner_enabled else 'off',
                   LAB_RETENTION='on' if cls.retention_enabled else 'off')
        env['LAB_ASSISTANT_RUNNER']='on' if getattr(cls,'assistant_runner_enabled',False) else 'off'
        env['LAB_ASSISTANT_CONFIG']=str(getattr(cls,'assistant_config',ROOT/'.local/native/missing-test-assistant-config.json'))
        cls.process = subprocess.Popen([str(ROOT / '.local/native/control-api')], cwd=ROOT,
                                       env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        for _ in range(60):
            try:
                if cls.request('GET', '/health/ready')[0] == 200:
                    return
            except (OSError, http.client.HTTPException):
                pass
            if cls.process.poll() is not None:
                out, err = cls.process.communicate(timeout=1)
                raise RuntimeError(f'Native API exited: {out} {err}')
            time.sleep(.1)
        cls.stop()
        raise RuntimeError('Native API did not become ready')

    @classmethod
    def stop(cls):
        if cls.process.poll() is None:
            cls.process.terminate()
        try:
            out, err = cls.process.communicate(timeout=3)
        except subprocess.TimeoutExpired:
            cls.process.kill()
            out, err = cls.process.communicate()
        cls.output = out + err
        with (ROOT / '.local/native/test-api-output.log').open('a') as log:
            log.write(cls.output)

    @classmethod
    def tearDownClass(cls):
        cls.preview.shutdown()
        cls.preview.server_close()
        cls.preview_thread.join()
        cls.stop()
        # Remove only records owned by this test invocation in the separate test DB.
        pattern = cls.prefix + '%'
        station_ids = f"SELECT id FROM evlab.stations WHERE identity LIKE '{pattern}'"
        run_ids = f"SELECT id FROM evlab.runs WHERE station_id IN ({station_ids})"
        local_db.sql(f"BEGIN; DELETE FROM evlab.protocol_observations WHERE run_id IN ({run_ids}); "
                     f"DELETE FROM evlab.run_checks WHERE run_id IN ({run_ids}); "
                     f"DELETE FROM evlab.frames WHERE run_id IN ({run_ids}); "
                     f"DELETE FROM evlab.audit WHERE resource_id IN ({run_ids}); "
                     f"DELETE FROM evlab.idempotency WHERE result->>'stationId' IN ({station_ids}) "
                     f"OR key LIKE '{pattern}'; "
                     f"DELETE FROM evlab.runs WHERE station_id IN ({station_ids}); "
                     f"DELETE FROM evlab.suites WHERE name LIKE '{pattern}'; COMMIT;", DB)
        local_db.sql(f"BEGIN; DELETE FROM evlab.audit WHERE resource_id IN "
                     f"(SELECT id FROM evlab.stations WHERE identity LIKE '{pattern}'); "
                     f"DELETE FROM evlab.idempotency WHERE result->>'identity' LIKE '{pattern}'; "
                     f"DELETE FROM evlab.stations WHERE identity LIKE '{pattern}'; COMMIT;", DB)
        local_db.sql(f"BEGIN; DELETE FROM evlab.events WHERE environment_id LIKE '{pattern}'; DELETE FROM evlab.export_grants WHERE environment_id LIKE '{pattern}'; "
                     f"DELETE FROM evlab.retention_observations WHERE environment_id LIKE '{pattern}'; "
                     f"DELETE FROM evlab.audit WHERE environment_id LIKE '{pattern}'; "
                     f"DELETE FROM evlab.suites WHERE environment_id LIKE '{pattern}'; "
                     f"DELETE FROM evlab.models WHERE environment_id LIKE '{pattern}'; "
                     f"DELETE FROM evlab.targets WHERE environment_id LIKE '{pattern}'; "
                     f"DELETE FROM evlab.environments WHERE id LIKE '{pattern}'; "
                     f"DELETE FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND name LIKE '{pattern}'; COMMIT;", DB)

    @classmethod
    def request(cls, method, path, data=None, cookie=None, extra=None, raw=None, web=False, parse_json=True):
        connection = http.client.HTTPConnection('127.0.0.1', cls.preview.server_port if web else cls.port, timeout=8)
        headers = {'Origin': cls.preview_origin if web else cls.origin, 'Content-Type': 'application/json'}
        if cookie:
            headers['Cookie'] = cookie
        if extra:
            headers.update(extra)
        payload = raw if raw is not None else (json.dumps(data).encode() if data is not None else None)
        try:
            connection.request(method, path, body=payload, headers=headers)
            response = connection.getresponse()
            content = response.read()
            body = json.loads(content) if parse_json else content.decode('utf-8')
            return response.status, dict(response.getheaders()), body
        finally:
            connection.close()

    @classmethod
    def login(cls, identity='engineer'):
        status, headers, result = cls.request('POST', '/api/dev/session', {'identity': identity})
        if status != 200:
            raise AssertionError(result)
        return headers['Set-Cookie'].split(';')[0]

    def create(self, suffix, key=None, cookie=None, extra_body=None):
        body = {'identity': self.prefix + suffix, 'modelRevisionId': 'generic-ac@1',
                'targetRevisionId': 'internal-reference@1'}
        if extra_body:
            body.update(extra_body)
        return self.request('POST', '/v1/workspaces/pilot/environments/local/stations', body,
                            cookie or self.login(), {'Idempotency-Key': key or self.prefix + suffix})

    def test_authentication_and_loopback_boundary(self):
        self.assertEqual(self.request('GET', '/v1/workspaces')[0], 401)
        self.assertEqual(self.request('GET', '/health/live', extra={'Host': 'attacker.example'})[0], 403)
        self.assertEqual(self.request('POST', '/api/dev/session', {'identity': 'admin'},
                                      extra={'Origin': 'https://attacker.example'})[0], 403)
        status, headers, body = self.request('POST', '/api/dev/session', {'identity': 'viewer'})
        self.assertEqual(status, 200)
        self.assertIn('HttpOnly', headers['Set-Cookie'])
        self.assertIn('SameSite=Strict', headers['Set-Cookie'])
        self.assertNotIn('token', body)
        self.assertEqual(self.request('POST', '/api/dev/session', {'identity': 'unknown'})[0], 400)
        self.assertEqual(self.request('POST', '/api/dev/session', {'identity': ['admin']})[0], 400)
        self.assertEqual(self.request('POST', '/api/dev/session', {'identity': 'admin', 'role': 'Administrator'})[0], 400)

    def test_scope_and_role_enforcement(self):
        viewer = self.login('viewer')
        status, _, body = self.request('GET', '/v1/workspaces', cookie=viewer)
        self.assertEqual(status, 200)
        self.assertEqual([item['id'] for item in body['items']], ['pilot'])
        self.assertEqual(self.create('viewer-denied', cookie=viewer)[0], 403)
        self.assertEqual(self.request('GET', '/v1/workspaces/foreign/environments/private/stations',
                                      cookie=viewer)[0], 404)
        self.assertEqual(self.request('GET', '/v1/workspaces/missing/environments/unknown/stations',
                                      cookie=viewer)[0], 404)

    def test_persistent_create_and_replay_conflict(self):
        cookie = self.login()
        key = self.prefix + 'durable'
        status, _, created = self.create('durable', key, cookie)
        self.assertEqual(status, 201, created)
        self.assertEqual(created['connectionState'], 'NeverConnected')
        self.assertEqual(created['source'], 'Simulated')
        self.assertEqual(self.create('durable', key, cookie)[2]['id'], created['id'])
        conflict = self.create('changed', key, cookie)
        self.assertEqual(conflict[0], 409)
        self.assertEqual(conflict[2]['error']['code'], 'IDEMPOTENCY_CONFLICT')
        self.stop()
        self.start()
        cookie = self.login()
        replay = self.create('durable', key, cookie)
        self.assertEqual(replay[0], 201, replay)
        self.assertEqual(replay[2]['id'], created['id'])
        detail = self.request('GET', '/v1/workspaces/pilot/environments/local/stations/' + created['id'], cookie=cookie)
        self.assertEqual(detail[2]['id'], created['id'])

    def test_concurrent_retry_has_one_station_and_audit(self):
        cookie = self.login()
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as executor:
            results = list(executor.map(lambda _: self.create('concurrent', cookie=cookie), range(6)))
        self.assertTrue(all(r[0] == 201 for r in results), results)
        ids = {r[2]['id'] for r in results}
        self.assertEqual(len(ids), 1)
        result = local_db.sql(f"SELECT count(*) FROM evlab.audit WHERE resource_id='{ids.pop()}' "
                              "AND action='station.created';", DB)
        self.assertEqual(result, '1')

    def test_validation_and_internal_target_policy(self):
        self.assertEqual(self.create('invalid-extra', extra_body={'endpoint': 'https://external.example'})[0], 400)
        self.assertEqual(self.create('invalid-target', extra_body={'targetRevisionId': 'private-target@1'})[0], 400)
        cookie = self.login()
        self.assertEqual(self.request('POST', '/v1/workspaces/pilot/environments/local/stations',
                                      {}, cookie=cookie)[0], 400)
        self.assertEqual(self.request('POST', '/api/dev/session', raw=b'{')[0], 400)
        self.assertEqual(self.request('POST', '/api/dev/session', raw=b'{' + b' ' * 17000 + b'}')[0], 413)
        self.assertEqual(self.request('POST', '/v1/workspaces/pilot/environments/local/runs',
                                      {}, cookie=cookie)[0], 400)

    def wait_run(self, run_id, cookie):
        path = '/v1/workspaces/pilot/environments/local/runs/' + run_id
        for _ in range(150):
            status, _, run = self.request('GET', path, cookie=cookie)
            self.assertEqual(status, 200, run)
            if run['state'] not in ('Queued', 'Running'):
                return run
            time.sleep(.1)
        self.fail('Run did not finish: ' + json.dumps(run))

    def enqueue(self, station, cookie, suite='local-charge@1', key=None):
        return self.request('POST', '/v1/workspaces/pilot/environments/local/runs',
                            {'stationId': station, 'suiteRevisionId': suite, 'seed': 123}, cookie=cookie,
                            extra={'Idempotency-Key': key or self.prefix + uuid.uuid4().hex})

    def operations_environment(self, suffix):
        environment = self.prefix + suffix
        local_db.sql(f"BEGIN; INSERT INTO evlab.environments VALUES ('pilot','{environment}','engineering','Operations fixture'); "
                     f"INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,revision,kind) SELECT workspace_id,'{environment}',revision_id,name,protocol,configuration,model_id,revision,kind "
                     "FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local'; "
                     f"INSERT INTO evlab.targets SELECT workspace_id,'{environment}',revision_id,name,kind "
                     "FROM evlab.targets WHERE workspace_id='pilot' AND environment_id='local'; "
                     f"INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,created_at) SELECT workspace_id,'{environment}',revision_id,name,definition,created_by,created_at "
                     "FROM evlab.suites WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='local-charge@1'; "
                     f"INSERT INTO evlab.export_grants VALUES ('pilot','{environment}','engineer',true); COMMIT;", DB)
        return '/v1/workspaces/pilot/environments/' + environment

    def operations_run(self, root, suffix, cookie):
        station = self.request('POST', root + '/stations', {'identity': self.prefix + suffix,
                    'modelRevisionId': 'generic-ac@1','targetRevisionId': 'internal-reference@1'}, cookie=cookie,
                    extra={'Idempotency-Key': self.prefix + uuid.uuid4().hex})
        self.assertEqual(station[0], 201, station)
        admitted = self.request('POST', root + '/runs', {'stationId': station[2]['id'],
                   'suiteRevisionId': 'local-charge@1','seed': 123}, cookie=cookie,
                   extra={'Idempotency-Key': self.prefix + uuid.uuid4().hex})
        self.assertEqual(admitted[0], 202, admitted)
        run_id = admitted[2]['id']
        for _ in range(100):
            run = self.request('GET', root + '/runs/' + run_id,cookie=cookie)[2]
            if run['state'] not in ('Queued','Running'):
                self.assertEqual(run['state'],'Passed',run)
                return run
            time.sleep(.1)
        self.fail('Operations fixture run did not finish.')

    def test_trace_search_correlation_filters_and_bound_cursors(self):
        cookie = self.login()
        root = self.operations_environment('trace-env')
        run = self.operations_run(root, 'search-station', cookie)
        search = root + '/traces?runId=' + run['id']
        frames = self.request('GET',search,cookie=cookie)[2]['items']
        self.assertEqual(len(frames),20)
        meter = next(f for f in frames if f['action']=='MeterValues' and f['direction']=='out')
        self.assertTrue(meter['sourceTimestamp'])
        self.assertIsNone(meter['latencyMs'])
        response = next(f for f in frames if f['action']=='MeterValues' and f['direction']=='in')
        self.assertEqual(str(response['requestSequence']),str(meter['sequence']))
        self.assertGreaterEqual(float(response['latencyMs']),0)
        matched = self.request('GET', search+'&messageId='+meter['messageId']+'&epoch='+meter['epoch'], cookie=cookie)[2]['items']
        self.assertEqual(len(matched),2)
        one = self.request('GET', search+'&limit=1', cookie=cookie)[2]
        two = self.request('GET', search+'&limit=1&cursor='+one['nextCursor'], cookie=cookie)[2]
        self.assertNotEqual(one['items'][0]['sequence'],two['items'][0]['sequence'])
        self.assertEqual(self.request('GET',search+'&action=Heartbeat&cursor='+one['nextCursor'],cookie=cookie)[0],400)
        self.assertEqual(self.request('GET',search+'&cursor='+one['nextCursor'],cookie=self.login('viewer'))[0],400)
        self.assertEqual(self.request('GET',search+'&schemaValid=false',cookie=cookie)[2]['items'],[])
        self.assertEqual(self.request('GET',root+'/traces?from=2026-02-31T00:00:00Z',cookie=cookie)[0],400)
        self.assertEqual(self.request('GET',root+'/traces?from=2026-12-31T00:00:00Z&to=2026-01-01T00:00:00Z',cookie=cookie)[0],400)
        self.assertEqual(self.request('GET',root+'/traces?action=Heartbeat&action=MeterValues',cookie=cookie)[0],400)
        self.assertEqual(self.request('GET',root+'/traces?unknown=true',cookie=cookie)[0],400)
        self.assertEqual(self.request('GET','/v1/workspaces/foreign/environments/private/traces',cookie=cookie)[0],404)

    def test_health_observation_unknown_fresh_stale_and_alert_deduplication(self):
        cookie = self.login()
        root = self.operations_environment('health-env')
        health = self.request('GET',root+'/health',cookie=cookie)[2]
        self.assertEqual(health['protocol']['status'],'Unknown')
        self.assertIsNone(health['protocol']['observedAt'])
        self.assertEqual(health['database']['status'],'Healthy')
        run = self.operations_run(root,'health-station',cookie)
        health = self.request('GET',root+'/health',cookie=self.login('viewer'))[2]
        self.assertEqual(health['protocol']['status'],'Healthy',health)
        self.assertEqual(health['protocol']['runId'],run['id'])
        self.assertEqual(health['runner']['status'],'Healthy')
        environment = root.rsplit('/',1)[1]
        local_db.sql(f"WITH aged AS(UPDATE evlab.protocol_observations SET captured_at=now()-INTERVAL '151 seconds' WHERE environment_id='{environment}' RETURNING sequence,captured_at) UPDATE evlab.frames f SET captured_at=a.captured_at FROM aged a WHERE f.sequence=a.sequence; "
                     f"UPDATE evlab.runs SET state='InfrastructureError',reason='CONTROLLED_FIXTURE_ERROR' WHERE id='{run['id']}';",DB)
        health = self.request('GET',root+'/health',cookie=cookie)[2]
        self.assertEqual(health['protocol']['status'],'Stale')
        self.assertTrue(health['protocol']['observedAt'])
        self.assertEqual([a['id'] for a in health['alerts']],[run['id']])
        again = self.request('GET',root+'/health',cookie=cookie)[2]
        self.assertEqual(health['alerts'],again['alerts'])
        self.assertEqual(health['alertDelivery'],'Not configured')

    def test_retention_enforces_gone_before_sweep_and_preserves_outcome(self):
        cookie = self.login()
        root = self.operations_environment('retention-env')
        other = self.operations_environment('retention-other')
        run = self.operations_run(root,'retention-station',cookie)
        other_run = self.operations_run(other,'retention-other-station',cookie)
        environment = root.rsplit('/',1)[1]
        local_db.sql(f"UPDATE evlab.runs SET finished_at=now()-INTERVAL '8 days' WHERE id IN ('{run['id']}','{other_run['id']}'); "
                     f"INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id,captured_at) "
                     f"VALUES ('pilot','{environment}','admin','old.fixture','{run['id']}','{self.prefix}old-audit',now()-INTERVAL '91 days');",DB)
        detail = self.request('GET',root+'/runs/'+run['id'],cookie=cookie)[2]
        self.assertEqual((detail['state'],detail['recordedGate'],detail['gate'],detail['evidenceState']),
                         ('Passed','Passed','Blocked','Expired'))
        self.assertTrue(all(c['expected'] is None and c['actual'] is None and c['frameSequence'] is None for c in detail['checks']))
        self.assertEqual(self.request('GET',root+'/runs/'+run['id']+'/frames',cookie=cookie)[0],410)
        self.assertEqual(self.request('GET',root+'/runs/'+run['id']+'/report',cookie=cookie)[0],410)
        self.assertEqual(self.request('GET',root+'/traces',cookie=cookie)[2]['items'],[])
        self.assertEqual(self.request('POST',root+'/retention/sweep',{},cookie=cookie)[0],403)
        self.assertEqual(self.request('POST',root+'/retention/sweep',{'days':0},cookie=self.login('admin'))[0],400)
        swept = self.request('POST',root+'/retention/sweep',{},cookie=self.login('admin'))
        self.assertEqual(swept[0],200,swept)
        self.assertEqual((swept[2]['runsExpired'],swept[2]['framesRemoved'],swept[2]['auditRemoved']),(1,20,1))
        self.assertEqual(local_db.sql(f"SELECT count(*) FROM evlab.frames WHERE run_id='{other_run['id']}';",DB),'20')
        self.assertEqual(local_db.sql(f"SELECT count(*) FROM evlab.frames WHERE run_id='{run['id']}';",DB),'0')
        health = self.request('GET',root+'/health',cookie=cookie)[2]
        self.assertEqual(health['protocol']['status'],'Unknown')
        self.assertIsNone(health['protocol']['observedAt'])
        self.assertIsNone(health['protocol']['frameSequence'])
        status = self.request('GET',root+'/retention',cookie=self.login('viewer'))[2]
        self.assertEqual(status['policy']['evidenceDays'],7)
        self.assertEqual(status['eligible']['eligibleRuns'],0)
        self.assertEqual(status['lastSweep']['runsExpired'],1)
        twice = self.request('POST',root+'/retention/sweep',{},cookie=self.login('admin'))[2]
        self.assertEqual(twice['framesRemoved'],0)

    def test_scheduled_retention_runs_without_browser_activity(self):
        # Automatic retention scans its database. A fresh owned cluster avoids
        # deleting other fixtures or timing this assertion against old test history.
        from workspace_lab import WorkspaceLab
        lab=WorkspaceLab()
        self.addCleanup(lab.close)
        lab.initialize()
        root='/v1/workspaces/pilot/environments/local'
        def call(method,path,body=None,status=200):
            actual,_,value=lab.request(method,path,body,key=uuid.uuid4().hex)
            self.assertEqual(actual,status,value)
            return value
        station=call('POST',root+'/stations',{'identity':'OWNED-RETENTION','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
        run=call('POST',root+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':1},202)
        for _ in range(100):
            current=call('GET',root+'/runs/'+run['id'])
            if current['state'] not in ('Queued','Running'):break
            time.sleep(.05)
        self.assertEqual(current['state'],'Passed')
        lab.guard()
        lab.sql(f"UPDATE evlab.runs SET finished_at=now()-INTERVAL '8 days' WHERE id='{run['id']}';")
        lab.stop_api();lab.retention_enabled=True;lab.start_api()
        for _ in range(80):
            status=call('GET',root+'/retention')
            if status['lastSweep'] and status['lastSweep']['runsExpired']==1:break
            time.sleep(.1)
        else:self.fail('Owned scheduled retention did not process expired evidence.')
        self.assertTrue(status['automaticSweepEnabled'])
        self.assertEqual(lab.sql(f"SELECT count(*) FROM evlab.frames WHERE run_id='{run['id']}';"),'0')

    def test_local_native_cli_run_gate_and_report_workflow(self):
        binary = ROOT / '.local/native/lab'
        self.assertTrue(binary.is_file(),'Build the native CLI: npm run cli:build')
        root = self.operations_environment('cli-env')
        environment = root.rsplit('/',1)[1]
        def cli(*args):
            return subprocess.run([str(binary),*args,'--port',str(self.port),'--environment',environment],
                                  cwd=ROOT,capture_output=True,text=True,timeout=15)
        help_result = subprocess.run([str(binary),'--help'],cwd=ROOT,capture_output=True,text=True,timeout=5)
        self.assertEqual(help_result.returncode,0,help_result.stderr)
        self.assertEqual(json.loads(help_result.stdout)['mode'],'local-only')
        missing_selector = cli('context')
        self.assertEqual(missing_selector.returncode,2)
        context = cli('context','--as','viewer')
        self.assertEqual(context.returncode,0,context.stderr)
        self.assertEqual(json.loads(context.stdout)['role'],'Viewer')
        with tempfile.TemporaryDirectory(dir=ROOT/'.local') as directory:
            source = Path(directory)/'input.json'
            source.write_text(json.dumps({'identity':self.prefix+'cli-station','modelRevisionId':'generic-ac@1',
                                         'targetRevisionId':'internal-reference@1'}))
            denied = cli('stations','create','--file',str(source),'--key',self.prefix+'cli-denied','--as','viewer')
            self.assertEqual(denied.returncode,2,denied.stdout)
            self.assertEqual(json.loads(denied.stderr)['error']['code'],'ACCESS_DENIED')
            self.assertEqual(denied.stdout,'')
            created = cli('stations','create','--file',str(source),'--key',self.prefix+'cli-create','--as','engineer')
            self.assertEqual(created.returncode,0,created.stderr)
            station = json.loads(created.stdout)
            replay = cli('stations','create','--file',str(source),'--key',self.prefix+'cli-create','--as','engineer')
            self.assertEqual(json.loads(replay.stdout)['id'],station['id'])
            source.write_text(json.dumps({'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':123}))
            passed = cli('runs','create','--file',str(source),'--key',self.prefix+'cli-run','--as','engineer','--wait','--timeout','10')
            self.assertEqual(passed.returncode,0,passed.stderr)
            run = json.loads(passed.stdout)
            self.assertEqual((run['state'],run['gate']),('Passed','Passed'))
            self.assertNotIn('evlab_dev=',passed.stdout+passed.stderr)
            frames = cli('traces','list','--run-id',run['id'],'--action','MeterValues','--as','viewer')
            self.assertEqual(frames.returncode,0,frames.stderr)
            self.assertEqual(len(json.loads(frames.stdout)['items']),2)
            exported = cli('runs','report','--id',run['id'],'--format','junit','--as','engineer')
            self.assertEqual(exported.returncode,0,exported.stderr)
            self.assertEqual(ET.fromstring(exported.stdout).find('testsuite').attrib['errors'],'0')
            source.write_text(json.dumps({'name':self.prefix+'cli-fail','steps':[{'kind':'connect'},
              {'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':123},
              {'kind':'assert-energy','value':150},{'kind':'local-stop'}]}))
            suite = cli('suites','create','--file',str(source),'--key',self.prefix+'cli-suite','--as','engineer')
            self.assertEqual(suite.returncode,0,suite.stderr)
            source.write_text(json.dumps({'stationId':station['id'],'suiteRevisionId':json.loads(suite.stdout)['revisionId'],'seed':123}))
            failed = cli('runs','create','--file',str(source),'--key',self.prefix+'cli-fail-run','--as','engineer','--wait','--timeout','10')
            self.assertEqual(failed.returncode,1,failed.stderr)
            self.assertEqual(json.loads(failed.stdout)['gate'],'Blocked')
            self.assertEqual(failed.stderr,'')
            cls=type(self)
            self.stop()
            cls.runner_enabled=False
            self.start()
            try:
                queued=cli('runs','create','--file',str(source),'--key',self.prefix+'cli-queued','--as','engineer')
                self.assertEqual(queued.returncode,0,queued.stderr)
                queued_id=json.loads(queued.stdout)['id']
                waiting=cli('runs','watch','--id',queued_id,'--timeout','1','--as','viewer')
                self.assertEqual(waiting.returncode,2,waiting.stdout)
                self.assertEqual(json.loads(waiting.stderr)['error']['code'],'WATCH_TIMEOUT')
                still_queued=self.request('GET',root+'/runs/'+queued_id,cookie=self.login())[2]
                self.assertEqual(still_queued['state'],'Queued')
                cancelled=cli('runs','cancel','--id',queued_id,'--as','engineer')
                self.assertEqual(cancelled.returncode,0,cancelled.stderr)
                self.assertEqual(json.loads(cancelled.stdout)['state'],'Cancelled')
            finally:
                self.stop()
                cls.runner_enabled=True
                self.start()

    def test_unobserved_energy_cannot_be_published_as_a_passing_assertion(self):
        result=self.request('POST','/v1/workspaces/pilot/environments/local/suites',
          {'name':self.prefix+'unobserved','steps':[{'kind':'connect'},{'kind':'assert-energy','value':0}]},
          cookie=self.login(),extra={'Idempotency-Key':self.prefix+'unobserved'})
        self.assertEqual(result[0],400,result)

    def test_internal_charging_captures_real_redacted_evidence(self):
        cookie = self.login()
        station = self.create('charging', cookie=cookie)[2]
        admitted = self.enqueue(station['id'], cookie)
        self.assertEqual(admitted[0], 202, admitted)
        run = self.wait_run(admitted[2]['id'], cookie)
        self.assertEqual(run['state'], 'Passed', run)
        self.assertEqual(run['cleanup'], 'Complete', run)
        self.assertEqual(run['gate'], 'Passed', run)
        baseline = json.loads((ROOT / 'docs/standards/ocpp16-baseline-candidate.json').read_text())
        self.assertEqual(run['snapshot']['baselineArchiveSha256'], baseline['bundle_sha256'])
        self.assertEqual(len(run['checks']), 6, run)
        self.assertTrue(all(check['passed'] and check['frameSequence'] for check in run['checks']), run)
        path = '/v1/workspaces/pilot/environments/local/runs/' + run['id']
        frames = self.request('GET', path + '/frames', cookie=cookie)[2]
        self.assertTrue(frames['redacted'])
        actions = [f['action'] for f in frames['items']]
        for action in ['BootNotification', 'Heartbeat', 'Authorize', 'StartTransaction', 'MeterValues', 'StopTransaction']:
            self.assertIn(action, actions)
        self.assertEqual(len(frames['items']), 20)
        self.assertTrue(all(f['schemaValid'] for f in frames['items']))
        self.assertNotIn('lab-' + run['id'][:12], json.dumps(frames))
        self.assertIn('[REDACTED:', json.dumps(frames))
        self.assertEqual(self.request('GET', path, cookie=self.login('viewer'))[0], 200)
        self.assertEqual(self.request('GET', path.replace('/pilot/', '/foreign/').replace('/local/', '/private/'), cookie=cookie)[0], 404)
        self.assertEqual(self.request('GET', '/v1/workspaces/pilot/environments/local/stations/' + station['id'], cookie=cookie)[2]['connectionState'], 'Disconnected')
        status, headers, exported = self.request('GET', path + '/report', cookie=cookie, web=True)
        self.assertEqual(status, 200, exported)
        self.assertEqual(exported['gate'], 'Passed')
        self.assertTrue(exported['evidenceComplete'])
        self.assertIn('attachment', headers['Content-Disposition'])
        self.assertNotIn('lab-' + run['id'][:12], json.dumps(exported))
        xml_report = self.request('GET', path + '/report?format=junit', cookie=cookie, parse_json=False)
        self.assertEqual(xml_report[0], 200, xml_report)
        suite = ET.fromstring(xml_report[2]).find('testsuite')
        self.assertEqual((suite.attrib['tests'], suite.attrib['failures'], suite.attrib['errors']), ('7', '0', '0'))
        self.assertEqual(self.request('GET', path + '/report', cookie=self.login('viewer'))[0], 403)
        try:
            local_db.sql("UPDATE evlab.export_grants SET active=false WHERE workspace_id='pilot' AND identity='engineer';", DB)
            self.assertEqual(self.request('GET', path, cookie=cookie)[0], 200)
            self.assertEqual(self.request('GET', path + '/report', cookie=cookie)[0], 403)
        finally:
            local_db.sql("UPDATE evlab.export_grants SET active=true WHERE workspace_id='pilot' AND identity='engineer';", DB)

    def test_capture_inventory_blocks_missing_frames_and_mismatched_pairs(self):
        cookie = self.login()
        station = self.create('integrity', cookie=cookie)[2]
        run = self.wait_run(self.enqueue(station['id'], cookie)[2]['id'], cookie)
        self.assertEqual((run['state'], run['gate'], run['captureIntegrity']), ('Passed', 'Passed', 'Complete'), run)
        self.assertEqual((run['expectedFrameCount'], run['expectedCheckCount']), (20, 6))
        root = '/v1/workspaces/pilot/environments/local'
        path = root + '/runs/' + run['id']
        frames = self.request('GET', path + '/frames', cookie=cookie)[2]['items']
        frame = next(f for f in frames if f['action'] == 'StatusNotification' and f['direction'] == 'in')
        sequence = int(frame['sequence'])
        # Same inventory count, wrong request/response correlation: still blocked.
        try:
            local_db.sql(f"UPDATE evlab.frames SET wire=jsonb_set(wire,'{{1}}','\"fixture-unmatched-response\"'::jsonb) WHERE sequence={sequence};", DB)
            changed = self.request('GET', path, cookie=cookie)[2]
            self.assertEqual((changed['state'], changed['recordedGate'], changed['gate'], changed['captureIntegrity']),
                             ('Passed', 'Passed', 'Blocked', 'Incomplete'), changed)
            listing = self.request('GET', root + '/runs', cookie=cookie)[2]['items']
            self.assertEqual(next(row for row in listing if row['id'] == run['id'])['gate'], 'Blocked')
            report = self.request('GET', path + '/report', cookie=cookie)[2]
            self.assertFalse(report['evidenceComplete'], report)
            self.assertEqual(report['gate'], 'Blocked')
        finally:
            original = json.dumps(frame['wire']).replace("'", "''")
            local_db.sql(f"UPDATE evlab.frames SET wire='{original}'::jsonb WHERE sequence={sequence};", DB)
        self.assertEqual(self.request('GET', path, cookie=cookie)[2]['gate'], 'Passed')
        before = self.request('GET', root + '/analytics', cookie=cookie)[2]['summary']
        # Remove an unasserted frame: retained assertion references alone cannot pass.
        local_db.sql(f'DELETE FROM evlab.frames WHERE sequence={sequence};', DB)
        changed = self.request('GET', path, cookie=cookie)[2]
        self.assertEqual((changed['state'], changed['gate'], changed['captureIntegrity']), ('Passed', 'Blocked', 'Incomplete'))
        after = self.request('GET', root + '/analytics', cookie=cookie)[2]['summary']
        self.assertEqual(after['passed'], before['passed'])
        self.assertEqual(after['currentPassedGates'], before['currentPassedGates'] - 1)
        xml = self.request('GET', path + '/report?format=junit', cookie=cookie, parse_json=False)[2]
        self.assertEqual(ET.fromstring(xml).find('testsuite').attrib['errors'], '1')

    def test_missing_required_assertion_and_legacy_inventory_are_unverified(self):
        cookie = self.login()
        station = self.create('assertion-inventory', cookie=cookie)[2]
        run = self.wait_run(self.enqueue(station['id'], cookie)[2]['id'], cookie)
        path = '/v1/workspaces/pilot/environments/local/runs/' + run['id']
        local_db.sql(f"DELETE FROM evlab.run_checks WHERE run_id='{run['id']}' AND title='Heartbeat provides a valid clock';", DB)
        changed = self.request('GET', path, cookie=cookie)[2]
        self.assertEqual((changed['gate'], changed['captureIntegrity']), ('Blocked', 'Incomplete'), changed)
        local_db.sql(f"UPDATE evlab.runs SET expected_frame_count=NULL,expected_check_count=NULL WHERE id='{run['id']}';", DB)
        unsealed = self.request('GET', path, cookie=cookie)[2]
        # Clearing wire counts cannot downgrade a new-policy run to legacy or
        # erase the independent missing required assertion.
        self.assertEqual(local_db.sql(f"SELECT status FROM evlab.run_capture_integrity WHERE id='{run['id']}';", DB),'Unverified')
        self.assertEqual((unsealed['state'], unsealed['recordedGate'], unsealed['gate'], unsealed['captureIntegrity']),
                         ('Passed', 'Passed', 'Blocked', 'Incomplete'), unsealed)
        self.assertEqual(unsealed['assertionCoverage']['missingRequired'],1)

    def persistence_fault(self, station_identity, *, table, predicate):
        # Real PostgreSQL errors at the selected persistence boundary. Names are
        # random internal fixtures; this trigger affects only this test station.
        function = 'fixture_fault_' + uuid.uuid4().hex[:12]
        local_db.sql(f"""CREATE FUNCTION evlab.{function}() RETURNS trigger LANGUAGE plpgsql AS $$
          BEGIN
            IF {predicate} AND EXISTS(SELECT 1 FROM evlab.runs r JOIN evlab.stations s
              ON (s.workspace_id,s.environment_id,s.id)=(r.workspace_id,r.environment_id,r.station_id)
              WHERE r.id=NEW.run_id AND s.identity='{station_identity}') THEN
              RAISE EXCEPTION 'Deliberate isolated test persistence fault';
            END IF;
            RETURN NEW;
          END; $$;
          CREATE TRIGGER {function} BEFORE INSERT ON evlab.{table}
            FOR EACH ROW EXECUTE FUNCTION evlab.{function}();""", DB)
        return function

    def test_assertion_persistence_failure_cleans_up_known_transaction(self):
        cookie = self.login()
        station = self.create('assertion-store-fault', cookie=cookie)[2]
        fault = self.persistence_fault(station['identity'], table='run_checks', predicate="NEW.title='Transaction accepted'")
        try:
            run = self.wait_run(self.enqueue(station['id'], cookie)[2]['id'], cookie)
            self.assertEqual((run['state'], run['cleanup'], run['gate']), ('InfrastructureError', 'Complete', 'Blocked'), run)
            frames = self.request('GET', '/v1/workspaces/pilot/environments/local/runs/' + run['id'] + '/frames', cookie=cookie)[2]['items']
            self.assertEqual(len([f for f in frames if f['action'] == 'StopTransaction']), 2, frames)
            self.assertEqual(run['captureIntegrity'], 'Incomplete')
        finally:
            local_db.sql(f'DROP TRIGGER {fault} ON evlab.run_checks; DROP FUNCTION evlab.{fault}();', DB)

    def test_lost_transaction_acknowledgment_never_claims_complete_cleanup(self):
        cookie = self.login()
        for action in ('StartTransaction', 'StopTransaction'):
            station = self.create('lost-ack-' + action.lower(), cookie=cookie)[2]
            fault = self.persistence_fault(station['identity'], table='frames', predicate=f"NEW.action='{action}' AND NEW.direction='in'")
            try:
                run = self.wait_run(self.enqueue(station['id'], cookie)[2]['id'], cookie)
                self.assertEqual((run['state'], run['cleanup'], run['gate']), ('InfrastructureError', 'Uncertain', 'Blocked'), run)
                path = '/v1/workspaces/pilot/environments/local/runs/' + run['id']
                frames = self.request('GET', path + '/frames', cookie=cookie)[2]['items']
                self.assertEqual(len([f for f in frames if f['action'] == action and f['direction'] == 'out']), 1)
                self.assertFalse(self.request('GET', path + '/report', cookie=cookie)[2]['evidenceComplete'])
                observed = self.request('GET', '/v1/workspaces/pilot/environments/local/stations/' + station['id'], cookie=cookie)[2]
                self.assertEqual(observed['connectionState'], 'Unknown')
            finally:
                local_db.sql(f'DROP TRIGGER {fault} ON evlab.frames; DROP FUNCTION evlab.{fault}();', DB)

    def test_active_transaction_cancel_revoke_and_worker_loss(self):
        root = '/v1/workspaces/pilot/environments/local'
        for mode in ('cancel', 'revoke', 'restart'):
            owner, admin = self.login(), self.login('admin')
            definition = {'name': self.prefix + 'recovery-' + mode, 'steps': [
                {'kind': 'connect'}, {'kind': 'authorize'}, {'kind': 'local-start'},
                {'kind': 'wait', 'value': 30000}, {'kind': 'meter', 'value': 123},
                {'kind': 'assert-energy', 'value': 123}, {'kind': 'local-stop'}]}
            status, _, suite = self.request('POST', root + '/suites', definition, cookie=owner,
                                            extra={'Idempotency-Key': self.prefix + 'recovery-suite-' + mode})
            self.assertEqual(status, 201, suite)
            station = self.create('active-recovery-' + mode, cookie=owner)[2]
            admitted = self.enqueue(station['id'], owner, suite['revisionId'])
            self.assertEqual(admitted[0], 202, admitted)
            path = root + '/runs/' + admitted[2]['id']
            for _ in range(60):
                frames = self.request('GET', path + '/frames', cookie=admin)[2]['items']
                if any(f['action'] == 'StartTransaction' and f['direction'] == 'in' for f in frames):
                    break
                time.sleep(.05)
            else:
                self.fail('The active transaction was not observed before the test intervention')
            started = time.monotonic()
            try:
                if mode == 'cancel':
                    self.assertEqual(self.request('POST', path + '/cancel', {}, cookie=owner)[0], 200)
                elif mode == 'revoke':
                    local_db.sql("UPDATE evlab.members SET active=false WHERE workspace_id='pilot' AND identity='engineer';", DB)
                else:
                    self.stop()
                    local_db.sql(f"UPDATE evlab.runs SET lease_until=now()-INTERVAL '1 second' WHERE id='{admitted[2]['id']}';", DB)
                    self.start()
                    admin = self.login('admin')
                run = self.wait_run(admitted[2]['id'], admin)
                self.assertLess(time.monotonic() - started, 8, run)
                expected = ('Cancelled', 'Complete') if mode == 'cancel' else (
                    ('InfrastructureError', 'Complete') if mode == 'revoke' else ('InfrastructureError', 'Uncertain'))
                self.assertEqual((run['state'], run['cleanup']), expected, run)
                self.assertEqual(run['gate'], 'Blocked')
                if mode == 'cancel':
                    self.assertEqual(run['reason'], 'RUN_CANCELLED')
                    again = self.request('POST', path + '/cancel', {}, cookie=owner)[2]
                    self.assertEqual((again['state'], again['cleanup']), expected)
                frames = self.request('GET', path + '/frames', cookie=admin)[2]['items']
                self.assertFalse(any(f['action'] == 'MeterValues' for f in frames), frames)
                stops = [f for f in frames if f['action'] == 'StopTransaction' and f['direction'] == 'out']
                self.assertEqual(len(stops), 0 if mode == 'restart' else 1, frames)
                self.assertFalse(self.request('GET', path + '/report', cookie=admin)[2]['evidenceComplete'])
            finally:
                local_db.sql("UPDATE evlab.members SET active=true WHERE workspace_id='pilot' AND identity='engineer';", DB)
                if self.process.poll() is not None:
                    self.start()

    def test_run_snapshot_concurrent_retry_and_response_loss(self):
        cookie = self.login()
        root = '/v1/workspaces/pilot/environments/local'
        model_body = {'name': self.prefix + 'immutable-model', 'kind': 'AC', 'maxPowerKw': 7.4, 'connectorType': 'Type2'}
        model = self.request('POST', root + '/models', model_body, cookie=cookie,
                             extra={'Idempotency-Key': self.prefix + 'immutable-model'})[2]
        station = self.create('snapshot-retry', cookie=cookie, extra_body={'modelRevisionId': model['revisionId']})[2]
        definition = {'name': self.prefix + 'immutable-suite', 'steps': [
            {'kind': 'connect'}, {'kind': 'heartbeat'}, {'kind': 'authorize'}, {'kind': 'local-start'},
            {'kind': 'meter', 'value': 123}, {'kind': 'assert-energy', 'value': 123}, {'kind': 'local-stop'}]}
        suite = self.request('POST', root + '/suites', definition, cookie=cookie,
                             extra={'Idempotency-Key': self.prefix + 'immutable-suite'})[2]
        key = self.prefix + 'one-logical-run'
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            replies = list(pool.map(lambda _: self.enqueue(station['id'], cookie, suite['revisionId'], key), range(6)))
        self.assertTrue(all(reply[0] == 202 for reply in replies), replies)
        self.assertEqual(len({reply[2]['id'] for reply in replies}), 1)
        run_id = replies[0][2]['id']
        self.assertEqual(self.request('POST', root + '/models/' + model['revisionId'] + '/revisions',
            {**model_body, 'maxPowerKw': 22}, cookie=cookie, extra={'Idempotency-Key': self.prefix + 'future-model'})[0], 201)
        changed = {**definition, 'name': self.prefix + 'future-suite', 'steps': [
            {'kind': 'connect'}, {'kind': 'authorize'}, {'kind': 'local-start'},
            {'kind': 'meter', 'value': 999}, {'kind': 'assert-energy', 'value': 999}, {'kind': 'local-stop'}]}
        self.assertEqual(self.request('POST', root + '/suites/' + suite['revisionId'] + '/revisions', changed,
            cookie=cookie, extra={'Idempotency-Key': self.prefix + 'future-suite'})[0], 201)
        run = self.wait_run(run_id, cookie)
        self.assertEqual((run['state'], run['gate']), ('Passed', 'Passed'), run)
        snapshot = run['snapshot']
        self.assertEqual(snapshot['station']['configuration']['maxPowerKw'], 7.4)
        self.assertEqual(snapshot['station']['model_revision_id'], model['revisionId'])
        self.assertEqual(snapshot['suite']['revision_id'], suite['revisionId'])
        self.assertEqual(snapshot['suite']['definition']['steps'], definition['steps'])
        self.assertEqual(snapshot['seed'], 123)
        self.assertTrue(all(snapshot.get(field) for field in ('engineRevision', 'baselineArchiveSha256', 'policyRevision', 'limits')))
        self.assertNotIn('authority', snapshot)
        changed_seed = self.request('POST', root + '/runs', {'stationId': station['id'], 'suiteRevisionId': suite['revisionId'], 'seed': 124},
                                    cookie=cookie, extra={'Idempotency-Key': key})
        self.assertEqual((changed_seed[0], changed_seed[2]['error']['code']), (409, 'IDEMPOTENCY_CONFLICT'))
        count = local_db.sql(f"SELECT count(*) FROM evlab.audit WHERE resource_id='{run_id}' AND action='run.created';", DB)
        self.assertEqual(count, '1')
        # Lose the HTTP response after the complete request is written. Retrying
        # the same logical request must recover its one persisted run.
        second = self.create('response-lost', cookie=cookie)[2]
        lost_key = self.prefix + 'lost-response-run'
        body = {'stationId': second['id'], 'suiteRevisionId': 'local-charge@1', 'seed': 123}
        connection = http.client.HTTPConnection('127.0.0.1', self.port, timeout=3)
        connection.request('POST', root + '/runs', json.dumps(body), {'Origin': self.origin, 'Content-Type': 'application/json',
            'Cookie': cookie, 'Idempotency-Key': lost_key})
        connection.close()
        retry = self.enqueue(second['id'], cookie, key=lost_key)
        self.assertEqual(retry[0], 202, retry)
        self.assertEqual(self.wait_run(retry[2]['id'], cookie)['gate'], 'Passed')
        result = local_db.sql(f"SELECT count(*) FROM evlab.runs WHERE station_id='{second['id']}';", DB)
        self.assertEqual(result, '1')

    def test_failed_energy_assertion_blocks_gate(self):
        cookie = self.login()
        station = self.create('failed-energy', cookie=cookie)[2]
        definition = {'name': self.prefix + 'failed-energy <&"', 'steps': [
            {'kind': 'connect'}, {'kind': 'authorize'}, {'kind': 'local-start'},
            {'kind': 'meter', 'value': 123}, {'kind': 'assert-energy', 'value': 150}, {'kind': 'local-stop'}]}
        created = self.request('POST', '/v1/workspaces/pilot/environments/local/suites', definition,
                               cookie=cookie, extra={'Idempotency-Key': self.prefix + 'suite-fail'})
        self.assertEqual(created[0], 201, created)
        run = self.wait_run(self.enqueue(station['id'], cookie, created[2]['revisionId'])[2]['id'], cookie)
        self.assertEqual((run['state'], run['gate'], run['cleanup']), ('Failed', 'Blocked', 'Complete'), run)
        failure = [c for c in run['checks'] if not c['passed']]
        self.assertEqual(len(failure), 1)
        self.assertEqual((failure[0]['expected'], failure[0]['actual']), (150, 123))
        frames = self.request('GET', '/v1/workspaces/pilot/environments/local/runs/' + run['id'] + '/frames', cookie=cookie)[2]['items']
        evidence = next(f for f in frames if str(f['sequence']) == str(failure[0]['frameSequence']))
        self.assertEqual(evidence['action'], 'MeterValues')
        self.assertEqual(evidence['wire'][0], 2)
        xml_report = self.request('GET', '/v1/workspaces/pilot/environments/local/runs/' + run['id'] + '/report?format=junit',
                                  cookie=cookie, parse_json=False)
        self.assertEqual(xml_report[0], 200, xml_report)
        suite = ET.fromstring(xml_report[2]).find('testsuite')
        self.assertEqual(suite.attrib['name'], definition['name'])
        self.assertEqual((suite.attrib['failures'], suite.attrib['errors']), ('1', '1'))

    def test_offline_schema_validation_is_scoped_and_strict(self):
        cookie = self.login('viewer')
        path = '/v1/workspaces/pilot/environments/local/protocol/validate'
        good = [2, 'boot', 'BootNotification', {'chargePointVendor': 'Lab', 'chargePointModel': 'AC'}]
        self.assertTrue(self.request('POST', path, {'frame': good}, cookie=cookie)[2]['valid'])
        for frame in [[2, 'boot', 'BootNotification', {'chargePointVendor': 'Lab'}],
                      [2, 'x', 'Heartbeat', {'extra': True}],
                      [2, 'x', 'UnknownAction', {}], [3, 'id', {}],
                      [2, 'x' * 37, 'Heartbeat', {}]]:
            result = self.request('POST', path, {'frame': frame}, cookie=cookie)
            self.assertEqual(result[0], 200, result)
            self.assertFalse(result[2]['valid'], result)
        response = [3, 'boot', {'status': 'Accepted', 'currentTime': 'not-a-date', 'interval': 60}]
        self.assertFalse(self.request('POST', path, {'frame': response, 'action': 'BootNotification'}, cookie=cookie)[2]['valid'])
        self.assertEqual(self.request('POST', path.replace('/pilot/', '/foreign/').replace('/local/', '/private/'), {'frame': good}, cookie=cookie)[0], 404)

    def test_expected_registration_and_authorization_rejection(self):
        cookie = self.login()
        profiles = [({'bootStatus': 'Rejected'}, [{'kind': 'connect', 'expect': 'Rejected'}]),
                    ({'bootStatus': 'Pending'}, [{'kind': 'connect', 'expect': 'Pending'}]),
                    ({'authorizeStatus': 'Invalid'}, [{'kind': 'connect'}, {'kind': 'authorize', 'expect': 'Invalid'}])]
        for index, (profile, steps) in enumerate(profiles):
            station = self.create('expected-reject-' + str(index), cookie=cookie)[2]
            suite = self.request('POST', '/v1/workspaces/pilot/environments/local/suites',
                                 {'name': self.prefix + 'reject-' + str(index), 'reference': profile, 'steps': steps},
                                 cookie=cookie, extra={'Idempotency-Key': self.prefix + 'reject-suite-' + str(index)})
            self.assertEqual(suite[0], 201, suite)
            run = self.wait_run(self.enqueue(station['id'], cookie, suite[2]['revisionId'])[2]['id'], cookie)
            self.assertEqual((run['state'], run['gate']), ('Passed', 'Passed'), run)
            frames = self.request('GET', '/v1/workspaces/pilot/environments/local/runs/' + run['id'] + '/frames', cookie=cookie)[2]['items']
            self.assertNotIn('StartTransaction', [f['action'] for f in frames])

    def test_suite_validation_and_role_boundaries(self):
        cookie = self.login()
        path = '/v1/workspaces/pilot/environments/local/suites'
        for steps in [[{'kind': 'meter', 'value': 1}], [{'kind': 'connect', 'url': 'https://external.example'}],
                      [{'kind': 'connect'}, {'kind': 'loop'}], [{'kind': 'connect'}, {'kind': 'meter', 'value': -1}]]:
            self.assertEqual(self.request('POST', path, {'name': 'Invalid suite', 'steps': steps}, cookie=cookie,
                                         extra={'Idempotency-Key': self.prefix + uuid.uuid4().hex})[0], 400)
        viewer = self.login('viewer')
        self.assertEqual(self.request('POST', path, {'name': 'Denied', 'steps': [{'kind': 'connect'}]},
                                      cookie=viewer, extra={'Idempotency-Key': self.prefix + 'denied-suite'})[0], 403)
        station = self.create('viewer-run-denied', cookie=cookie)[2]
        self.assertEqual(self.enqueue(station['id'], viewer)[0], 403)

    def test_suite_cursor_binding_and_precision(self):
        cookie = self.login()
        path = '/v1/workspaces/pilot/environments/local/suites'
        for index in range(3):
            self.assertEqual(self.request('POST', path, {'name': self.prefix + 'page-' + str(index),
              'steps': [{'kind': 'connect'}]}, cookie=cookie,
              extra={'Idempotency-Key': self.prefix + 'suite-page-' + str(index)})[0], 201)
        one = self.request('GET', path + '?limit=1', cookie=cookie)[2]
        two = self.request('GET', path + '?limit=1&cursor=' + one['nextCursor'], cookie=cookie)[2]
        self.assertNotEqual(one['items'][0]['revisionId'], two['items'][0]['revisionId'])
        self.assertNotIn('_cursorTime', one['items'][0])
        self.assertEqual(self.request('GET', path.replace('/suites', '/runs') + '?cursor=' + one['nextCursor'], cookie=cookie)[0], 400)
        self.assertEqual(self.request('GET', path + '?cursor=' + one['nextCursor'], cookie=self.login('viewer'))[0], 400)
        self.assertEqual(self.request('GET', path + '?limit=201', cookie=cookie)[0], 400)

    def test_workspace_run_capacity_and_queue_deadline(self):
        cls = type(self)
        self.stop()
        cls.runner_enabled = False
        self.start()
        try:
            cookie = self.login()
            ids = []
            for index in range(4):
                station = self.create('capacity-' + str(index), cookie=cookie)[2]
                ids.append(self.enqueue(station['id'], cookie)[2]['id'])
            local_db.sql(f"UPDATE evlab.runs SET state='Running',fence='capacity-fixture',"
                         f"lease_until=now()+INTERVAL '1 minute' WHERE id IN ('{ids[0]}','{ids[1]}'); "
                         f"UPDATE evlab.runs SET created_at=now()-INTERVAL '121 seconds' WHERE id='{ids[3]}';", DB)
            self.stop()
            cls.runner_enabled = True
            self.start()
            cookie = self.login()
            expired = self.wait_run(ids[3], cookie)
            self.assertEqual((expired['state'], expired['cleanup'], expired['gate']), ('TimedOut', 'Complete', 'Blocked'))
            self.assertEqual(expired['reason'], 'QUEUE_WAIT_EXPIRED')
            queued = self.request('GET', '/v1/workspaces/pilot/environments/local/runs/' + ids[2], cookie=cookie)[2]
            self.assertEqual(queued['state'], 'Queued')
            cancelled = self.request('POST', '/v1/workspaces/pilot/environments/local/runs/' + ids[2] + '/cancel', {}, cookie=cookie)
            self.assertEqual(cancelled[2]['state'], 'Cancelled')
        finally:
            if not cls.runner_enabled:
                self.stop()
                cls.runner_enabled = True
                self.start()

    def test_queued_run_retry_cancel_and_restart_recovery(self):
        cls = type(self)
        self.stop()
        cls.runner_enabled = False
        self.start()
        try:
            cookie = self.login()
            station = self.create('queued', cookie=cookie)[2]
            key = self.prefix + 'queue-retry'
            with concurrent.futures.ThreadPoolExecutor(max_workers=6) as executor:
                results = list(executor.map(lambda _: self.enqueue(station['id'], cookie, key=key), range(6)))
            self.assertTrue(all(item[0] == 202 for item in results), results)
            ids = {item[2]['id'] for item in results}
            self.assertEqual(len(ids), 1)
            run_id = ids.pop()
            self.assertEqual(self.enqueue(station['id'], cookie)[0], 409)
            path = '/v1/workspaces/pilot/environments/local/runs/' + run_id
            self.assertEqual(self.request('POST', path + '/cancel', {}, cookie=self.login('viewer'))[0], 403)
            cancelled = self.request('POST', path + '/cancel', {}, cookie=cookie)
            self.assertEqual(cancelled[2]['state'], 'Cancelled', cancelled)
            self.assertEqual(cancelled[2]['cleanup'], 'Complete')
            # A second run represents interrupted work; no protocol operation may be replayed.
            interrupted = self.enqueue(station['id'], cookie)[2]['id']
            local_db.sql(f"UPDATE evlab.runs SET state='Running',fence='interrupted-fixture',"
                         f"lease_until=now()-INTERVAL '1 second' WHERE id='{interrupted}';", DB)
            self.stop()
            cls.runner_enabled = True
            self.start()
            cookie = self.login()
            recovered = self.wait_run(interrupted, cookie)
            self.assertEqual((recovered['state'], recovered['cleanup'], recovered['gate']),
                             ('InfrastructureError', 'Uncertain', 'Blocked'), recovered)
            self.assertEqual(recovered['reason'], 'WORKER_LEASE_EXPIRED')
            self.assertEqual(self.request('GET', '/v1/workspaces/pilot/environments/local/runs/' + interrupted + '/frames', cookie=cookie)[2]['items'], [])
        finally:
            if not cls.runner_enabled:
                self.stop()
                cls.runner_enabled = True
                self.start()

    def test_pagination_and_cursor_scope(self):
        cookie = self.login()
        for i in range(3):
            self.assertEqual(self.create('page-' + str(i), cookie=cookie)[0], 201)
        path = '/v1/workspaces/pilot/environments/local/stations'
        first = self.request('GET', path + '?limit=1', cookie=cookie)[2]
        self.assertEqual(len(first['items']), 1)
        self.assertTrue(first['nextCursor'])
        second = self.request('GET', path + '?limit=1&cursor=' + first['nextCursor'], cookie=cookie)[2]
        self.assertNotEqual(first['items'][0]['id'], second['items'][0]['id'])
        self.assertEqual(self.request('GET', path + '?limit=1&identity=changed&cursor=' + first['nextCursor'],
                                      cookie=cookie)[0], 400)
        self.assertEqual(self.request('GET', path + '?cursor=' + first['nextCursor'],
                                      cookie=self.login('admin'))[0], 400)
        self.assertEqual(self.request('GET', path + '?limit=201', cookie=cookie)[0], 400)

    def test_membership_revocation_and_logout(self):
        cookie = self.login('viewer')
        try:
            local_db.sql("UPDATE evlab.members SET active=false WHERE workspace_id='pilot' AND identity='viewer';", DB)
            self.assertEqual(self.request('GET', '/v1/workspaces/pilot/environments/local/stations', cookie=cookie)[0], 404)
        finally:
            local_db.sql("UPDATE evlab.members SET active=true WHERE workspace_id='pilot' AND identity='viewer';", DB)
        self.assertEqual(self.request('POST', '/api/dev/logout', {}, cookie=cookie)[0], 200)
        self.assertEqual(self.request('GET', '/v1/workspaces', cookie=cookie)[0], 401)

    def test_proxy_uses_native_auth_and_persistence(self):
        self.assertEqual(self.request('GET', '/api/status', web=True)[2]['controlApi'], 'available')
        status, headers, _ = self.request('POST', '/api/dev/session', {'identity': 'engineer'}, web=True)
        self.assertEqual(status, 200)
        cookie = headers['Set-Cookie'].split(';')[0]
        self.assertEqual(self.request('GET', '/api/dev/session', cookie=cookie, web=True)[2]['identity'], 'engineer')
        self.assertEqual(self.request('GET', '/v1/workspaces', cookie=cookie, web=True)[0], 200)
        self.assertEqual(self.request('POST', '/api/dev/session', {'identity': 'admin'},
                                      extra={'Origin': 'https://attacker.example'}, web=True)[0], 403)
        self.assertEqual(self.request('POST', '/api/dev/session', {'identity': 'admin'},
                                      extra={'Host': 'attacker.example'}, web=True)[0], 403)

    def test_requires_explicit_local_mode(self):
        env = dict(os.environ)
        env.pop('LAB_MODE', None)
        result = subprocess.run([str(ROOT / '.local/native/control-api')], env=env,
                                capture_output=True, text=True, timeout=5)
        self.assertNotEqual(result.returncode, 0)

    def test_expired_idempotency_key_requires_review(self):
        cookie = self.login()
        key = self.prefix + 'expired'
        self.assertEqual(self.create('expired', key, cookie)[0], 201)
        local_db.sql(f"UPDATE evlab.idempotency SET created_at=now()-INTERVAL '2 days' WHERE key='{key}';", DB)
        result = self.create('expired', key, cookie)
        self.assertEqual(result[0], 409)
        self.assertEqual(result[2]['error']['code'], 'STATE_CONFLICT')


if __name__ == '__main__':
    unittest.main()
