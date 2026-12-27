"""Actual native charging, strict session acknowledgments and owned SQL faults."""
import json
import os
import select
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
import uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

class ChargingLifecycle(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
    def call(self,method,path,body=None,status=200,identity='engineer'):
        actual,_,value=self.lab.request(method,path,body,identity=identity,key=uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
    def body(self,base=0,register=123,explicit=False,expect=None,wait=0):
        steps=[{'kind':'connect'}]+([{'kind':'plug'}] if explicit else [])+[{'kind':'heartbeat'},{'kind':'authorize'}]
        steps += [{'kind':'local-start',**({} if base==0 else {'value':base})},{'kind':'meter','value':register},{'kind':'assert-energy','value':register if expect is None else expect}]
        if wait:steps.append({'kind':'wait','value':wait})
        steps.append({'kind':'local-stop'})
        if explicit:steps.append({'kind':'unplug'})
        return {'name':'Owned charging lifecycle','steps':steps}
    def suite(self,body=None):return self.call('POST',self.base+'/suites',body or self.body(),201)['revisionId']
    def station(self):return self.call('POST',self.base+'/stations',{'identity':'LIFE-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
    def admit(self,suite=None,station=None):return self.call('POST',self.base+'/runs',{'stationId':(station or self.station())['id'],'suiteRevisionId':suite or self.suite(),'seed':17},202)
    def wait(self,read,predicate,seconds=8):
        deadline=time.monotonic()+seconds
        while time.monotonic()<deadline:
            value=read()
            if predicate(value):return value
            time.sleep(.03)
        self.fail('Owned lifecycle boundary not reached.')
    def finished(self,run):return self.wait(lambda:self.call('GET',self.base+'/runs/'+run['id']),lambda r:r['state'] not in ('Queued','Running'))
    def frames(self,run):return self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
    def session(self,run):
        items=[s for s in self.call('GET',self.base+'/sessions')['items'] if s['runId']==run['id']];self.assertEqual(len(items),1,items);return items[0]
    def fault(self,table,condition):
        name='owned_lifecycle_'+uuid.uuid4().hex[:12]
        self.lab.sql(f"CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF {condition} THEN RAISE EXCEPTION 'Owned lifecycle storage interruption';END IF;RETURN NEW;END $$;CREATE TRIGGER {name} BEFORE INSERT ON evlab.{table} FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
        self.addCleanup(lambda:self.lab.sql(f'DROP TRIGGER IF EXISTS {name} ON evlab.{table};DROP FUNCTION IF EXISTS evlab.{name}();'))
    def test_01_unchanged_default_has_twenty_original_frames_and_six_checks(self):
        run=self.admit();result=self.finished(run);session=self.session(run)
        self.assertEqual((result['state'],result['gate'],result['cleanup']),('Passed','Passed','Complete'));self.assertEqual(len(self.frames(run)),20);self.assertEqual(len(result['checks']),6)
        self.assertTrue(session['startAcknowledged']);self.assertTrue(session['stopAcknowledged']);self.assertEqual((session['meterStartWh'],session['meterRegisterWh'],session['energyWh']),(0,123,123))
        self.assertEqual(result['snapshot']['meteringRevision'],'local-energy-register@1')
    def test_02_nonzero_start_is_not_reported_as_delivered_energy(self):
        run=self.admit(self.suite(self.body(base=1000,register=1010)));self.assertEqual(self.finished(run)['gate'],'Passed')
        session=self.session(run);self.assertEqual((session['meterStartWh'],session['meterRegisterWh'],session['energyWh']),(1000,1010,10))
        frames=self.frames(run);start=next(f for f in frames if f['action']=='StartTransaction' and f['direction']=='out');self.assertEqual(start['wire'][3]['meterStart'],1000)
        self.assertEqual(self.call('GET',self.base+'/runs/'+run['id']+'/report')['run']['state'],'Passed')
    def test_03_explicit_virtual_plug_and_unplug_have_correlated_status_evidence(self):
        run=self.admit(self.suite(self.body(explicit=True)));result=self.finished(run);self.assertEqual(result['gate'],'Passed');self.assertEqual(len(result['checks']),8)
        statuses=[f['wire'][3]['status'] for f in self.frames(run) if f['action']=='StatusNotification' and f['direction']=='out']
        self.assertEqual(statuses,['Available','Preparing','Charging','Finishing','Available']);self.assertEqual(result['referenceState']['connectorStatus'],'Available');self.assertIsNone(result['referenceState']['transactionId'])
        self.assertEqual(self.session(run)['energyWh'],123)
    def test_04_rejected_authorization_unplugs_without_creating_a_transaction(self):
        body={'name':'Owned rejected authorization','steps':[{'kind':'connect'},{'kind':'plug'},{'kind':'authorize','expect':'Invalid'}],'reference':{'authorizeStatus':'Invalid'}}
        run=self.admit(self.suite(body));result=self.finished(run);self.assertEqual(result['gate'],'Passed');self.assertEqual(result['referenceState']['connectorStatus'],'Available')
        self.assertFalse(any(f['action']=='StartTransaction' for f in self.frames(run)));self.assertFalse(any(s['runId']==run['id'] for s in self.call('GET',self.base+'/sessions')['items']))
    def test_05_invalid_order_base_or_decreasing_register_never_creates_a_suite(self):
        before=self.lab.sql('SELECT count(*) FROM evlab.suites;')
        invalid=[[{'kind':'connect'},{'kind':'unplug'}],[{'kind':'connect'},{'kind':'plug'},{'kind':'plug'}],
          [{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'unplug'}],
          [{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start','value':100},{'kind':'meter','value':99}],
          [{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start','value':1.1}],
          [{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start','value':1000001}]]
        for steps in invalid:self.call('POST',self.base+'/suites',{'name':'Owned invalid lifecycle','steps':steps},400)
        self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.suites;'),before)
    def test_06_definitive_stop_error_allows_only_known_owned_cleanup_and_does_not_pass(self):
        body=self.body();body['reference']={'rules':[{'action':'StopTransaction','onCall':1,'errorCode':'InternalError'}]}
        run=self.admit(self.suite(body));result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['gate'],result['cleanup']),('InfrastructureError','InternalError','Blocked','Complete'))
        session=self.session(run);self.assertTrue(session['stopAcknowledged']);self.assertEqual(session['lastProtocolError'],'InternalError');self.assertEqual(session['energyWh'],123)
        requests=[f for f in self.frames(run) if f['action']=='StopTransaction' and f['direction']=='out'];self.assertEqual(len(requests),2);self.assertNotEqual(requests[0]['messageId'],requests[1]['messageId'])
    def test_07_error_responses_are_never_successful_stop_acknowledgments(self):
        body=self.body();body['reference']={'rules':[{'action':'StopTransaction','onCall':n,'errorCode':'InternalError'} for n in (1,2)]}
        run=self.admit(self.suite(body));result=self.finished(run);self.assertEqual((result['gate'],result['cleanup']),('Blocked','Uncertain'))
        session=self.session(run);self.assertFalse(session['stopAcknowledged']);self.assertEqual(session['state'],'Stop failed');self.assertEqual(session['energyWh'],123)
        frame=next(f for f in self.frames(run) if str(f['sequence'])==session['energyResponseSequence']);self.assertEqual((frame['action'],frame['wire'][0]),('MeterValues',3))
    def test_08_missing_stop_capture_stays_uncertain_and_never_replays_the_stop(self):
        run=self.admit(self.suite(self.body(wait=1200)));self.wait(lambda:self.frames(run),lambda rows:any(f['action']=='MeterValues' and f['direction']=='in' for f in rows))
        self.fault('frames',f"NEW.run_id='{run['id']}' AND NEW.action='StopTransaction' AND NEW.direction='in'")
        result=self.finished(run);self.assertEqual((result['gate'],result['cleanup']),('Blocked','Uncertain'))
        session=self.session(run);self.assertFalse(session['stopAcknowledged']);self.assertEqual(session['state'],'Stop unconfirmed')
        self.assertEqual(sum(f['action']=='StopTransaction' and f['direction']=='out' for f in self.frames(run)),1)
    def test_09_missing_start_capture_does_not_invent_start_from_cleanup(self):
        self.fault('frames',"NEW.workspace_id='pilot' AND NEW.action='StartTransaction' AND NEW.direction='in'")
        run=self.admit();result=self.finished(run);self.assertEqual(result['gate'],'Blocked')
        session=self.session(run);self.assertFalse(session['startAcknowledged']);self.assertIsNone(session['transactionId']);self.assertIsNone(session['energyWh']);self.assertEqual(session['state'],'Start unconfirmed')
    def test_10_wrong_epoch_and_legacy_scrub_cannot_prove_acknowledgment(self):
        run=self.admit();self.finished(run);frames=self.frames(run);reply=next(f for f in frames if f['action']=='StopTransaction' and f['direction']=='in')
        try:
            self.lab.sql(f"UPDATE evlab.frames SET epoch='owned-unrelated-epoch' WHERE sequence={int(reply['sequence'])};")
            self.assertFalse(self.session(run)['stopAcknowledged']);self.assertEqual(self.call('GET',self.base+'/runs/'+run['id'])['gate'],'Blocked')
        finally:self.lab.sql(f"UPDATE evlab.frames SET epoch='{reply['epoch']}' WHERE sequence={int(reply['sequence'])};")
        originals=self.lab.sql(f"SELECT jsonb_agg(jsonb_build_object('sequence',sequence,'revision',redaction_revision)) FROM evlab.frames WHERE run_id='{run['id']}';")
        try:
            self.lab.sql(f"UPDATE evlab.frames SET redaction_revision='legacy-scrub@2' WHERE run_id='{run['id']}';")
            value=self.session(run);self.assertFalse(value['startAcknowledged']);self.assertIsNone(value['energyWh'])
        finally:
            for f in json.loads(originals):self.lab.sql(f"UPDATE evlab.frames SET redaction_revision='{f['revision']}' WHERE sequence={int(f['sequence'])};")
    def test_11_assertion_store_failure_does_not_hide_an_observed_session(self):
        self.fault('run_checks',"NEW.workspace_id='pilot' AND NEW.title='Transaction accepted'")
        run=self.admit();result=self.finished(run);self.assertEqual(result['gate'],'Blocked');self.assertFalse(any(c['title']=='Transaction accepted' for c in result['checks']))
        session=self.session(run);self.assertTrue(session['startAcknowledged']);self.assertTrue(session['stopAcknowledged']);self.assertEqual(session['energyWh'],0)
    def test_12_failed_assertion_preserves_acknowledged_energy_without_passing_gate(self):
        run=self.admit(self.suite(self.body(expect=150)));result=self.finished(run);self.assertEqual((result['state'],result['gate']),('Failed','Blocked'))
        session=self.session(run);self.assertTrue(session['stopAcknowledged']);self.assertEqual(session['energyWh'],123)
    def test_13_native_cli_and_readonly_scope_share_the_same_session_contract(self):
        run=self.admit();self.finished(run);session=self.session(run)
        with tempfile.TemporaryDirectory(prefix='evlab-session-cli-') as directory:
            path=Path(directory)/'input.json';path.write_text('{}')
            r=subprocess.run([str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace','pilot','--environment','local','--as','viewer','--operation','sessions.list','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(r.returncode,0,r.stderr);actual=next(s for s in json.loads(r.stdout)['items'] if s['runId']==run['id']);self.assertEqual(actual,session)
        self.call('GET','/v1/workspaces/foreign/environments/private/sessions',status=404)
    def test_14_expiry_hides_projected_session_before_physical_deletion(self):
        run=self.admit();self.finished(run);self.session(run)
        self.lab.sql(f"UPDATE evlab.runs SET finished_at=now()-INTERVAL '8 days' WHERE id='{run['id']}';")
        self.assertFalse(any(s['runId']==run['id'] for s in self.call('GET',self.base+'/sessions')['items']))
        self.call('POST',self.base+'/retention/sweep',{},identity='admin');self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.frames WHERE run_id='{run['id']}';"),'0')
    def test_15_unsealed_metering_policy_sends_no_protocol_frames(self):
        self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
        try:
            run=self.admit();self.lab.sql(f"UPDATE evlab.runs SET snapshot=snapshot-'meteringRevision' WHERE id='{run['id']}';")
            self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api();result=self.finished(run)
            self.assertEqual((result['state'],result['reason'],result['gate']),('InfrastructureError','METERING_POLICY_MISSING','Blocked'));self.assertEqual(self.frames(run),[])
        finally:self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()

    def test_16_fractional_kwh_reaches_api_through_actual_native_persistence(self):
        self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api();process=None;run=None;marker=self.lab.output/'lifecycle-continue'
        try:
            run=self.admit();fence=str(uuid.uuid4())
            self.lab.sql(f"UPDATE evlab.runs SET state='Running',started_at=clock_timestamp(),fence='{fence}',lease_until=clock_timestamp()+INTERVAL '60 seconds' WHERE id='{run['id']}';")
            env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_TEST_DATA_DIRECTORY=str(self.lab.db.DATA),LAB_JOB_WORKSPACE='pilot',LAB_JOB_ENVIRONMENT='local',LAB_JOB_ID=run['id'],LAB_JOB_FENCE=fence)
            process=subprocess.Popen([str(ROOT/'.local/native/lifecycle-storage-qualification')],cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
            self.assertTrue(select.select([process.stdout],[],[],10)[0],'Native decimal capture readiness not observed.')
            ready=json.loads(process.stdout.readline());self.assertEqual(ready['phase'],'meter-observed')
            session=self.session(run);self.assertEqual((session['meterStartWh'],session['meterRegisterWh'],session['energyWh']),(1,1.1,.1));self.assertFalse(session['stopAcknowledged'])
            marker.write_text('continue owned fixture\n');output,error=process.communicate(timeout=10);self.assertEqual(process.returncode,0,error)
            self.assertEqual(json.loads(output)['phase'],'stop-observed');session=self.session(run);self.assertTrue(session['stopAcknowledged']);self.assertEqual(session['energyWh'],1)
        finally:
            marker.write_text('continue owned fixture\n')
            if process and process.poll() is None:
                try:process.communicate(timeout=8)
                except subprocess.TimeoutExpired:process.kill();process.communicate(timeout=3)
            if run:
                self.lab.sql(f"UPDATE evlab.runs SET state='InfrastructureError',cleanup='Complete',gate='Blocked',reason='OWNED_DECIMAL_STORAGE_FIXTURE',finished_at=clock_timestamp(),lease_until=NULL,fence=NULL,expected_frame_count=(SELECT count(*) FROM evlab.frames WHERE run_id='{run['id']}'),expected_check_count=0 WHERE id='{run['id']}';")
            marker.unlink(missing_ok=True);self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()

if __name__=='__main__':unittest.main(verbosity=2)
