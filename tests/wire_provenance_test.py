"""Observed native provenance, offline verdicts and legacy non-reconstruction.

SQL fault injection is restricted to owned disposable databases. Only actual
native runs can produce passing evidence; legacy storage fixtures are blocked.
"""
import json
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
ACTIONS={'BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction'}

class WireProvenance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize()
        cls.base='/v1/workspaces/pilot/environments/local'
        cls.artifacts={a['path']:a for a in json.loads((ROOT/'docs/standards/ocpp16-baseline-candidate.json').read_text())['artifacts']}
    def call(self,method,path,body=None,status=200):
        actual,_,value=self.lab.request(method,path,body,key=uuid.uuid4().hex)
        self.assertEqual(actual,status,value);return value
    def run_actual(self):
        station=self.call('POST',self.base+'/stations',{'identity':'WIRE-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
        run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':1},202)
        for _ in range(200):
            run=self.call('GET',self.base+'/runs/'+run['id'])
            if run['state'] not in ('Queued','Running'):break
            time.sleep(.03)
        self.assertEqual((run['state'],run['gate'],run['captureIntegrity']),('Passed','Passed','Complete'))
        return run,self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
    def test_01_original_schema_identity_and_capture_attempt_order_across_all_surfaces(self):
        run,frames=self.run_actual();self.assertEqual({f['action'] for f in frames},ACTIONS)
        self.assertEqual(run['snapshot']['transportRevision'],'local-ocpp16-transport@3')
        self.assertEqual([int(f['captureOrdinal']) for f in frames],list(range(1,len(frames)+1)))
        for f in frames:
            self.assertEqual(f['provenanceState'],'Observed');self.assertTrue(f['schemaValid']);self.assertIsNone(f['schemaFaultCode'])
            ref=f['validationReference'];path='schemas/json/'+f['action']+('Response' if f['wire'][0]==3 else '')+'.json'
            self.assertEqual((ref['revision'],ref['baseline'],ref['kind']),('local-ocpp16-validation@2','ocpp16-ed2-errata-2025-04','payload-schema'))
            self.assertEqual(ref['schemaPath'],path);self.assertEqual(ref['schemaSha256'],self.artifacts[path]['sha256'])
            schema=json.loads((ROOT/'.local/standards/OCPP_1.6_documentation'/path).read_text());self.assertEqual(ref['schemaId'],schema['id'])
        report=self.call('GET',self.base+'/runs/'+run['id']+'/report');self.assertEqual(report['frames'],frames)
        traces=self.call('GET',self.base+'/traces?runId='+run['id'])['items'];self.assertEqual(len(traces),len(frames))
        for t in traces:
            original=next(f for f in frames if f['sequence']==t['sequence']);self.assertEqual(t['validationReference'],original['validationReference'])
            if t['wire'][0] in (3,4):
                request=next(f for f in frames if f['epoch']==t['epoch'] and f['messageId']==t['messageId'] and f['wire'][0]==2)
                self.assertEqual(str(t['requestSequence']),str(request['sequence']))
        with tempfile.TemporaryDirectory(prefix='evlab-wire-cli-') as directory:
            path=Path(directory)/'input.json';path.write_text(json.dumps({'id':run['id']}))
            cli=subprocess.run([str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace','pilot','--environment','local','--as','engineer','--operation','runs.report','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(cli.returncode,0,cli.stderr);self.assertEqual(json.loads(cli.stdout)['frames'],frames)
    def test_02_new_connection_order_resets_without_reusing_database_sequence(self):
        first,fa=self.run_actual();second,fb=self.run_actual()
        self.assertNotEqual(fa[0]['epoch'],fb[0]['epoch']);self.assertEqual(fa[0]['captureOrdinal'],fb[0]['captureOrdinal'])
        self.assertGreater(int(fb[0]['sequence']),int(fa[-1]['sequence']))
        self.assertTrue(all(f['runId']==second['id'] for f in self.call('GET',self.base+'/traces?runId='+second['id'])['items']))
    def test_03_missing_observed_metadata_blocks_current_gate_and_restores_only_original_copy(self):
        run,frames=self.run_actual();f=frames[0];seq=int(f['sequence']);ref=json.dumps(f['validationReference']).replace("'","''")
        try:
            self.lab.sql(f"UPDATE evlab.frames SET capture_ordinal=NULL,validation_reference=NULL,schema_fault_code=NULL WHERE sequence={seq};")
            detail=self.call('GET',self.base+'/runs/'+run['id']);self.assertEqual((detail['captureIntegrity'],detail['gate']),('Incomplete','Blocked'))
            report=self.call('GET',self.base+'/runs/'+run['id']+'/report');self.assertFalse(report['evidenceComplete']);self.assertEqual(report['gate'],'Blocked')
            missing=next(f for f in report['frames'] if int(f['sequence'])==seq);self.assertEqual(missing['provenanceState'],'LegacyUnavailable');self.assertIsNone(missing['captureOrdinal'])
        finally:self.lab.sql(f"UPDATE evlab.frames SET capture_ordinal={int(f['captureOrdinal'])},validation_reference='{ref}'::jsonb WHERE sequence={seq};")
        self.assertEqual(self.call('GET',self.base+'/runs/'+run['id'])['captureIntegrity'],'Complete')
    def test_04_capture_holes_duplicates_and_inconsistent_shape_fail_closed(self):
        run,frames=self.run_actual();seq=int(frames[-1]['sequence']);ordinal=int(frames[-1]['captureOrdinal'])
        try:
            self.lab.sql(f'UPDATE evlab.frames SET capture_ordinal={ordinal+1} WHERE sequence={seq};')
            self.assertEqual(self.call('GET',self.base+'/runs/'+run['id'])['gate'],'Blocked')
        finally:self.lab.sql(f'UPDATE evlab.frames SET capture_ordinal={ordinal} WHERE sequence={seq};')
        for assignment in ['capture_ordinal=1',"schema_fault_code='ProtocolError'","validation_reference=validation_reference||'{\"schemaSha256\":null}'::jsonb","validation_reference=validation_reference||'{\"extra\":true}'::jsonb"]:
            with self.assertRaises(RuntimeError):self.lab.sql(f'UPDATE evlab.frames SET {assignment} WHERE sequence={seq};')
        self.assertEqual(self.call('GET',self.base+'/runs/'+run['id'])['gate'],'Passed')
    def test_05_offline_fault_classification_provenance_and_no_transport_side_effects(self):
        before=self.lab.sql('SELECT (SELECT count(*) FROM evlab.frames)||\':\'||(SELECT count(*) FROM evlab.runs);')
        cases=[([2,'owned','BootNotification',{'chargePointVendor':'Owned'}],None,'ProtocolError'),
          ([2,'owned','Authorize',{'idTag':3}],None,'TypeConstraintViolation'),
          ([2,'owned','StatusNotification',{'connectorId':1,'errorCode':'NoError','status':'Unknown'}],None,'PropertyConstraintViolation'),
          ([2,'owned','Heartbeat',{'unexpected':True}],None,'FormationViolation'),
          ([2,'owned','OwnedUnknown',{}],None,'NotImplemented'),
          ([3,'owned',{}],None,'FormationViolation'),
          ([3,'owned',{'currentTime':'invalid'}],'Heartbeat','PropertyConstraintViolation'),
          ([4,'owned','OccurenceConstraintViolation','',{}],None,None),
          ([4,'owned','OccurrenceConstraintViolation','',{}],None,'FormationViolation')]
        for frame,action,code in cases:
            payload={'frame':frame};
            if action:payload['action']=action
            result=self.call('POST',self.base+'/protocol/validate',payload)
            self.assertEqual(result['schemaFaultCode'],code,result);self.assertEqual(result['valid'],code is None)
            self.assertTrue(result['offline']);self.assertFalse(result['behavioralQualification'])
            if frame[0]==4 and code is None:self.assertEqual(result['validationReference']['kind'],'rpc-error-envelope')
        self.assertEqual(self.lab.sql('SELECT (SELECT count(*) FROM evlab.frames)||\':\'||(SELECT count(*) FROM evlab.runs);'),before)

class WireUpgrade(unittest.TestCase):
    def test_06_legacy_original_verdict_and_time_remain_without_invented_schema_or_order(self):
        lab=WorkspaceLab();self.addCleanup(lab.close);lab.runner_enabled=False
        candidate=lab.db.ROOT/'apps/api/migrations/029_wire_provenance.sql'
        for path in candidate.parent.glob('*.sql'):
            if path.name>='029_':path.unlink()
        lab.db.DATA.parent.mkdir(parents=True,exist_ok=True)
        subprocess.run([lab.db.tool('initdb'),'-D',str(lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],check=True,capture_output=True,timeout=60)
        lab.start_db();lab.db.migrate('ev_charging_lab_test');id=str(uuid.uuid4());station=str(uuid.uuid4())
        lab.sql(f"""BEGIN;INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('pilot','local','{station}','Owned legacy wire','generic-ac@1','internal-reference@1');
         INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate,finished_at) VALUES('pilot','local','{id}','{station}','local-charge@1','engineer','{{"transportRevision":"local-ocpp16-transport@2","baseline":"ocpp16-ed2-errata-2025-04","engineRevision":"owned-legacy-fixture","seed":1}}','InfrastructureError','Complete','Blocked',now());
         INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,captured_at) VALUES('pilot','local','{id}','legacy','out','Heartbeat','[2,"owned-legacy","Heartbeat",{{}}]',true,clock_timestamp());COMMIT;""")
        before=lab.sql(f"SELECT to_jsonb(f) FROM evlab.frames f WHERE run_id='{id}';")
        shutil.copy2(ROOT/'apps/api/migrations/029_wire_provenance.sql',candidate);lab.db.migrate('ev_charging_lab_test')
        after=json.loads(lab.sql(f"SELECT to_jsonb(f) FROM evlab.frames f WHERE run_id='{id}';"))
        for key in ['capture_ordinal','validation_reference','schema_fault_code']:self.assertIsNone(after.pop(key))
        self.assertEqual(after,json.loads(before))
        for path in (ROOT/'apps/api/migrations').glob('*.sql'):
            if path.name>'029_wire_provenance.sql':shutil.copy2(path,candidate.parent/path.name)
        lab.db.migrate('ev_charging_lab_test');lab.start_api()
        code,_,response=lab.request('GET',f'/v1/workspaces/pilot/environments/local/runs/{id}/frames');self.assertEqual(code,200,response)
        self.assertEqual(response['items'][0]['provenanceState'],'LegacyUnavailable');self.assertTrue(response['items'][0]['schemaValid'])
        self.assertEqual(lab.request('GET',f'/v1/workspaces/pilot/environments/local/runs/{id}')[2]['gate'],'Blocked')

if __name__=='__main__':unittest.main(verbosity=2)
