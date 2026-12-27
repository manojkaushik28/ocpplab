"""DEV-010: two real native runners and an owned disposable PostgreSQL cluster."""
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import unittest
import uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab,free_port

class CapacityReservations(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize()
        cls.second_port=free_port();cls.second=None;cls.second_log=None
        cls.addClassCleanup(cls.stop_second);cls.start_second()
    @classmethod
    def start_second(cls):
        cls.second_cookie=None
        cls.second_log=(cls.lab.output/'second-api.log').open('a')
        env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=cls.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_API_PORT=str(cls.second_port),LAB_RUNNER='on',LAB_SCHEDULER='off',LAB_RETENTION='off',LAB_ASSISTANT_RUNNER='off',LAB_ASSISTANT_CONFIG=str(cls.lab.output/'no-ai.json'))
        cls.second=subprocess.Popen([str(ROOT/'.local/native/control-api')],cwd=ROOT,env=env,stdout=cls.second_log,stderr=subprocess.STDOUT)
        for _ in range(100):
            try:
                if cls.other('GET','/health/ready')[0]==200:break
            except OSError:pass
            time.sleep(.05)
        else:raise RuntimeError('Second owned API did not become ready.')
        _,headers,_=cls.other('POST','/api/dev/session',{'identity':'engineer'})
        cls.second_cookie=headers['Set-Cookie'].split(';')[0]
    @classmethod
    def stop_second(cls):
        if cls.second and cls.second.poll() is None:
            cls.second.terminate();cls.second.wait(timeout=5)
        if cls.second_log:cls.second_log.close();cls.second_log=None
    @classmethod
    def other(cls,method,path,body=None,key=None):
        connection=http.client.HTTPConnection('127.0.0.1',cls.second_port,timeout=15)
        headers={'Origin':f'http://127.0.0.1:{cls.second_port}','Content-Type':'application/json'}
        if getattr(cls,'second_cookie',None):headers['Cookie']=cls.second_cookie
        if key:headers['Idempotency-Key']=key
        try:
            connection.request(method,path,None if body is None else json.dumps(body),headers)
            response=connection.getresponse();return response.status,dict(response.getheaders()),json.loads(response.read())
        finally:connection.close()
    def setUp(self):
        self.workspace='capacity-'+uuid.uuid4().hex[:12];self.base=f'/v1/workspaces/{self.workspace}/environments/local'
        w=self.workspace
        self.lab.sql(f"""BEGIN;
         INSERT INTO evlab.workspaces(id,name) VALUES('{w}','Owned capacity fixture');
         INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{w}','engineering','Engineering');
         INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{w}','local','engineering','Local');
         INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{w}','engineer','Operator'),('{w}','admin','Administrator');
         INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind)
          SELECT '{w}','local',revision_id,name,protocol,configuration,model_id,kind FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1';
         INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES('{w}','local','internal-reference@1','Internal reference CSMS','internal');
         INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id)
          SELECT '{w}','local',revision_id,name,definition,'engineer',series_id FROM evlab.suites WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='local-charge@1';
         COMMIT;""")
        self.runs=[];self.addCleanup(self.cancel_all)
    def call(self,method,path,body=None,status=200,key=None,other=False):
        result=self.other(method,path,body,key) if other else self.lab.request(method,path,body,key=key)
        self.assertEqual(result[0],status,result[2]);return result[2]
    def station(self):return self.call('POST',self.base+'/stations',{'identity':'CAP-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201,uuid.uuid4().hex)['id']
    def suite(self):return self.call('POST',self.base+'/suites',{'name':'Capacity observation wait','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'wait','value':20000},{'kind':'meter','value':123},{'kind':'local-stop'}]},201,uuid.uuid4().hex)['revisionId']
    def admit(self,station=None,suite='local-charge@1',key=None,other=False):
        run=self.call('POST',self.base+'/runs',{'stationId':station or self.station(),'suiteRevisionId':suite,'seed':1},202,key or uuid.uuid4().hex,other=other)
        if not any(r['id']==run['id'] for r in self.runs):self.runs.append(run)
        return run
    def poll(self,read,ready,seconds=10):
        deadline=time.monotonic()+seconds
        while time.monotonic()<deadline:
            value=read()
            if ready(value):return value
            time.sleep(.05)
        self.fail('Owned capacity fixture did not reach the expected state.')
    def finish(self,run):return self.poll(lambda:self.call('GET',self.base+'/runs/'+run['id']),lambda r:r['state'] not in ('Queued','Running'))
    def started(self,run):self.poll(lambda:self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items'],lambda frames:any(f['action']=='StartTransaction' and f['direction']=='in' for f in frames))
    def capacity(self):return self.call('GET',self.base+'/health')['capacity']
    def cancel_all(self):
        for run in self.runs:
            r=self.call('GET',self.base+'/runs/'+run['id'])
            if r['state'] in ('Queued','Running'):self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{})
        for run in self.runs:self.finish(run)
    def test_01_two_processes_cannot_overshoot_the_last_executing_slot(self):
        suite=self.suite();stations=[self.station() for _ in range(12)]
        def submit(pair):i,station=pair;return self.admit(station,suite,other=i%2==1)
        with ThreadPoolExecutor(max_workers=12) as pool:list(pool.map(submit,enumerate(stations)))
        self.poll(self.capacity,lambda c:c['workspaceReservations']['executing']==2)
        for _ in range(20):
            c=self.capacity();self.assertLessEqual(c['workspaceReservations']['executing'],2);self.assertLessEqual(c['workspaceReservations']['online'],10);time.sleep(.03)
        self.assertEqual(c['workspacePeaks']['executing'],2)
        self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.run_reservations WHERE workspace_id='{self.workspace}';"),'12')
        self.cancel_all();self.assertEqual(self.capacity()['workspaceReservations'],{'queued':0,'executing':0,'online':0,'quarantined':0})
    def test_02_concurrent_retry_has_one_station_reservation(self):
        station=self.station();suite=self.suite();key=uuid.uuid4().hex
        with ThreadPoolExecutor(max_workers=8) as pool:runs=list(pool.map(lambda i:self.admit(station,suite,key,other=i%2==1),range(8)))
        self.assertEqual(len({r['id'] for r in runs}),1)
        self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.run_reservations WHERE workspace_id='{self.workspace}';"),'1')
        self.cancel_all();self.assertEqual(self.capacity()['workspaceReservations']['executing'],0)
    def test_03_cancel_and_queue_deadline_release_without_double_release(self):
        suite=self.suite();blockers=[self.admit(suite=suite) for _ in range(2)]
        for run in blockers:self.started(run)
        cancelled=self.admit();self.call('POST',self.base+'/runs/'+cancelled['id']+'/cancel',{});self.call('POST',self.base+'/runs/'+cancelled['id']+'/cancel',{})
        expired=self.admit();self.lab.sql(f"UPDATE evlab.runs SET created_at=now()-INTERVAL '121 seconds' WHERE workspace_id='{self.workspace}' AND id='{expired['id']}';")
        result=self.finish(expired);self.assertEqual(result['reason'],'QUEUE_WAIT_EXPIRED')
        for run in (cancelled,expired):
            self.assertEqual(self.lab.sql(f"SELECT state||':'||(online_reserved_at IS NULL)::text FROM evlab.run_reservations WHERE workspace_id='{self.workspace}' AND run_id='{run['id']}';"),'Released:true')
        self.cancel_all();self.assertEqual(self.capacity()['workspaceReservations']['online'],0)
    def test_04_full_online_quarantine_denies_transport_then_reconciles(self):
        # Original SQL fault state: ten unknown owners reserve capacity. These
        # are not claimed as ten observed physical/virtual charger connections.
        for _ in range(10):
            station=self.station();id=str(uuid.uuid4())
            self.lab.sql(f"""INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate,finished_at)
             VALUES('{self.workspace}','local','{id}','{station}','local-charge@1','engineer','{{"baseline":"fixture","engineRevision":"fixture","seed":1}}','InfrastructureError','Uncertain','Blocked',now());
             UPDATE evlab.run_reservations SET online_reserved_at=now(),reconcile_after=now()+INTERVAL '30 seconds',quality='Uncertain' WHERE workspace_id='{self.workspace}' AND run_id='{id}';""")
        denied=self.admit();result=self.finish(denied)
        self.assertEqual((result['state'],result['reason']),('InfrastructureError','LIMIT_EXCEEDED'))
        self.assertEqual(self.call('GET',self.base+'/runs/'+denied['id']+'/frames')['items'],[])
        self.assertEqual(self.capacity()['workspaceReservations']['online'],10)
        self.lab.sql(f"UPDATE evlab.run_reservations SET reconcile_after=now()-INTERVAL '1 second' WHERE workspace_id='{self.workspace}' AND online_released_at IS NULL;")
        self.poll(self.capacity,lambda c:c['workspaceReservations']['online']==0)
        self.assertEqual(self.finish(self.admit())['state'],'Passed')
    def test_05_killed_workers_leave_bounded_visible_quarantine(self):
        run=self.admit(suite=self.suite());self.started(run)
        self.lab.process.kill();self.lab.process.wait(timeout=5);self.lab.stop_api()
        self.second.kill();self.second.wait(timeout=5);self.stop_second()
        self.lab.sql(f"UPDATE evlab.runs SET lease_until=now()-INTERVAL '1 second' WHERE workspace_id='{self.workspace}' AND id='{run['id']}';")
        self.lab.start_api();self.start_second()
        result=self.finish(run);self.assertEqual((result['reason'],result['cleanup'],result['gate']),('WORKER_LEASE_EXPIRED','Uncertain','Blocked'))
        self.assertEqual(self.capacity()['workspaceReservations']['quarantined'],1)
        self.lab.sql(f"UPDATE evlab.run_reservations SET reconcile_after=now()-INTERVAL '1 second' WHERE workspace_id='{self.workspace}' AND run_id='{run['id']}';")
        self.poll(self.capacity,lambda c:c['workspaceReservations']['online']==0)
        self.assertEqual(self.finish(self.admit())['state'],'Passed')
    def test_06_actual_operational_usage_and_peaks_are_retained(self):
        self.assertEqual(self.finish(self.admit())['state'],'Passed')
        c=self.capacity();self.assertGreater(c['environmentUsage']['executingSeconds'],0);self.assertGreater(c['environmentUsage']['onlineReservedSeconds'],0)
        self.assertEqual(c['environmentUsage']['uncertainRecords'],0);self.assertEqual(c['workspacePeaks'],{'executing':1,'online':1})
        self.assertEqual(c['workspaceReservations'],{'queued':0,'executing':0,'online':0,'quarantined':0})

    def test_07_lost_reservation_stops_normal_commands_but_not_owned_cleanup(self):
        run=self.admit(suite=self.suite());self.started(run)
        self.lab.sql(f"UPDATE evlab.run_reservations SET online_released_at=now(),quality='Uncertain' WHERE workspace_id='{self.workspace}' AND run_id='{run['id']}';")
        result=self.finish(run)
        self.assertEqual((result['state'],result['reason'],result['cleanup']),('InfrastructureError','DISPATCH_REVOKED','Complete'))
        frames=self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
        self.assertFalse(any(f['action']=='MeterValues' for f in frames));self.assertTrue(any(f['action']=='StopTransaction' and f['direction']=='out' for f in frames))

if __name__=='__main__':unittest.main(verbosity=2)
