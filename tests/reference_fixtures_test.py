"""Real native suite-owned reference contracts in owned disposable databases."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
import uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

class ReferenceFixtures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
    def call(self,method,path,body=None,status=200,identity='engineer',key=None):
        actual,_,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex)
        self.assertEqual(actual,status,value);return value
    def body(self,reference=None,steps=None):
        return {'name':'Owned reference fixture','steps':steps or [{'kind':'connect'},{'kind':'heartbeat'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':123},{'kind':'assert-energy','value':123},{'kind':'local-stop'}],**({} if reference is None else {'reference':reference})}
    def suite(self,reference=None,steps=None):return self.call('POST',self.base+'/suites',self.body(reference,steps),201)
    def station(self):return self.call('POST',self.base+'/stations',{'identity':'REF-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
    def admit(self,suite,seed=17,station=None):return self.call('POST',self.base+'/runs',{'stationId':(station or self.station())['id'],'suiteRevisionId':suite,'seed':seed},202)
    def finished(self,run,seconds=8):
        deadline=time.monotonic()+seconds
        while time.monotonic()<deadline:
            value=self.call('GET',self.base+'/runs/'+run['id'])
            if value['state'] not in ('Queued','Running'):return value
            time.sleep(.03)
        self.fail('Owned run did not finish within fixture bound.')
    def frames(self,run):return self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
    def test_01_same_revision_seed_produces_same_logical_replies_and_isolated_state(self):
        suite=self.suite();original=self.call('GET',self.base+'/suites/'+suite['revisionId'])
        outcomes=[]
        for seed in [17,17,18]:
            run=self.finished(self.admit(suite['revisionId'],seed));self.assertEqual((run['state'],run['gate']),('Passed','Passed'))
            self.assertEqual(run['referenceState']['phase'],'Closed');self.assertEqual(run['referenceState']['meterWh'],123);self.assertIsNone(run['referenceState']['transactionId'])
            clock=[f['wire'][2]['currentTime'] for f in self.frames(run) if f['direction']=='in' and f['action'] in ('BootNotification','Heartbeat')]
            outcomes.append((clock,run['referenceState'],run['snapshot']['referenceFixture']))
            self.assertEqual(self.call('GET',self.base+'/runs/'+run['id']+'/report')['run']['referenceState'],run['referenceState'])
        self.assertEqual(outcomes[0],outcomes[1]);self.assertNotEqual(outcomes[0][0],outcomes[2][0]);self.assertEqual(outcomes[0][2],outcomes[2][2])
        self.assertEqual(self.call('GET',self.base+'/suites/'+suite['revisionId']),original)
    def test_02_expected_negative_profiles_pass_without_creating_a_transaction(self):
        for status in ['Pending','Rejected']:
            suite=self.suite({'bootStatus':status},[{'kind':'connect','expect':status}]);run=self.finished(self.admit(suite['revisionId']))
            self.assertEqual((run['state'],run['gate']),('Passed','Passed'));self.assertFalse(run['referenceState']['registered']);self.assertEqual(len(self.frames(run)),2)
        for status in ['Invalid','Blocked']:
            suite=self.suite({'authorizeStatus':status},[{'kind':'connect'},{'kind':'authorize','expect':status}]);run=self.finished(self.admit(suite['revisionId']))
            self.assertEqual((run['state'],run['gate']),('Passed','Passed'));self.assertIsNone(run['referenceState']['transactionId'])
            self.assertFalse(any(f['action']=='StartTransaction' for f in self.frames(run)))
    def test_03_invalid_configuration_creates_no_revision_or_protocol_side_effect(self):
        rule={'action':'Heartbeat','onCall':1,'delayMs':1}
        invalid=[{'revision':'unreviewed'},{'bootStatus':'Unknown'},{'authorizeStatus':'Unknown'},{'response':{'status':'nonsense'}},
          {'clock':{'origin':'2026-02-30T00:00:00.000Z','tickMs':1}},{'clock':{'origin':'2026-01-01T00:00:00Z','tickMs':1}},
          {'clock':{'origin':'2026-01-01T00:00:00.000Z','tickMs':60001}},{'rules':None},{'rules':[rule]*17},{'rules':[rule,rule]},
          {'rules':[{**rule,'action':'Reset'}]},{'rules':[{**rule,'onCall':0}]},{'rules':[{**rule,'onCall':33}]},
          {'rules':[{**rule,'delayMs':-1}]},{'rules':[{**rule,'delayMs':30001}]},{'rules':[{'action':'Heartbeat','onCall':1}]},
          {'rules':[{**rule,'errorCode':'OccurrenceConstraintViolation'}]},{'rules':[{**rule,'payload':{'currentTime':'invalid'}}]},
          {'rules':[{**rule,'onCall':i+1,'delayMs':30000} for i in range(9)]}]
        before=self.lab.sql('SELECT (SELECT count(*) FROM evlab.suites)||\':\'||(SELECT count(*) FROM evlab.frames);')
        for ref in invalid:self.call('POST',self.base+'/suites',self.body(ref),400)
        self.assertEqual(self.lab.sql('SELECT (SELECT count(*) FROM evlab.suites)||\':\'||(SELECT count(*) FROM evlab.frames);'),before)
    def test_04_revisions_retries_and_database_immutability_preserve_original_fixture(self):
        body=self.body({'rules':[{'action':'Heartbeat','onCall':1,'delayMs':1}]});key=uuid.uuid4().hex
        with ThreadPoolExecutor(max_workers=5) as pool:replies=list(pool.map(lambda _:self.lab.request('POST',self.base+'/suites',body,key=key),range(5)))
        self.assertTrue(all(r[0]==201 for r in replies),replies);self.assertEqual(len({r[2]['revisionId'] for r in replies}),1)
        original=replies[0][2];self.call('POST',self.base+'/suites',{**body,'name':'Changed'},409,key=key)
        new=self.call('POST',self.base+'/suites/'+original['revisionId']+'/revisions',self.body({'authorizeStatus':'Blocked'}),201)
        self.assertNotEqual(original['revisionId'],new['revisionId']);self.assertEqual(self.call('GET',self.base+'/suites/'+original['revisionId'])['definition'],original['definition'])
        with self.assertRaises(RuntimeError):self.lab.sql(f"UPDATE evlab.suites SET definition=definition||'{{\"reference\":{{}}}}'::jsonb WHERE workspace_id='pilot' AND revision_id='{original['revisionId']}';")
    def test_05_native_cli_and_catalog_share_the_reference_contract(self):
        body=self.body({'clock':{'origin':'2026-01-01T00:00:00.000Z','tickMs':500},'rules':[{'action':'Heartbeat','onCall':1,'delayMs':10}]})
        with tempfile.TemporaryDirectory(prefix='evlab-reference-cli-') as directory:
            path=Path(directory)/'input.json';path.write_text(json.dumps({'body':body,'idempotencyKey':uuid.uuid4().hex}))
            command=[str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace','pilot','--environment','local','--as','engineer']
            r=subprocess.run(command+['--operation','suites.create','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(r.returncode,0,r.stderr);saved=json.loads(r.stdout);self.assertEqual(saved['definition']['reference']['clock']['tickMs'],500)
            path.write_text(json.dumps({'id':saved['revisionId']}));r=subprocess.run(command+['--operation','suites.get','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(r.returncode,0,r.stderr);self.assertEqual(json.loads(r.stdout)['definition'],saved['definition'])
    def test_06_scope_and_readonly_access_do_not_confer_fixture_mutation(self):
        suite=self.suite();self.call('GET',self.base+'/suites/'+suite['revisionId'],identity='viewer')
        self.call('POST',self.base+'/suites',self.body(),403,identity='viewer')
        self.call('POST',self.base+'/suites/'+suite['revisionId']+'/revisions',self.body(),403,identity='viewer')
        self.call('GET','/v1/workspaces/foreign/environments/private/suites/'+suite['revisionId'],status=404)
        self.call('GET',self.base+'/suites/foreign%401',status=404)
    def test_07_configured_protocol_errors_are_observed_and_never_passing_effects(self):
        for action in ['BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction']:
            suite=self.suite({'rules':[{'action':action,'onCall':1,'errorCode':'InternalError'}]});run=self.finished(self.admit(suite['revisionId']))
            self.assertEqual((run['state'],run['reason'],run['gate']),('InfrastructureError','InternalError','Blocked'))
            errors=[f for f in self.frames(run) if f['wire'][0]==4];self.assertTrue(errors)
            self.assertTrue(all(f['schemaValid'] and f['validationReference']['kind']=='rpc-error-envelope' for f in errors))
            # A persisted definitive error plus the owned reference state permits
            # cleanup. Missing/invalid acknowledgments retain separate uncertainty.
            self.assertEqual(run['cleanup'],'Complete');self.assertIsNone(run['referenceState']['transactionId'])
    def test_08_bounded_wall_delay_and_seed_clock_are_independent(self):
        suite=self.suite({'clock':{'origin':'2026-01-01T00:00:00.000Z','tickMs':60000},'rules':[{'action':'Heartbeat','onCall':1,'delayMs':120}]})
        started=time.monotonic();run=self.finished(self.admit(suite['revisionId']));self.assertGreaterEqual(time.monotonic()-started,.1)
        self.assertEqual(run['gate'],'Passed');self.assertEqual(run['referenceState']['revision'],'local-reference-fixture@2')
    def test_09_source_expiry_hides_and_physically_purges_reference_state(self):
        run=self.finished(self.admit(self.suite()['revisionId']));id=run['id'];self.assertIsNotNone(run['referenceState'])
        self.lab.sql(f"UPDATE evlab.runs SET finished_at=now()-INTERVAL '8 days' WHERE id='{id}';")
        expired=self.call('GET',self.base+'/runs/'+id);self.assertIsNone(expired['referenceState']);self.assertEqual(expired['gate'],'Blocked')
        self.call('POST',self.base+'/retention/sweep',{},identity='admin');self.assertEqual(self.lab.sql(f"SELECT reference_state IS NULL FROM evlab.runs WHERE id='{id}';"),'t')
        self.lab.sql(f"UPDATE evlab.runs SET reference_state='{{\"restored\":true}}'::jsonb WHERE id='{id}';")
        self.call('POST',self.base+'/retention/sweep',{},identity='admin');self.assertEqual(self.lab.sql(f"SELECT reference_state IS NULL FROM evlab.runs WHERE id='{id}';"),'t')
    def test_10_unsealed_and_tampered_queued_fixtures_send_no_frames(self):
        self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
        try:
            for patch,reason in [("snapshot-'referenceFixture'",'REFERENCE_SNAPSHOT_MISSING'),("jsonb_set(snapshot,'{referenceFixture,definition,bootStatus}','\"Rejected\"'::jsonb)",'REFERENCE_CHANGED'),("jsonb_set(snapshot,'{suite,definition,name}','\"Altered\"'::jsonb)",'REFERENCE_CHANGED')]:
                self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
                run=self.admit(self.suite()['revisionId']);self.lab.sql(f"UPDATE evlab.runs SET snapshot={patch} WHERE id='{run['id']}';")
                self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api();finished=self.finished(run)
                self.assertEqual((finished['state'],finished['reason'],finished['gate']),('InfrastructureError',reason,'Blocked'));self.assertEqual(self.frames(run),[])
        finally:
            self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
    def test_11_changed_active_definition_stops_dispatch_and_permits_owned_cleanup(self):
        suite=self.suite(steps=[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'wait','value':3000},{'kind':'meter','value':123},{'kind':'local-stop'}]);run=self.admit(suite['revisionId'])
        for _ in range(100):
            if any(f['action']=='StartTransaction' and f['direction']=='in' for f in self.frames(run)):break
            time.sleep(.03)
        else:self.fail('Owned transaction not observed.')
        definition=json.dumps(suite['definition']).replace("'","''")
        try:
            self.lab.sql(f"BEGIN;ALTER TABLE evlab.suites DISABLE TRIGGER immutable_suite;UPDATE evlab.suites SET definition=definition||'{{\"reference\":{{\"bootStatus\":\"Rejected\"}}}}'::jsonb WHERE revision_id='{suite['revisionId']}';ALTER TABLE evlab.suites ENABLE TRIGGER immutable_suite;COMMIT;")
            result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['cleanup']),('InfrastructureError','REFERENCE_CHANGED','Complete'))
            self.assertFalse(any(f['action']=='MeterValues' for f in self.frames(run)));self.assertTrue(any(f['action']=='StopTransaction' for f in self.frames(run)))
        finally:self.lab.sql(f"BEGIN;ALTER TABLE evlab.suites DISABLE TRIGGER immutable_suite;UPDATE evlab.suites SET definition='{definition}'::jsonb WHERE revision_id='{suite['revisionId']}';ALTER TABLE evlab.suites ENABLE TRIGGER immutable_suite;COMMIT;")

class ReferenceUpgrade(unittest.TestCase):
    def test_12_legacy_definition_snapshot_state_and_idempotent_response_are_not_rewritten(self):
        lab=WorkspaceLab();self.addCleanup(lab.close);lab.runner_enabled=False;candidate=lab.db.ROOT/'apps/api/migrations/030_reference_fixtures.sql'
        for path in candidate.parent.glob('*.sql'):
            if path.name>='030_':path.unlink()
        lab.db.DATA.parent.mkdir(parents=True,exist_ok=True);subprocess.run([lab.db.tool('initdb'),'-D',str(lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],check=True,capture_output=True,timeout=60)
        lab.start_db();lab.db.migrate('ev_charging_lab_test');id='legacy-reference-'+uuid.uuid4().hex+'@1';key=uuid.uuid4().hex
        original={'name':'Owned old reference','steps':[{'kind':'connect'}]};normalized={**original,'reference':{'bootStatus':'Accepted','authorizeStatus':'Accepted'}}
        encoded=json.dumps({'parent':None,**normalized},separators=(',',':'))
        lab.sql(f"""BEGIN;INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by) VALUES('pilot','local','{id}','Owned old reference','{json.dumps(original)}','engineer');
         INSERT INTO evlab.idempotency(workspace_id,environment_id,principal,operation,key,body,result)
          SELECT 'pilot','local','engineer','suites.create','{key}','{encoded}',jsonb_build_object('revisionId',revision_id,'name',name,'definition',definition,'createdAt',created_at) FROM evlab.suites WHERE revision_id='{id}';COMMIT;""")
        station=str(uuid.uuid4());run=str(uuid.uuid4());snapshot=json.dumps({'baseline':'ocpp16-ed2-errata-2025-04','engineRevision':'owned-legacy-reference','seed':17,'suite':original})
        lab.sql(f"INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('pilot','local','{station}','OWNED-OLD-REFERENCE','generic-ac@1','internal-reference@1');INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate,finished_at) VALUES('pilot','local','{run}','{station}','{id}','engineer','{snapshot}'::jsonb,'InfrastructureError','Complete','Blocked',now());")
        old_snapshot=lab.sql(f"SELECT snapshot FROM evlab.runs WHERE id='{run}';")
        before=lab.sql(f"SELECT to_jsonb(s) FROM evlab.suites s WHERE revision_id='{id}';");cached=json.loads(lab.sql(f"SELECT result FROM evlab.idempotency WHERE key='{key}';"))
        shutil.copy2(ROOT/'apps/api/migrations/030_reference_fixtures.sql',candidate);lab.db.migrate('ev_charging_lab_test')
        self.assertEqual(lab.sql(f"SELECT to_jsonb(s) FROM evlab.suites s WHERE revision_id='{id}';"),before)
        self.assertEqual(lab.sql(f"SELECT snapshot FROM evlab.runs WHERE id='{run}';"),old_snapshot);self.assertEqual(lab.sql(f"SELECT reference_state IS NULL FROM evlab.runs WHERE id='{run}';"),'t')
        for path in (ROOT/'apps/api/migrations').glob('*.sql'):
            if path.name>'030_reference_fixtures.sql':shutil.copy2(path,candidate.parent/path.name)
        lab.db.migrate('ev_charging_lab_test');lab.start_api()
        old=lab.request('GET','/v1/workspaces/pilot/environments/local/runs/'+run)[2];self.assertIsNone(old['referenceState']);self.assertEqual(old['gate'],'Blocked')
        status,_,value=lab.request('POST','/v1/workspaces/pilot/environments/local/suites',original,key=key);self.assertEqual(status,201,value);self.assertEqual(value,cached)
        self.assertEqual(lab.request('POST','/v1/workspaces/pilot/environments/local/suites',{**original,'reference':{'clock':{'origin':'2026-01-01T00:00:00.000Z','tickMs':1}}},key=key)[0],409)
        self.assertEqual(lab.sql(f"SELECT count(*) FROM evlab.suites WHERE revision_id='{id}';"),'1')

if __name__=='__main__':unittest.main(verbosity=2)
