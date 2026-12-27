"""Actual native readiness, heartbeat, reconnect and owned worker recovery."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time
import unittest
import uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

class StationConnections(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
    def call(self,method,path,body=None,status=200,identity='engineer'):
        actual,_,value=self.lab.request(method,path,body,identity=identity,key=uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
    def station(self):return self.call('POST',self.base+'/stations',{'identity':'CONN-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
    def suite(self,steps,reference=None):return self.call('POST',self.base+'/suites',{'name':'Owned connection lifecycle','steps':steps,**({} if reference is None else {'reference':reference})},201)['revisionId']
    def admit(self,station,suite):return self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite,'seed':17},202)
    def get(self,station):return self.call('GET',self.base+'/stations/'+station['id'])
    def frames(self,run):return self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
    def wait(self,read,predicate,seconds=8):
        deadline=time.monotonic()+seconds
        while time.monotonic()<deadline:
            value=read()
            if predicate(value):return value
            time.sleep(.03)
        self.fail('Owned connection observation was not reached.')
    def finished(self,run,seconds=8):return self.wait(lambda:self.call('GET',self.base+'/runs/'+run['id']),lambda x:x['state'] not in ('Queued','Running'),seconds)
    def cancel(self,run):
        if self.call('GET',self.base+'/runs/'+run['id'])['state'] in ('Queued','Running'):self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{})
        self.finished(run)
    def test_01_saved_configuration_has_no_invented_boot_or_readiness(self):
        station=self.station();self.assertEqual(station['connectionState'],'NeverConnected')
        for key in ['connectionEpoch','registrationStatus','lastBootAt','lastHeartbeatAt','heartbeatIntervalSeconds','connectionRunId']:self.assertIsNone(station[key])
        self.assertEqual(self.get(station)['recordedConnectionState'],'NeverConnected')
    def test_02_pending_boot_socket_does_not_become_ready_until_original_accepted_reply(self):
        station=self.station();suite=self.suite([{'kind':'connect'},{'kind':'wait','value':1200}],{'rules':[{'action':'BootNotification','onCall':1,'delayMs':700}]})
        run=self.admit(station,suite);self.addCleanup(self.cancel,run)
        pending=self.wait(lambda:self.get(station),lambda x:x['connectionState']=='BootPending');self.assertIsNone(pending['registrationStatus']);self.assertIsNotNone(pending['connectionEpoch'])
        ready=self.wait(lambda:self.get(station),lambda x:x['connectionState']=='Ready');self.assertEqual(ready['registrationStatus'],'Accepted');self.assertIsNotNone(ready['lastBootAt']);self.assertEqual(ready['connectionRunId'],run['id'])
        boot=next(f for f in self.frames(run) if f['action']=='BootNotification' and f['direction']=='in');self.assertEqual(boot['epoch'],ready['connectionEpoch']);self.assertTrue(boot['schemaValid'])
        self.assertEqual(self.finished(run)['gate'],'Passed');closed=self.get(station);self.assertEqual(closed['connectionState'],'Disconnected');self.assertEqual(closed['registrationStatus'],'Accepted');self.assertIsNone(closed['connectionFreshUntil'])
    def test_03_pending_rejected_and_error_boots_never_acquire_readiness(self):
        for status in ['Pending','Rejected']:
            station=self.station();suite=self.suite([{'kind':'connect','expect':status}],{'bootStatus':status});run=self.admit(station,suite)
            self.assertEqual(self.finished(run)['gate'],'Passed');value=self.get(station);self.assertEqual(value['registrationStatus'],status);self.assertIsNone(value['connectionFreshUntil']);self.assertEqual(value['connectionState'],'Disconnected')
            self.assertEqual([f['action'] for f in self.frames(run)],['BootNotification','BootNotification'])
        station=self.station();run=self.admit(station,self.suite([{'kind':'connect'}],{'rules':[{'action':'BootNotification','onCall':1,'errorCode':'InternalError'}]}))
        result=self.finished(run);self.assertEqual(result['gate'],'Blocked');self.assertIsNone(self.get(station)['registrationStatus']);self.assertEqual(len(self.frames(run)),2)
    def test_04_manual_heartbeat_is_observed_with_original_epoch_and_capture_time(self):
        station=self.station();run=self.admit(station,self.suite([{'kind':'connect'},{'kind':'heartbeat'},{'kind':'wait','value':900}]))
        value=self.wait(lambda:self.get(station),lambda x:x['lastHeartbeatAt'] is not None);self.assertEqual(value['connectionState'],'Ready');self.assertEqual(value['heartbeatIntervalSeconds'],60)
        beat=next(f for f in self.frames(run) if f['action']=='Heartbeat' and f['direction']=='in');self.assertEqual(beat['epoch'],value['connectionEpoch']);self.assertNotEqual(beat['wire'][2]['currentTime'],str(value['lastHeartbeatAt']))
        self.assertEqual(self.finished(run)['gate'],'Passed')
    def test_05_explicit_reconnect_has_new_epoch_and_fresh_boot_without_transaction_replay(self):
        station=self.station();steps=[{'kind':'connect'},{'kind':'heartbeat'},{'kind':'reconnect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':123},{'kind':'local-stop'}]
        run=self.admit(station,self.suite(steps));result=self.finished(run);self.assertEqual((result['state'],result['gate']),('Passed','Passed'))
        frames=self.frames(run);epochs=list(dict.fromkeys(f['epoch'] for f in frames));self.assertEqual(len(epochs),2)
        for epoch in epochs:self.assertEqual([int(f['captureOrdinal']) for f in frames if f['epoch']==epoch],list(range(1,1+sum(f['epoch']==epoch for f in frames))))
        self.assertEqual(sum(f['action']=='BootNotification' and f['direction']=='out' for f in frames),2)
        self.assertEqual(sum(f['action']=='StartTransaction' and f['direction']=='out' for f in frames),1);self.assertEqual(self.get(station)['connectionEpoch'],epochs[-1])
    def test_06_reconnect_after_authorization_or_transaction_is_rejected_before_admission(self):
        before=self.lab.sql('SELECT count(*) FROM evlab.suites;')
        for steps in [[{'kind':'reconnect'}],[{'kind':'connect'},{'kind':'authorize'},{'kind':'reconnect'}],[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'reconnect'}],[{'kind':'connect','expect':'Pending'},{'kind':'reconnect'}]]:
            self.call('POST',self.base+'/suites',{'name':'Unsafe reconnect','steps':steps},400)
        self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.suites;'),before)
    def test_07_stale_original_response_and_dead_owner_are_unknown_in_all_station_reads(self):
        station=self.station();run=self.admit(station,self.suite([{'kind':'connect'},{'kind':'wait','value':2500}]))
        self.addCleanup(self.cancel,run);ready=self.wait(lambda:self.get(station),lambda x:x['connectionState']=='Ready')
        expiry=self.lab.sql(f"SELECT connection_fresh_until::text FROM evlab.stations WHERE id='{station['id']}';")
        self.lab.sql(f"UPDATE evlab.stations SET connection_fresh_until=clock_timestamp()-INTERVAL '1 second' WHERE id='{station['id']}';")
        stale=self.get(station);self.assertEqual((stale['connectionState'],stale['recordedConnectionState']),('Unknown','Ready'))
        listing=self.call('GET',self.base+'/stations?identity='+station['identity'])['items'][0];self.assertEqual(listing['connectionState'],'Unknown')
        self.lab.sql(f"UPDATE evlab.stations SET connection_fresh_until='{expiry}'::timestamptz WHERE id='{station['id']}';")
        self.assertEqual(self.get(station)['connectionState'],'Ready')
        self.lab.sql(f"UPDATE evlab.runs SET reference_state=jsonb_set(reference_state,'{{phase}}','\"Closed\"'::jsonb) WHERE id='{run['id']}';")
        self.assertEqual(self.get(station)['connectionState'],'Unknown')
    def test_08_owned_worker_kill_loses_readiness_and_fresh_admission_uses_another_epoch(self):
        station=self.station();run=self.admit(station,self.suite([{'kind':'connect'},{'kind':'wait','value':20000}]))
        ready=self.wait(lambda:self.get(station),lambda x:x['connectionState']=='Ready');self.lab.process.kill();self.lab.process.wait(timeout=5);self.lab.stop_api()
        # Actual worker died; expire only its fixture lease to exercise immediate read/recovery.
        self.lab.sql(f"UPDATE evlab.runs SET lease_until=clock_timestamp()-INTERVAL '1 second' WHERE id='{run['id']}';")
        self.lab.runner_enabled=False;self.lab.start_api();self.assertEqual(self.get(station)['connectionState'],'Unknown')
        self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api();self.assertEqual(self.finished(run)['reason'],'WORKER_LEASE_EXPIRED')
        fresh=self.admit(station,self.suite([{'kind':'connect'},{'kind':'heartbeat'}]));self.assertEqual(self.finished(fresh)['gate'],'Passed');self.assertNotEqual(self.get(station)['connectionEpoch'],ready['connectionEpoch'])
    def test_09_viewer_and_foreign_scope_cannot_operate_connections(self):
        station=self.station();self.call('GET',self.base+'/stations/'+station['id'],identity='viewer')
        self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':1},403,identity='viewer')
        self.call('GET','/v1/workspaces/foreign/environments/private/stations/'+station['id'],status=404)
    def test_10_negotiated_periodic_heartbeat_uses_real_sixty_second_interval(self):
        station=self.station();steps=[{'kind':'connect'},{'kind':'wait','value':30000},{'kind':'wait','value':30000},{'kind':'wait','value':1500}]
        started=time.monotonic();run=self.admit(station,self.suite(steps));result=self.finished(run,seconds=70);elapsed=time.monotonic()-started
        self.assertEqual(result['gate'],'Passed');self.assertGreaterEqual(elapsed,60)
        frames=self.frames(run);boot=next(f for f in frames if f['action']=='BootNotification' and f['direction']=='in');beats=[f for f in frames if f['action']=='Heartbeat' and f['direction']=='out']
        self.assertEqual(len(beats),1)
        from datetime import datetime
        interval=(datetime.fromisoformat(beats[0]['capturedAt'].replace('Z','+00:00'))-datetime.fromisoformat(boot['capturedAt'].replace('Z','+00:00'))).total_seconds()
        self.assertGreaterEqual(interval,59.8);self.assertEqual(len(result['checks']),1)
        self.assertEqual(self.get(station)['connectionState'],'Disconnected')

    def test_12_requested_cancellation_removes_readiness_before_pending_reply_settles(self):
        station=self.station();run=self.admit(station,self.suite([{'kind':'connect'},{'kind':'heartbeat'},{'kind':'wait','value':1000}],{'rules':[{'action':'Heartbeat','onCall':1,'delayMs':1000}]}))
        self.wait(lambda:self.frames(run),lambda rows:any(f['action']=='Heartbeat' and f['direction']=='out' for f in rows))
        self.assertEqual(self.get(station)['connectionState'],'Ready');self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{})
        self.assertEqual(self.get(station)['connectionState'],'Unknown');self.assertEqual(self.finished(run)['state'],'Cancelled');self.assertEqual(self.get(station)['connectionState'],'Disconnected')

class ConnectionUpgrade(unittest.TestCase):
    def test_11_legacy_connected_label_is_preserved_without_invented_readiness(self):
        lab=WorkspaceLab();self.addCleanup(lab.close);lab.runner_enabled=False;candidate=lab.db.ROOT/'apps/api/migrations/031_station_connections.sql'
        for path in candidate.parent.glob('*.sql'):
            if path.name>='031_':path.unlink()
        lab.db.DATA.parent.mkdir(parents=True,exist_ok=True);subprocess.run([lab.db.tool('initdb'),'-D',str(lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],check=True,capture_output=True,timeout=60)
        lab.start_db();lab.db.migrate('ev_charging_lab_test');id=str(uuid.uuid4())
        lab.sql(f"INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id,connection_state,observed_at) VALUES('pilot','local','{id}','OWNED-LEGACY-CONNECTION','generic-ac@1','internal-reference@1','Connected',clock_timestamp());")
        before=lab.sql(f"SELECT connection_state||':'||observed_at::text FROM evlab.stations WHERE id='{id}';")
        shutil.copy2(ROOT/'apps/api/migrations/031_station_connections.sql',candidate);lab.db.migrate('ev_charging_lab_test')
        self.assertEqual(lab.sql(f"SELECT connection_state||':'||observed_at::text FROM evlab.stations WHERE id='{id}';"),before)
        for path in (ROOT/'apps/api/migrations').glob('*.sql'):
            if path.name>'031_station_connections.sql':shutil.copy2(path,candidate.parent/path.name)
        lab.db.migrate('ev_charging_lab_test');lab.start_api()
        status,_,value=lab.request('GET','/v1/workspaces/pilot/environments/local/stations/'+id);self.assertEqual(status,200,value)
        self.assertEqual((value['connectionState'],value['recordedConnectionState']),('Unknown','Connected'))
        for key in ['connectionEpoch','registrationStatus','lastBootAt','lastHeartbeatAt','heartbeatIntervalSeconds','connectionRunId']:self.assertIsNone(value[key])

if __name__=='__main__':unittest.main(verbosity=2)
