"""Owned native expiry/read/purge/crash fixtures; no application DB fault injection."""
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
from pathlib import Path
import sys
import time
import unittest
import uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
from job_recovery_test import Holder

class RetentionRecovery(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize()
    def setUp(self):
        self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
        self.w='retention-'+uuid.uuid4().hex[:12];self.base=f'/v1/workspaces/{self.w}/environments/local'
        self.lab.sql(f"""BEGIN;INSERT INTO evlab.workspaces(id,name) VALUES('{self.w}','Owned retention fixture');
         INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{self.w}','engineering','Engineering');
         INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{self.w}','local','engineering','Local');
         INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{self.w}','engineer','Operator'),('{self.w}','admin','Administrator');
         INSERT INTO evlab.export_grants(workspace_id,environment_id,identity,active) VALUES('{self.w}','local','engineer',true);
         INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind)
          SELECT '{self.w}','local',revision_id,name,protocol,configuration,model_id,kind FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1';
         INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES('{self.w}','local','internal-reference@1','Owned internal reference','internal');
         INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id)
          SELECT '{self.w}','local',revision_id,name,definition,'engineer',series_id FROM evlab.suites WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='local-charge@1';COMMIT;""")
    def call(self,method,path,body=None,status=200,identity='engineer'):
        actual,_,value=self.lab.request(method,path,body,identity=identity,key=uuid.uuid4().hex)
        self.assertEqual(actual,status,value);return value
    def wait(self,read,predicate):
        for _ in range(160):
            value=read()
            if predicate(value):return value
            time.sleep(.03)
        self.fail('Owned retention boundary not observed.')
    def executed_run(self):
        station=self.call('POST',self.base+'/stations',{'identity':'RETENTION-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
        run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':1},202)
        result=self.wait(lambda:self.call('GET',self.base+'/runs/'+run['id']),lambda r:r['state'] not in ('Queued','Running'))
        self.assertEqual((result['state'],result['gate']),('Passed','Passed'))
        return result
    def expire(self,id):self.lab.sql(f"UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '7 days 1 second' WHERE workspace_id='{self.w}' AND id='{id}';")
    def sweep(self):return self.call('POST',self.base+'/retention/sweep',{},identity='admin')
    def count(self,table,where=''):return int(self.lab.sql(f"SELECT count(*) FROM evlab.{table} WHERE workspace_id='{self.w}' {where};"))
    def derivative(self,id):
        job=str(uuid.uuid4());evidence=json.dumps([{'id':'check:'+id+':1','path':'runs/'+id+'#frame-1','text':'Owned derived evidence','label':'Owned'}])
        self.lab.sql(f"INSERT INTO evlab.assistant_jobs(workspace_id,environment_id,id,created_by,intent,question,run_id,state,evidence,presentation,answer,finished_at) VALUES('{self.w}','local','{job}','engineer','run-explanation','','{id}','Succeeded','{evidence}'::jsonb,'{{\"tables\":[\"OWNED_DERIVED_COPY\"]}}','{{\"answer\":\"OWNED_DERIVED_COPY\",\"citationIds\":[\"check:{id}:1\"]}}',now());")
        return job
    def test_01_expiry_denies_payload_exports_and_derivatives_before_sweep(self):
        run=self.executed_run();id=run['id'];job=self.derivative(id)
        self.assertTrue(self.call('GET',self.base+'/assistant/jobs/'+job)['evidenceAvailable'])
        self.lab.sql(f"UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '6 days 23 hours 59 minutes' WHERE id='{id}';")
        self.assertTrue(self.call('GET',self.base+'/runs/'+id+'/frames')['items'])
        self.expire(id)
        for suffix in ('frames','report','report?format=junit'):self.call('GET',self.base+'/runs/'+id+'/'+suffix,status=410)
        self.assertEqual(self.call('GET',self.base+'/traces?runId='+id)['items'],[])
        result=self.call('GET',self.base+'/runs/'+id)
        self.assertEqual((result['evidenceState'],result['gate'],result['recordedGate']),('Expired','Blocked','Passed'))
        self.assertTrue(all(c['actual'] is None and c['expected'] is None and c['frameSequence'] is None for c in result['checks']))
        derivative=self.call('GET',self.base+'/assistant/jobs/'+job)
        self.assertFalse(derivative['evidenceAvailable']);self.assertIsNone(derivative['answer']);self.assertIsNone(derivative['presentation']);self.assertEqual(derivative['citations'],[])
        self.assertNotIn(id,[r['runId'] for r in self.call('GET',self.base+'/sessions')['items']])
        self.assertGreater(self.count('frames'),0) # Immediate denial is independent of deletion.
    def test_02_atomic_cleanup_removes_owned_payloads_and_preserves_live_scope_and_audit_boundary(self):
        expired=self.executed_run();id=expired['id'];job=self.derivative(id);self.expire(id)
        live=self.executed_run();self.lab.sql(f"INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id,captured_at) VALUES('{self.w}','local','engineer','owned-old','old','old',clock_timestamp()-INTERVAL '90 days 1 second'),('{self.w}','local','engineer','owned-retained','recent','recent',clock_timestamp()-INTERVAL '89 days');")
        self.lab.sql(f"INSERT INTO evlab.capture_diagnostics(workspace_id,environment_id,run_id,code,severity,occurrences) VALUES('{self.w}','local','{id}','DUPLICATE_CALL','Info',1);")
        self.call('POST',self.base+'/retention/sweep',{},403)
        before_foreign=self.lab.sql("SELECT count(*) FROM evlab.frames WHERE workspace_id<>'"+self.w+"';")
        result=self.sweep();self.assertEqual(result['runsExpired'],1);self.assertEqual(result['derivedRemoved'],1);self.assertEqual(result['auditRemoved'],1)
        self.assertEqual(self.count('frames',f"AND run_id='{id}'"),0);self.assertEqual(self.count('capture_diagnostics'),0)
        self.assertEqual(self.count('run_checks',f"AND run_id='{id}' AND (expected<>'null'::jsonb OR actual<>'null'::jsonb OR frame_sequence IS NOT NULL)"),0)
        self.assertEqual(self.count('protocol_observations',f"AND run_id='{id}'"),0);self.assertEqual(self.count('retention_tombstones'),1)
        self.assertEqual(self.count('audit',"AND action='owned-retained'"),1)
        self.assertEqual(before_foreign,self.lab.sql("SELECT count(*) FROM evlab.frames WHERE workspace_id<>'"+self.w+"';"))
        self.assertTrue(self.call('GET',self.base+'/runs/'+live['id']+'/frames')['items'])
        self.assertEqual(self.lab.sql(f"SELECT (evidence_purged_at IS NOT NULL AND answer IS NULL AND evidence='[]' AND presentation='{{}}') FROM evlab.assistant_jobs WHERE id='{job}';"),'t')
        again=self.sweep();self.assertEqual((again['runsExpired'],again['framesRemoved'],again['derivedRemoved']),(0,0,0))
    def test_03_killed_native_sweep_rolls_back_then_restart_purges_once(self):
        run=self.executed_run();id=run['id'];self.expire(id);count=self.count('frames');key=uuid.uuid4().int%(2**62)
        holder=Holder(self.lab,f'SELECT pg_advisory_xact_lock({key})')
        self.lab.sql(f"""CREATE FUNCTION evlab.owned_retention_pause() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
         IF OLD.workspace_id='{self.w}' THEN PERFORM pg_advisory_xact_lock({key});END IF;RETURN OLD;END $$;
         CREATE TRIGGER zz_owned_retention_pause AFTER DELETE ON evlab.frames FOR EACH ROW EXECUTE FUNCTION evlab.owned_retention_pause();""")
        with ThreadPoolExecutor(max_workers=1) as pool:
            request=pool.submit(self.lab.request,'POST',self.base+'/retention/sweep',{},'admin')
            try:
                self.wait(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event='advisory';"),lambda n:int(n)>0)
                self.lab.process.kill();self.lab.process.wait(timeout=5);self.lab.stop_api()
            finally:
                holder.release();self.lab.sql('DROP TRIGGER zz_owned_retention_pause ON evlab.frames;DROP FUNCTION evlab.owned_retention_pause();')
            try:request.result(timeout=5)
            except (OSError,http.client.HTTPException):pass
        self.assertEqual(self.count('frames'),count);self.assertEqual(self.count('retention_tombstones'),0)
        self.lab.runner_enabled=False;self.lab.start_api()
        self.call('GET',self.base+'/runs/'+id+'/report',status=410)
        self.assertEqual(self.sweep()['framesRemoved'],count);self.assertEqual(self.sweep()['framesRemoved'],0)
        self.assertEqual(self.count('retention_tombstones'),1)
    def test_04_bounded_batches_and_concurrent_sweeps_leave_no_stranded_payloads(self):
        actual=self.executed_run();station=actual['stationId'];self.expire(actual['id'])
        # Storage-volume fixtures have explicit infrastructure outcomes; none
        # claims a transmitted protocol frame or successful charging suite.
        statements=[]
        for _ in range(104):
            id=str(uuid.uuid4());statements.append(f"INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate,finished_at) VALUES('{self.w}','local','{id}','{station}','local-charge@1','engineer','{{}}','InfrastructureError','Complete','Blocked',now()-INTERVAL '8 days');")
            statements.append(f"INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,captured_at) VALUES('{self.w}','local','{id}','owned-storage-fixture','out','Heartbeat','[2,\"owned-storage-id\",\"Heartbeat\",{{}}]',true,now()-INTERVAL '8 days');")
        self.lab.sql('BEGIN;'+''.join(statements)+'COMMIT;')
        eligible=self.call('GET',self.base+'/retention')['eligible'];self.assertEqual(eligible['eligibleRuns'],105)
        holder=Holder(self.lab,f"SELECT id FROM evlab.workspaces WHERE id='{self.w}' FOR UPDATE")
        with ThreadPoolExecutor(max_workers=2) as pool:
            pending=[pool.submit(self.lab.request,'POST',self.base+'/retention/sweep',{},'admin') for _ in range(2)]
            try:self.wait(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock';"),lambda n:int(n)>=2)
            finally:holder.release()
            results=[request.result(timeout=10) for request in pending]
        self.assertTrue(all(r[0]==200 for r in results),[(r[0],r[2]) for r in results]);self.assertEqual(sorted(r[2]['runsExpired'] for r in results),[5,100])
        self.assertEqual(self.count('frames'),0);self.assertEqual(self.count('retention_tombstones'),105)
        self.assertEqual(self.call('GET',self.base+'/retention')['eligible']['eligibleRuns'],0)
    def test_05_pruned_events_have_durable_gap_and_recovered_payloads_stay_expired(self):
        run=self.executed_run();id=run['id'];cursor=self.call('GET',self.base+'/events?runId='+id)['nextCursor']
        self.lab.sql(f"UPDATE evlab.events SET captured_at=clock_timestamp()-INTERVAL '7 days 1 second' WHERE workspace_id='{self.w}' AND resource_id='{id}';")
        self.expire(id);self.sweep()
        first=self.call('GET',self.base+'/events?runId='+id);self.assertTrue(first['gap']);self.assertTrue(first['snapshotRequired'])
        # A restored private copy cannot revive the persisted expiry marker.
        self.lab.sql(f"INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,captured_at) VALUES('{self.w}','local','{id}','owned-restored-storage','out','Heartbeat','[2,\"owned-restored\",\"Heartbeat\",{{}}]',true,now());")
        self.call('GET',self.base+'/runs/'+id+'/frames',status=410);self.assertEqual(self.sweep()['runsExpired'],1);self.assertEqual(self.count('frames'),0)
        self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
        self.assertEqual(self.call('GET',self.base+'/runs/'+id)['evidenceState'],'Expired')
        self.assertEqual(self.call('GET',self.base+'/events?runId='+id+'&cursor='+cursor)['ordering'],first['ordering'])

if __name__=='__main__':unittest.main(verbosity=2)
