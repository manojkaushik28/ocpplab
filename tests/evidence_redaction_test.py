"""Native wire/storage/export privacy with owned PostgreSQL and loopback peers.

Fixture runs are sealed as InfrastructureError, never as a passed business suite.
Only actual observed boot responses produce a check; absent captures stay absent.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import uuid
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
from artifact_retention import restore_source

SENTINELS=['SERIAL-OWNED-123','TAG-OWNED-123','PARENT-OWNED-123','sk-owned_fixture_0123456789','OWNED_OPAQUE_PRIVATE_VALUE','OwnedPrivateActionToken']

class EvidenceRedaction(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.lab.runner_enabled=False;cls.addClassCleanup(cls.lab.close);cls.lab.initialize()
    def setUp(self):
        self.base='/v1/workspaces/pilot/environments/local'
    def call(self,method,path,body=None,status=200):
        actual,_,value=self.lab.request(method,path,body,key=uuid.uuid4().hex)
        self.assertEqual(actual,status,value);return value
    def fixture(self,mode='roundtrip'):
        station=self.call('POST',self.base+'/stations',{'identity':'PRIVACY-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
        run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':1},202)
        id=run['id'];fence=str(uuid.uuid4())
        self.lab.sql(f"UPDATE evlab.runs SET state='Running',started_at=clock_timestamp(),fence='{fence}',lease_until=clock_timestamp()+INTERVAL '60 seconds' WHERE id='{id}';")
        env=dict(os.environ,LAB_EVIDENCE_MODE=mode)
        peer=subprocess.Popen(['node','tests/evidence_peer.mjs'],cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        try:
            port=json.loads(peer.stdout.readline())['port']
            env.update(LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=self.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME='ev_charging_lab_test',LAB_TEST_DATA_DIRECTORY=str(self.lab.db.DATA),LAB_JOB_WORKSPACE='pilot',LAB_JOB_ENVIRONMENT='local',LAB_JOB_ID=id,LAB_JOB_FENCE=fence,LAB_EVIDENCE_PEER_PORT=str(port))
            process=subprocess.run([str(ROOT/'.local/native/redaction-qualification')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=15)
            self.assertEqual(process.returncode,0,process.stderr);result=json.loads(process.stdout)
            self.assertTrue(result['policyVerified']);self.assertTrue(result['originalPreserved'])
        finally:
            peer.terminate();output,error=peer.communicate(timeout=5)
        self.assertEqual(peer.returncode,0,error);self.assertTrue(json.loads(output)['wireUnchanged'])
        self.assert_private(process.stdout+process.stderr+output+error)
        self.lab.sql(f"UPDATE evlab.runs SET state='InfrastructureError',cleanup='Complete',gate='Blocked',reason='OWNED_PRIVACY_FIXTURE',expected_frame_count={result['captured']},expected_check_count={result['checks']},finished_at=clock_timestamp(),fence=NULL WHERE id='{id}';")
        return id,result
    def assert_private(self,value):
        text=value if isinstance(value,str) else json.dumps(value)
        for sentinel in SENTINELS:self.assertNotIn(sentinel,text)
    def assert_complete_wire_incomplete_suite(self,id,run,report=None):
        # This peer records a boot observation, not the admitted charging suite.
        # Keep checking privacy capture completeness without qualifying absent work.
        self.assertEqual(self.lab.sql(f"SELECT status FROM evlab.run_capture_integrity WHERE id='{id}';"),'Complete')
        self.assertEqual(run['captureIntegrity'],'Incomplete')
        self.assertEqual(len(run['unrecordedChecks']),6)
        self.assertTrue(all(check['resultStatus']=='NotRun' for check in run['unrecordedChecks']))
        self.assertEqual(len(run['checks']),1)
        self.assertTrue(run['checks'][0]['passed'])
        self.assertEqual(run['checks'][0]['resultStatus'],'Legacy')
        if report is not None:self.assertFalse(report['evidenceComplete'])
    def surfaces(self,id):
        run=self.call('GET',self.base+'/runs/'+id)
        frames=self.call('GET',self.base+'/runs/'+id+'/frames')['items']
        traces=self.call('GET',self.base+'/traces?runId='+id)['items']
        report=self.call('GET',self.base+'/runs/'+id+'/report')
        junit=self.call('GET',self.base+'/runs/'+id+'/report?format=junit')
        events=self.call('GET',self.base+'/events?runId='+id)['items']
        self.assertEqual(ET.fromstring(junit).find('testsuite').attrib['errors'],'1')
        self.assertEqual(report['gate'],'Blocked')
        self.assert_private([run,frames,traces,report,junit,events])
        for table in ('frames','run_checks','capture_diagnostics','events','audit'):
            self.assert_private(self.lab.sql(f"SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) FROM evlab.{table} t WHERE workspace_id='pilot' AND environment_id='local';"))
        self.assert_private((self.lab.output/'api.log').read_text())
        return run,frames,report
    def test_01_original_wire_verdict_stable_scoped_aliases_and_all_export_surfaces(self):
        id,result=self.fixture();self.assertEqual(result['code'],'InternalError');self.assertEqual(result['captured'],6)
        run,frames,report=self.surfaces(id)
        self.assert_complete_wire_incomplete_suite(id,run,report)
        self.assertTrue(all(f['schemaValid'] and f['redactionRevision']=='local-redaction@2' and f['schemaVerdictSource']=='original-wire' for f in frames))
        auth=[f for f in frames if f['action']=='Authorize'];self.assertEqual(auth[0]['wire'][1],auth[1]['wire'][1])
        self.assertEqual(auth[1]['wire'][2]['idTagInfo']['status'],'Accepted')
        self.assertTrue(auth[0]['wire'][3]['idTag'].startswith('[REDACTED:'))
        self.assertEqual(frames[-1]['wire'][3],'[REDACTED ERROR DESCRIPTION]');self.assertEqual(frames[-1]['wire'][4],{'redacted':True})
        other,_=self.fixture();other_frames=self.call('GET',self.base+'/runs/'+other+'/frames')['items']
        self.assertNotEqual(auth[0]['wire'][3]['idTag'],next(f for f in other_frames if f['action']=='Authorize' and f['direction']=='out')['wire'][3]['idTag'])
        with tempfile.TemporaryDirectory(prefix='evlab-evidence-cli-') as directory:
            path=Path(directory)/'input.json';path.write_text(json.dumps({'id':id}))
            cli=subprocess.run([str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace','pilot','--environment','local','--as','engineer','--operation','runs.report','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(cli.returncode,0,cli.stderr);self.assert_private(cli.stdout+cli.stderr)
        for identity in ('viewer',):self.assertEqual(self.lab.request('GET',self.base+'/runs/'+id+'/report',identity=identity)[0],403)
        self.assertEqual(self.lab.request('GET','/v1/workspaces/foreign/environments/private/runs/'+id+'/report')[0],404)
    def test_02_malformed_gap_blocks_otherwise_complete_observed_pair(self):
        id,result=self.fixture('malformed');self.assertEqual(result['code'],'OK')
        run,frames,report=self.surfaces(id);self.assertEqual(len(frames),2)
        self.assertEqual(run['captureIntegrity'],'Incomplete');self.assertFalse(report['evidenceComplete'])
        self.assertEqual([(d['code'],d['schemaVerdict'],d['payloadStored']) for d in run['captureGaps']],[('MALFORMED_FRAME','Unavailable',False)])
    def test_03_invalid_original_verdict_retained_without_invalid_secret_body(self):
        id,result=self.fixture('invalid');self.assertEqual(result['code'],'INVALID_RESPONSE')
        run,frames,_=self.surfaces(id);self.assertEqual(run['captureIntegrity'],'Incomplete')
        self.assertFalse(frames[-1]['schemaValid']);self.assertTrue(frames[-1]['wire'][2]['redacted'])
    def test_04_redaction_capacity_fails_closed_with_original_valid_verdict(self):
        id,result=self.fixture('capacity');self.assertEqual(result['code'],'REDACTION_CAPACITY_EXCEEDED')
        run,frames,_=self.surfaces(id);self.assertEqual(len(frames),1)
        self.assertTrue(any(d['code']=='REDACTION_CAPACITY_EXCEEDED' and d['schemaVerdict']=='Valid' and not d['payloadStored'] for d in run['captureGaps']))
        self.assertEqual(run['captureIntegrity'],'Incomplete')
    def test_05_duplicate_response_metadata_is_informational(self):
        id,result=self.fixture('duplicate');self.assertEqual(result['code'],'OK')
        run,frames,_=self.surfaces(id);self.assertEqual(len(frames),2)
        self.assert_complete_wire_incomplete_suite(id,run);self.assertEqual(run['captureGaps'],[])
        self.assertTrue(any(d['code']=='UNMATCHED_OR_DUPLICATE_RESPONSE' and d['severity']=='Info' for d in run['captureDiagnostics']))
    def test_06_binary_rejection_has_metadata_without_stored_payload(self):
        id,result=self.fixture('binary');self.assertEqual(result['code'],'BINARY_FRAME_REJECTED')
        run,frames,_=self.surfaces(id);self.assertEqual(len(frames),1)
        self.assertTrue(any(d['code']=='BINARY_FRAME_REJECTED' and not d['payloadStored'] for d in run['captureGaps']))
    def test_07_unknown_action_reply_preserves_wire_correlation_without_leaking_action(self):
        id,result=self.fixture('unknown');self.assertEqual(result['code'],'OK')
        run,frames,_=self.surfaces(id);self.assertEqual(run['captureIntegrity'],'Incomplete')
        unknown=[f for f in frames if f['action']=='Unsupported'];self.assertEqual(len(unknown),2)
        self.assertEqual(unknown[0]['messageId'],unknown[1]['messageId']);self.assertFalse(unknown[0]['schemaValid'])
        self.assertEqual(unknown[0]['validationReference']['kind'],'unsupported-action')
        self.assertEqual(unknown[0]['schemaFaultCode'],'NotImplemented');self.assertEqual(unknown[1]['validationReference']['kind'],'rpc-error-envelope')
        traces=self.call('GET',self.base+'/traces?runId='+id)['items']
        reply=next(t for t in traces if t['action']=='Unsupported' and t['wire'][0]==4)
        self.assertEqual(str(reply['requestSequence']),str(unknown[0]['sequence']))
    def test_08_control_error_paths_never_echo_unowned_secret_property_names(self):
        sentinel='sk-owned_fixture_0123456789'
        for method,path,body in [('GET',self.base+'/traces?'+sentinel+'=1',None),('POST',self.base+'/stations',{sentinel:'OWNED_OPAQUE_PRIVATE_VALUE'})]:
            value=self.call(method,path,body,400);self.assert_private(value)

class EvidenceUpgrade(unittest.TestCase):
    def test_09_legacy_scrub_is_atomic_with_private_restorable_rollback_copy(self):
        lab=WorkspaceLab();self.addCleanup(lab.close)
        candidate=lab.db.ROOT/'apps/api/migrations/026_evidence_redaction.sql'
        for path in candidate.parent.glob('*.sql'):
            if path.name>='026_':path.unlink()
        lab.db.DATA.parent.mkdir(parents=True,exist_ok=True)
        subprocess.run([lab.db.tool('initdb'),'-D',str(lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],check=True,capture_output=True,timeout=60)
        lab.start_db();database='ev_charging_lab';lab.db.migrate(database)
        id=str(uuid.uuid4());station=str(uuid.uuid4())
        def sql(query):return lab.db.sql(query,database)
        sql(f"""BEGIN;INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('pilot','local','{station}','Owned legacy fixture','generic-ac@1','internal-reference@1');
         INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate,finished_at) VALUES('pilot','local','{id}','{station}','local-charge@1','engineer','{{}}','InfrastructureError','Complete','Blocked',now());
         INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,captured_at) VALUES
          ('pilot','local','{id}','legacy','in','Heartbeat','[4,"legacy-owned-message","InternalError","OWNED_OPAQUE_PRIVATE_VALUE",{{"password":"OWNED_PRIVATE_PASSWORD"}}]',true,'2026-12-24T00:00:00Z'),
          ('pilot','local','{id}','legacy','out','Authorize','[2,"legacy-owned-authorize","Authorize",{{"idTag":"TAG-OWNED-123","idTagInfo":{{"status":"Accepted","parentIdTag":"PARENT-OWNED-123"}}}}]',false,'2026-12-24T00:00:01Z');COMMIT;""")
        before=sql('SELECT jsonb_agg(jsonb_build_object(\'schema\',schema_valid,\'time\',captured_at)) FROM evlab.frames;')
        shutil.copy2(ROOT/'apps/api/migrations/026_evidence_redaction.sql',candidate);lab.db.migrate(database)
        dumps=list((lab.db.ROOT/'.local/rollback').glob('*.dump'));self.assertEqual(len(dumps),1)
        self.assertEqual(dumps[0].stat().st_mode & 0o777,0o600);self.assertEqual(dumps[0].parent.stat().st_mode & 0o777,0o700)
        after=sql('SELECT jsonb_agg(jsonb_build_object(\'schema\',schema_valid,\'time\',captured_at)) FROM evlab.frames;');self.assertEqual(before,after)
        wire=sql('SELECT jsonb_agg(wire) FROM evlab.frames;')
        for sentinel in SENTINELS+['OWNED_PRIVATE_PASSWORD']:self.assertNotIn(sentinel,wire)
        self.assertEqual(sql("SELECT count(*) FROM evlab.capture_diagnostics WHERE code='LEGACY_REDACTION_APPLIED' AND severity='Info';"),'1')
        lab.db.sql('CREATE DATABASE ev_charging_lab_test;','postgres')
        self.assertEqual(restore_source(dumps[0].with_suffix('.json'),lab.db.ROOT),dumps[0])
        restored=subprocess.run([lab.db.tool('pg_restore'),'-h','127.0.0.1','-p',lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','--exit-on-error',str(dumps[0])],capture_output=True,text=True,timeout=30)
        self.assertEqual(restored.returncode,0,'Protected fixture restore failed.')
        self.assertEqual(lab.sql("SELECT count(*) FROM evlab.schema_migrations WHERE name='026_evidence_redaction.sql';"),'0')
        self.assertIn('OWNED_PRIVATE_PASSWORD',lab.sql('SELECT jsonb_agg(wire) FROM evlab.frames;'))
        # The fixture's own secret-bearing rollback copy is no longer needed.
        dumps[0].unlink()
        dumps[0].with_suffix('.json').unlink(missing_ok=True)

if __name__=='__main__':unittest.main(verbosity=2)
