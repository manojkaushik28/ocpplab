"""DEV-011: actual native/API/database failures at durable job boundaries.

Pause triggers/advisory locks exist only in the disposable database. The product
has no test hook or public fault-injection route. No missing frame is fabricated.
"""
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

class Holder:
    def __init__(self,lab,sql):
        self.lab=lab;self.path=lab.output/('holder-'+uuid.uuid4().hex+'.log');self.stream=self.path.open('w')
        self.process=subprocess.Popen([lab.db.tool('psql'),'-X','-w','-q','-A','-t','-h','127.0.0.1','-p',lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=self.stream,stderr=subprocess.STDOUT,text=True)
        self.process.stdin.write("BEGIN; "+sql+"; SELECT 'OWNED-HOLD-READY';\n");self.process.stdin.flush()
        for _ in range(100):
            if 'OWNED-HOLD-READY' in self.path.read_text():break
            if self.process.poll() is not None:raise RuntimeError('Owned lock holder exited.')
            time.sleep(.02)
        else:raise RuntimeError('Owned lock holder did not start.')
    def release(self,commit=False):
        if self.process.poll() is None:
            try:self.process.stdin.write(('COMMIT' if commit else 'ROLLBACK')+';\n');self.process.stdin.close()
            except (OSError,BrokenPipeError):pass
            try:self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:self.process.terminate();self.process.wait(timeout=3)
        self.stream.close()

class JobRecovery(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.lab.runner_enabled=False;cls.addClassCleanup(cls.lab.close);cls.lab.initialize()
    def setUp(self):
        self.lab.runner_enabled=False;self.restart();self.workspace='jobs-'+uuid.uuid4().hex[:12];self.base=f'/v1/workspaces/{self.workspace}/environments/local'
        w=self.workspace
        self.lab.sql(f"""BEGIN;
         INSERT INTO evlab.workspaces(id,name) VALUES('{w}','Owned job recovery');
         INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{w}','engineering','Engineering');
         INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{w}','local','engineering','Local');
         INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{w}','engineer','Operator');
         INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind)
          SELECT '{w}','local',revision_id,name,protocol,configuration,model_id,kind FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1';
         INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES('{w}','local','internal-reference@1','Internal reference CSMS','internal');
         INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id)
          SELECT '{w}','local',revision_id,name,definition,'engineer',series_id FROM evlab.suites WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='local-charge@1';COMMIT;""")
        self.key='job-'+uuid.uuid4().hex
        self.station=self.call('POST',self.base+'/stations',{'identity':'JOB-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)['id']
        self.input={'stationId':self.station,'suiteRevisionId':'local-charge@1','seed':1}
    def call(self,method,path,body=None,status=200,key=None):
        result=self.lab.request(method,path,body,key=key or uuid.uuid4().hex)
        self.assertEqual(result[0],status,result[2]);return result[2]
    def restart(self,runner=None):
        self.lab.stop_api()
        if runner is not None:self.lab.runner_enabled=runner
        self.lab.start_api()
    def kill(self):
        self.lab.process.kill();self.lab.process.wait(timeout=5);self.lab.stop_api()
    def wait(self,read,predicate):
        for _ in range(160):
            value=read()
            if predicate(value):return value
            time.sleep(.03)
        self.fail('Owned job recovery boundary was not observed.')
    def admit(self):return self.call('POST',self.base+'/runs',self.input,202,self.key)
    def finished(self,id):return self.wait(lambda:self.call('GET',self.base+'/runs/'+id),lambda r:r['state'] not in ('Queued','Running'))
    def sql_count(self,table,extra=''):return int(self.lab.sql(f"SELECT count(*) FROM evlab.{table} WHERE workspace_id='{self.workspace}' {extra};"))
    def assert_atomic(self,count):
        for table in ('runs','run_reservations','idempotency'):
            extra="AND operation='runs.create'" if table=='idempotency' else ''
            self.assertEqual(self.sql_count(table,extra),count,table)
        self.assertEqual(self.sql_count('events',"AND kind='run.queued'"),count)
    def pause(self,table,event,condition):
        key=uuid.uuid4().int%(2**62);holder=Holder(self.lab,f'SELECT pg_advisory_xact_lock({key})')
        self.lab.sql(f"""CREATE FUNCTION evlab.owned_job_pause() RETURNS trigger LANGUAGE plpgsql AS $pause$
         BEGIN IF NEW.workspace_id='{self.workspace}' AND ({condition}) THEN PERFORM pg_advisory_xact_lock({key}); END IF;RETURN NEW;END $pause$;
         CREATE TRIGGER zz_owned_job_pause AFTER {event} ON evlab.{table} FOR EACH ROW EXECUTE FUNCTION evlab.owned_job_pause();""")
        return holder
    def unpause(self,holder,table):
        holder.release();self.lab.sql(f'DROP TRIGGER IF EXISTS zz_owned_job_pause ON evlab.{table}; DROP FUNCTION IF EXISTS evlab.owned_job_pause();')
    def blocked(self):
        self.wait(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event='advisory';"),lambda count:int(count)>0)
    def recover(self,id):
        self.lab.sql(f"UPDATE evlab.runs SET lease_until=clock_timestamp()-INTERVAL '1 second' WHERE workspace_id='{self.workspace}' AND id='{id}';")
        self.restart(True);result=self.finished(id)
        self.assertEqual((result['state'],result['reason'],result['cleanup'],result['gate']),('InfrastructureError','WORKER_LEASE_EXPIRED','Uncertain','Blocked'))
        self.assertEqual(self.admit()['id'],id);self.assert_atomic(1)
        return result
    def test_01_kill_uncommitted_admission_rolls_back_job_snapshot_reservation_and_event(self):
        holder=self.pause('runs','INSERT','true')
        with ThreadPoolExecutor(max_workers=1) as pool:
            request=pool.submit(self.lab.request,'POST',self.base+'/runs',self.input,key=self.key)
            try:self.blocked();self.assert_atomic(0);self.kill()
            finally:self.unpause(holder,'runs')
            try:request.result(timeout=5)
            except (OSError,http.client.HTTPException):pass
        self.assert_atomic(0);self.restart(False);run=self.admit();self.assert_atomic(1)
        self.restart(True);self.assertEqual(self.finished(run['id'])['state'],'Passed')
    def test_02_committed_unread_response_recovers_original_admission(self):
        connection=socket.create_connection(('127.0.0.1',self.lab.port),timeout=5)
        body=json.dumps(self.input).encode();headers=f'POST {self.base}/runs HTTP/1.1\r\nHost: 127.0.0.1:{self.lab.port}\r\nOrigin: {self.lab.origin}\r\nCookie: {self.lab.cookies["engineer"]}\r\nContent-Type: application/json\r\nIdempotency-Key: {self.key}\r\nContent-Length: {len(body)}\r\n\r\n'
        connection.sendall(headers.encode()+body)
        self.wait(lambda:self.sql_count('runs'),lambda n:n==1);self.assert_atomic(1)
        id=self.lab.sql(f"SELECT id FROM evlab.runs WHERE workspace_id='{self.workspace}';")
        self.kill();connection.close();self.restart(False)
        self.assertEqual(self.admit()['id'],id);self.assert_atomic(1)
        self.restart(True);self.assertEqual(self.finished(id)['state'],'Passed')
    def test_03_uncommitted_claim_is_not_published_or_duplicated(self):
        run=self.admit();holder=self.pause('runs','UPDATE OF state',"NEW.state='Running'")
        try:self.restart(True);self.blocked();self.kill()
        finally:self.unpause(holder,'runs')
        self.assertEqual(self.lab.sql(f"SELECT state FROM evlab.runs WHERE id='{run['id']}';"),'Queued')
        self.assertEqual(self.sql_count('events',"AND kind='run.started'"),0)
        self.restart(True);self.assertEqual(self.finished(run['id'])['state'],'Passed');self.assertEqual(self.sql_count('events',"AND kind='run.started'"),1)
    def test_04_claim_commit_before_online_commit_is_not_replayed(self):
        run=self.admit();holder=self.pause('run_reservations','UPDATE OF online_reserved_at','NEW.online_reserved_at IS NOT NULL AND OLD.online_reserved_at IS NULL')
        try:self.restart(True);self.blocked();self.assertEqual(self.sql_count('frames'),0);self.kill()
        finally:self.unpause(holder,'run_reservations')
        self.recover(run['id']);self.assertEqual(self.sql_count('frames'),0)
    def test_05_outgoing_capture_commit_failure_sends_no_boot_and_is_not_replayed(self):
        run=self.admit();holder=self.pause('frames','INSERT',"NEW.direction='out' AND NEW.action='BootNotification'")
        try:self.restart(True);self.blocked();self.assertEqual(self.sql_count('frames'),0);self.kill()
        finally:self.unpause(holder,'frames')
        self.recover(run['id']);self.assertEqual(self.sql_count('frames'),0);self.assertEqual(self.sql_count('events',"AND kind='frame.captured'"),0)
    def test_06_sent_transaction_with_uncertain_response_is_not_reconstructed(self):
        run=self.admit();holder=self.pause('frames','INSERT',"NEW.direction='in' AND NEW.action='StartTransaction'")
        try:
            self.restart(True);self.blocked()
            self.assertEqual(self.sql_count('frames',"AND action='StartTransaction' AND direction='out'"),1)
            self.assertEqual(self.sql_count('frames',"AND action='StartTransaction' AND direction='in'"),0);self.kill()
        finally:self.unpause(holder,'frames')
        self.recover(run['id'])
        self.assertEqual(self.sql_count('frames',"AND action='StartTransaction' AND direction='out'"),1)
        self.assertEqual(self.sql_count('frames',"AND action='StartTransaction' AND direction='in'"),0)
        self.assertEqual(self.sql_count('frames',"AND action='StopTransaction'"),0)
    def test_07_uncommitted_terminal_success_cannot_be_published_after_restart(self):
        run=self.admit();holder=self.pause('runs','UPDATE OF state',"NEW.state NOT IN ('Queued','Running')")
        try:
            self.restart(True);self.blocked();self.assertGreater(self.sql_count('frames'),0)
            self.assertEqual(self.sql_count('events',"AND kind='run.finished'"),0);self.kill()
        finally:self.unpause(holder,'runs')
        result=self.recover(run['id']);self.assertNotEqual(result['captureIntegrity'],'Complete')
        self.assertEqual(self.sql_count('events',"AND data->>'state'='Passed'"),0)
    def test_08_committed_terminal_and_outbox_survive_restart_with_stable_ids(self):
        run=self.admit();cursor=self.call('GET',self.base+'/events?runId='+run['id'])['nextCursor']
        self.restart(True);self.assertEqual(self.finished(run['id'])['state'],'Passed')
        events=self.call('GET',self.base+'/events?runId='+run['id']+'&cursor='+cursor)
        self.kill();self.restart(True)
        replay=self.call('GET',self.base+'/events?runId='+run['id']+'&cursor='+cursor)
        self.assertEqual(replay['items'],events['items'])
        ids=[e['eventId'] for e in replay['items']];self.assertEqual(len(ids),len(set(ids)))
        self.assertEqual(self.sql_count('events',"AND kind='run.finished'"),1)
        result=self.finished(run['id']);self.assertEqual((result['state'],result['gate'],result['captureIntegrity']),('Passed','Passed','Complete'))
    def test_09_database_crash_during_admission_rolls_back_then_retries_once(self):
        holder=self.pause('runs','INSERT','true')
        with ThreadPoolExecutor(max_workers=1) as pool:
            request=pool.submit(self.lab.request,'POST',self.base+'/runs',self.input,key=self.key)
            try:
                self.blocked();self.lab.stop_db('immediate')
                result=request.result(timeout=8);self.assertEqual(result[0],503)
            finally:holder.release();self.lab.start_db()
        self.lab.sql('DROP TRIGGER IF EXISTS zz_owned_job_pause ON evlab.runs; DROP FUNCTION IF EXISTS evlab.owned_job_pause();')
        self.assert_atomic(0);self.assertIsNone(self.lab.process.poll());run=self.admit();self.assert_atomic(1)
        self.restart(True);self.assertEqual(self.finished(run['id'])['state'],'Passed')
    def test_10_post_lock_expiry_and_old_fence_cannot_write_evidence(self):
        suite=self.call('POST',self.base+'/suites',{'name':'Fence wait','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'wait','value':20000},{'kind':'local-stop'}]},201)['revisionId']
        self.input['suiteRevisionId']=suite;run=self.admit();self.restart(True)
        self.wait(lambda:self.sql_count('frames',"AND action='StartTransaction' AND direction='in'"),lambda n:n==1)
        fence=self.lab.sql(f"SELECT fence FROM evlab.runs WHERE id='{run['id']}';")
        holder=Holder(self.lab,f"UPDATE evlab.runs SET lease_until=clock_timestamp()+INTERVAL '1 second' WHERE id='{run['id']}'")
        env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_TEST_DATA_DIRECTORY=str(self.lab.db.DATA),LAB_JOB_WORKSPACE=self.workspace,LAB_JOB_ENVIRONMENT='local',LAB_JOB_ID=run['id'],LAB_JOB_FENCE=fence,LAB_JOB_PROBE='frame')
        with (self.lab.output/'fence-probe.log').open('w') as stream:
            probe=subprocess.Popen([str(ROOT/'.local/native/job-qualification')],cwd=ROOT,env=env,stdout=stream,stderr=subprocess.STDOUT)
            try:time.sleep(1.4);self.assertIsNone(probe.poll());holder.release(commit=True);probe.wait(timeout=8)
            finally:
                holder.release()
                if probe.poll() is None:probe.kill();probe.wait(timeout=3)
        self.assertEqual(json.loads((self.lab.output/'fence-probe.log').read_text())['code'],'LEASE_LOST')
        self.finished(run['id'])
        repeated=subprocess.run([str(ROOT/'.local/native/job-qualification')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=8)
        self.assertEqual(json.loads(repeated.stdout)['code'],'LEASE_LOST')
        self.assertEqual(self.sql_count('frames',"AND epoch='owned-fence-fixture'"),0)

    def test_11_lease_expiring_during_capture_rolls_back_capture_and_outbox(self):
        suite=self.call('POST',self.base+'/suites',{'name':'Post-action fence wait','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'wait','value':20000},{'kind':'local-stop'}]},201)['revisionId']
        self.input['suiteRevisionId']=suite;run=self.admit();self.restart(True)
        self.wait(lambda:self.sql_count('frames',"AND action='StartTransaction' AND direction='in'"),lambda n:n==1)
        fence=self.lab.sql(f"SELECT fence FROM evlab.runs WHERE id='{run['id']}';")
        holder=self.pause('frames','INSERT',"NEW.epoch='owned-fence-fixture'")
        self.lab.sql(f"UPDATE evlab.runs SET lease_until=clock_timestamp()+INTERVAL '1 second' WHERE id='{run['id']}';")
        env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_TEST_DATA_DIRECTORY=str(self.lab.db.DATA),LAB_JOB_WORKSPACE=self.workspace,LAB_JOB_ENVIRONMENT='local',LAB_JOB_ID=run['id'],LAB_JOB_FENCE=fence,LAB_JOB_PROBE='frame')
        with (self.lab.output/'post-action-probe.log').open('w') as stream:
            probe=subprocess.Popen([str(ROOT/'.local/native/job-qualification')],cwd=ROOT,env=env,stdout=stream,stderr=subprocess.STDOUT)
            try:
                self.blocked();time.sleep(1.2);holder.release();probe.wait(timeout=8)
            finally:
                self.unpause(holder,'frames')
                if probe.poll() is None:probe.kill();probe.wait(timeout=3)
        self.assertEqual(json.loads((self.lab.output/'post-action-probe.log').read_text())['code'],'LEASE_LOST')
        self.assertEqual(self.sql_count('frames',"AND epoch='owned-fence-fixture'"),0)
        self.assertEqual(self.sql_count('events',"AND data->>'epoch'='owned-fence-fixture'"),0)

    def test_12_cancelled_normal_writes_keep_the_live_owned_cleanup_fence(self):
        run=self.admit();id=run['id'];fence=str(uuid.uuid4())
        self.lab.sql(f"UPDATE evlab.runs SET state='Running',started_at=clock_timestamp(),fence='{fence}',lease_until=clock_timestamp()+INTERVAL '60 seconds',cancel_requested=true WHERE id='{id}';")
        env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_TEST_DATA_DIRECTORY=str(self.lab.db.DATA),LAB_JOB_WORKSPACE=self.workspace,LAB_JOB_ENVIRONMENT='local',LAB_JOB_ID=id,LAB_JOB_FENCE=fence,LAB_JOB_PROBE='observe')
        def probe():
            result=subprocess.run([str(ROOT/'.local/native/job-qualification')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=8)
            self.assertEqual(result.returncode,0,result.stderr);return json.loads(result.stdout)['code']
        self.assertEqual(probe(),'RUN_CANCELLED');env['LAB_JOB_ALLOW_CANCEL']='on';self.assertEqual(probe(),'ACCEPTED')
        self.lab.sql(f"UPDATE evlab.runs SET lease_until=clock_timestamp()-INTERVAL '1 second' WHERE id='{id}';")
        self.assertEqual(probe(),'LEASE_LOST');self.assertEqual(self.sql_count('frames'),0)

if __name__=='__main__':unittest.main(verbosity=2)
