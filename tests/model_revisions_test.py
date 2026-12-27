"""Native single-station model, wire metadata, immutable history and legacy keys.

Every protocol run uses an owned internal reference. SQL mutation/migration
fixtures belong only to disposable clusters and never fabricate passing runs.
"""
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

class ModelRevisions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize()
    def setUp(self):
        self.w='models-'+uuid.uuid4().hex[:12];self.base=f'/v1/workspaces/{self.w}/environments/local'
        self.lab.sql(f"""BEGIN;INSERT INTO evlab.workspaces(id,name) VALUES('{self.w}','Owned model fixture');
         INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{self.w}','engineering','Engineering');
         INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{self.w}','local','engineering','Local');
         INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{self.w}','engineer','Operator'),('{self.w}','admin','Administrator'),('{self.w}','viewer','Viewer');
         INSERT INTO evlab.export_grants(workspace_id,environment_id,identity,active) VALUES('{self.w}','local','engineer',true);
         INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind)
          SELECT '{self.w}','local',revision_id,name,protocol,configuration,model_id,kind FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1';
         INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES('{self.w}','local','internal-reference@1','Owned reference','internal');
         INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id)
          SELECT '{self.w}','local',revision_id,name,definition,'engineer',series_id FROM evlab.suites WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='local-charge@1';COMMIT;""")
    def call(self,method,path,body=None,status=200,key=None,identity='engineer'):
        actual,_,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex)
        self.assertEqual(actual,status,value);return value
    def body(self,**changes):return {'name':'Owned model','kind':'AC','maxPowerKw':7.4,'connectorType':'Type2',**changes}
    def model(self,**changes):return self.call('POST',self.base+'/models',self.body(**changes),201)
    def station(self,model='generic-ac@1'):
        return self.call('POST',self.base+'/stations',{'identity':'MODEL-'+uuid.uuid4().hex[:12],'modelRevisionId':model,'targetRevisionId':'internal-reference@1'},201)
    def admit(self,station,suite='local-charge@1'):
        return self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite,'seed':1},202)
    def wait(self,read,predicate):
        for _ in range(180):
            value=read()
            if predicate(value):return value
            time.sleep(.03)
        self.fail('Owned model boundary was not observed.')
    def finished(self,run):return self.wait(lambda:self.call('GET',self.base+'/runs/'+run['id']),lambda r:r['state'] not in ('Queued','Running'))
    def frames(self,run):return self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
    def cancel(self,runs):
        for run in runs:
            if self.call('GET',self.base+'/runs/'+run['id'])['state'] in ('Queued','Running'):self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{})
        for run in runs:self.finished(run)
    def long_suite(self):
        return self.call('POST',self.base+'/suites',{'name':'Owned model wait','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'wait','value':20000},{'kind':'meter','value':123},{'kind':'local-stop'}]},201)['revisionId']
    def active(self,run):self.wait(lambda:self.frames(run),lambda f:any(x['action']=='StartTransaction' and x['direction']=='in' for x in f))
    def test_01_original_legacy_configuration_projection_and_database_immutability(self):
        original=self.lab.sql(f"SELECT configuration::text FROM evlab.models WHERE workspace_id='{self.w}';")
        legacy=self.call('GET',self.base+'/models/generic-ac%401')
        self.assertEqual(legacy['schemaRevision'],'legacy-single-connector@1');self.assertTrue(legacy['runtimeCompatible'])
        self.assertEqual(legacy['runtimeConfiguration']['evses'][0]['connectors'][0]['ocpp16ConnectorId'],1)
        self.assertNotIn('evses',legacy['configuration']);self.assertEqual(legacy['lineageQuality'],'Legacy')
        for assignment in ["name='Changed'","configuration=configuration||'{\"maxPowerKw\":99}'::jsonb","schema_revision='unsupported'","revision=2"]:
            with self.assertRaises(RuntimeError):self.lab.sql(f"UPDATE evlab.models SET {assignment} WHERE workspace_id='{self.w}';")
        self.assertEqual(self.lab.sql(f"SELECT configuration::text FROM evlab.models WHERE workspace_id='{self.w}';"),original)
        self.call('GET',self.base+'/models/foreign-model%401',status=404)
        self.call('POST',self.base+'/models',self.body(),403,identity='viewer')
    def test_02_ac_dc_custom_profiles_and_actual_native_boot_metadata(self):
        for kind,connector in [('AC','Type2'),('DC','CCS2'),('DC','CHAdeMO'),('Custom','Custom'),('Custom','CCS2')]:
            m=self.model(kind=kind,connectorType=connector,vendor='Owned Model Lab',wireModel='Owned '+kind,firmwareVersion='fixture.1')
            self.assertEqual(m['schemaRevision'],'local-single-model@2');self.assertEqual(m['source'],'Simulated')
            self.assertEqual(m['configuration']['evses'][0]['connectors'][0]['maxPowerKw'],7.4)
            run=self.admit(self.station(m['revisionId']));result=self.finished(run)
            self.assertEqual((result['state'],result['gate']),('Passed','Passed'))
            boot=next(f for f in self.frames(run) if f['action']=='BootNotification' and f['direction']=='out')
            self.assertEqual((boot['wire'][3]['chargePointVendor'],boot['wire'][3]['chargePointModel'],boot['wire'][3]['firmwareVersion']),('Owned Model Lab','Owned '+kind,'fixture.1'))
            self.assertTrue(boot['schemaValid']);self.assertEqual(result['snapshot']['model']['fingerprint'],m['fingerprint'])
        self.assertEqual(self.model(maxPowerKw=.05)['configuration']['maxPowerKw'],.05)
    def test_03_invalid_topology_units_profile_and_metadata_never_create_revisions(self):
        mapping={'connectorId':1,'ocpp16ConnectorId':1,'connectorType':'Type2','maxPowerKw':7.4,'powerUnit':'kW'}
        invalid=[{'kind':'AC','connectorType':'CCS2'},{'kind':'DC','connectorType':'Type2'},{'maxPowerKw':0},{'maxPowerKw':1001},
         {'vendor':'x'*21},{'wireModel':'x'*21},{'firmwareVersion':'x'*51},{'vendor':'unsafe\nvalue'},{'evses':[]},
         {'evses':[{'evseId':1,'connectors':[mapping,mapping]}]},
         {'evses':[{'evseId':0,'connectors':[mapping]}]},
         {'evses':[{'evseId':1,'connectors':[{**mapping,'connectorId':0}]}]},
         {'evses':[{'evseId':1,'connectors':[{**mapping,'powerUnit':'W'}]}]},
         {'evses':[{'evseId':1,'connectors':[{**mapping,'maxPowerKw':22}]}]}]
        before=self.lab.sql(f"SELECT count(*) FROM evlab.models WHERE workspace_id='{self.w}';")
        for patch in invalid:self.call('POST',self.base+'/models',self.body(**patch),400)
        self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.models WHERE workspace_id='{self.w}';"),before)
        id='unsupported-'+uuid.uuid4().hex+'@1'
        self.lab.sql(f"INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind) VALUES('{self.w}','local','{id}','Owned incompatible legacy model','OCPP 1.6J','{{\"connectorCount\":1,\"maxPowerKw\":22,\"connectorType\":\"CCS2\"}}','{id}','AC');")
        self.assertFalse(self.call('GET',self.base+'/models/'+id)['runtimeCompatible'])
        self.call('POST',self.base+'/stations',{'identity':'OWNED-INVALID-MODEL','modelRevisionId':id,'targetRevisionId':'internal-reference@1'},400)
        station=str(uuid.uuid4())
        self.lab.sql(f"INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('{self.w}','local','{station}','OWNED-BYPASSED-MODEL','{id}','internal-reference@1');")
        self.call('POST',self.base+'/runs',{'stationId':station,'suiteRevisionId':'local-charge@1','seed':1},403)
        self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.frames WHERE workspace_id='{self.w}';"),'0')
    def test_04_concurrent_family_revisions_retries_and_original_parent_lineage(self):
        root=self.model();path=self.base+'/models/'+root['revisionId']+'/revisions';key='same-'+uuid.uuid4().hex
        with ThreadPoolExecutor(max_workers=6) as pool:replies=list(pool.map(lambda _:self.lab.request('POST',path,self.body(maxPowerKw=11),key=key),range(6)))
        self.assertTrue(all(r[0]==201 for r in replies),replies);self.assertEqual(len({r[2]['revisionId'] for r in replies}),1)
        self.call('POST',path,self.body(maxPowerKw=22),409,key)
        with ThreadPoolExecutor(max_workers=5) as pool:more=list(pool.map(lambda n:self.lab.request('POST',path,self.body(maxPowerKw=12+n),key=uuid.uuid4().hex),range(5)))
        self.assertTrue(all(r[0]==201 for r in more),more)
        self.assertEqual(sorted([replies[0][2]['revision']]+[r[2]['revision'] for r in more]),list(range(2,8)))
        self.assertTrue(all(r[2]['parentRevisionId']==root['revisionId'] for r in more));self.assertEqual(self.call('GET',self.base+'/models/'+root['revisionId']),root)
    def test_05_revision_does_not_change_station_reference_or_actual_run_snapshot(self):
        m=self.model();station=self.station(m['revisionId']);run=self.admit(station)
        next_model=self.call('POST',self.base+'/models/'+m['revisionId']+'/revisions',self.body(maxPowerKw=22),201)
        result=self.finished(run);self.assertEqual(result['gate'],'Passed')
        self.assertEqual(result['snapshot']['model']['fingerprint'],m['fingerprint']);self.assertEqual(result['snapshot']['station']['configuration']['maxPowerKw'],7.4)
        self.assertEqual(self.call('GET',self.base+'/stations/'+station['id'])['modelRevisionId'],m['revisionId'])
        self.assertEqual(next_model['parentRevisionId'],m['revisionId']);self.assertEqual(next_model['configuration']['maxPowerKw'],22)
        report=self.call('GET',self.base+'/runs/'+run['id']+'/report');self.assertEqual(report['run']['snapshot']['model']['fingerprint'],m['fingerprint'])
    def test_06_queued_station_model_substitution_fails_before_any_frame(self):
        suite=self.long_suite();blockers=[self.admit(self.station(),suite) for _ in range(2)];self.addCleanup(self.cancel,blockers)
        for run in blockers:self.active(run)
        m=self.model();station=self.station(m['revisionId']);run=self.admit(station);self.assertEqual(run['state'],'Queued')
        replacement=self.call('POST',self.base+'/models/'+m['revisionId']+'/revisions',self.body(maxPowerKw=22),201)
        self.lab.sql(f"UPDATE evlab.stations SET model_revision_id='{replacement['revisionId']}' WHERE workspace_id='{self.w}' AND id='{station['id']}';")
        self.cancel(blockers);result=self.finished(run)
        self.assertEqual((result['state'],result['reason'],result['gate']),('InfrastructureError','MODEL_CHANGED','Blocked'))
        self.assertEqual(self.frames(run),[]);self.assertEqual(result['snapshot']['model']['fingerprint'],m['fingerprint'])
    def test_07_active_definition_corruption_stops_normal_dispatch_and_permits_only_owned_cleanup(self):
        m=self.model();run=self.admit(self.station(m['revisionId']),self.long_suite());self.active(run)
        original=json.dumps(m['configuration']).replace("'","''")
        try:
            self.lab.sql(f"BEGIN;ALTER TABLE evlab.models DISABLE TRIGGER immutable_model;UPDATE evlab.models SET configuration=configuration||'{{\"maxPowerKw\":99}}'::jsonb WHERE workspace_id='{self.w}' AND revision_id='{m['revisionId']}';ALTER TABLE evlab.models ENABLE TRIGGER immutable_model;COMMIT;")
            result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['cleanup']),('InfrastructureError','MODEL_CHANGED','Complete'))
            frames=self.frames(run);self.assertFalse(any(f['action']=='MeterValues' for f in frames));self.assertTrue(any(f['action']=='StopTransaction' and f['direction']=='out' for f in frames))
        finally:self.lab.sql(f"BEGIN;ALTER TABLE evlab.models DISABLE TRIGGER immutable_model;UPDATE evlab.models SET configuration='{original}'::jsonb WHERE workspace_id='{self.w}' AND revision_id='{m['revisionId']}';ALTER TABLE evlab.models ENABLE TRIGGER immutable_model;COMMIT;")
    def test_08_native_cli_and_optional_explicit_mapping_use_the_same_contract(self):
        mapping=[{'evseId':1,'connectors':[{'connectorId':1,'ocpp16ConnectorId':1,'connectorType':'Type2','maxPowerKw':7.4,'powerUnit':'kW'}]}]
        command=[str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace',self.w,'--environment','local','--as','engineer']
        with tempfile.TemporaryDirectory(prefix='evlab-owned-model-cli-') as directory:
            path=Path(directory)/'input.json';path.write_text(json.dumps({'body':self.body(evses=mapping),'idempotencyKey':uuid.uuid4().hex}))
            cli=subprocess.run(command+['--operation','models.create','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(cli.returncode,0,cli.stderr);model=json.loads(cli.stdout);self.assertTrue(model['runtimeCompatible'])
            path.write_text(json.dumps({'id':model['revisionId']}))
            cli=subprocess.run(command+['--operation','models.get','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(cli.returncode,0,cli.stderr);self.assertEqual(json.loads(cli.stdout)['fingerprint'],model['fingerprint'])
    def test_10_unsealed_or_altered_model_snapshot_sends_no_frame(self):
        self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
        run=self.admit(self.station())
        self.lab.sql(f"UPDATE evlab.runs SET snapshot=(snapshot-'model')||'{{\"version\":4}}'::jsonb WHERE workspace_id='{self.w}' AND id='{run['id']}';")
        self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
        result=self.finished(run)
        self.assertEqual((result['state'],result['reason'],result['gate']),('InfrastructureError','MODEL_SNAPSHOT_MISSING','Blocked'))
        self.assertEqual(self.frames(run),[])
        for path in ('{model,runtimeConfiguration,vendor}','{model,name}'):
            self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
            altered=self.admit(self.station())
            self.lab.sql(f"UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{path}','\"Unreviewed value\"'::jsonb) WHERE workspace_id='{self.w}' AND id='{altered['id']}';")
            self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
            result=self.finished(altered)
            self.assertEqual((result['state'],result['reason']),('InfrastructureError','MODEL_CHANGED'));self.assertEqual(self.frames(altered),[])

class ModelUpgrade(unittest.TestCase):
    def test_09_legacy_migration_preserves_original_model_snapshot_and_pending_request_binding(self):
        lab=WorkspaceLab();self.addCleanup(lab.close);migrations=lab.db.ROOT/'apps/api/migrations'
        for path in migrations.glob('*.sql'):
            if path.name>='028_':path.unlink()
        lab.db.DATA.parent.mkdir(parents=True,exist_ok=True)
        subprocess.run([lab.db.tool('initdb'),'-D',str(lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],check=True,capture_output=True,timeout=60)
        lab.start_db();lab.db.migrate('ev_charging_lab_test')
        id=str(uuid.uuid4());station=str(uuid.uuid4());key='legacy-model-'+uuid.uuid4().hex
        body={'parent':None,'name':'Generic AC','kind':'AC','maxPowerKw':22,'connectorType':'Type2'};encoded=json.dumps(body,separators=(',',':'))
        lab.sql(f"""BEGIN;INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('pilot','local','{station}','OWNED-LEGACY-MODEL','generic-ac@1','internal-reference@1');
         INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate,finished_at) VALUES('pilot','local','{id}','{station}','local-charge@1','engineer','{{"fixture":"ORIGINAL_LEGACY_SNAPSHOT"}}','InfrastructureError','Complete','Blocked',now());
         INSERT INTO evlab.idempotency(workspace_id,environment_id,principal,operation,key,body,result)
          SELECT 'pilot','local','engineer','models.create','{key}','{encoded}',jsonb_build_object('revisionId',revision_id,'modelId',model_id,'revision',revision,'kind',kind,'name',name,'protocol',protocol,'configuration',configuration,'createdAt',created_at)
          FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1';COMMIT;""")
        before=lab.sql("SELECT configuration::text FROM evlab.models WHERE workspace_id='pilot';");snapshot=lab.sql(f"SELECT snapshot FROM evlab.runs WHERE id='{id}';")
        cached=json.loads(lab.sql(f"SELECT result FROM evlab.idempotency WHERE key='{key}';"))
        shutil.copy2(ROOT/'apps/api/migrations/028_model_revisions.sql',migrations/'028_model_revisions.sql');lab.db.migrate('ev_charging_lab_test')
        self.assertEqual(lab.sql("SELECT configuration::text FROM evlab.models WHERE workspace_id='pilot';"),before);self.assertEqual(lab.sql(f"SELECT snapshot FROM evlab.runs WHERE id='{id}';"),snapshot)
        # Current API readiness requires later migrations, after the isolated 028 assertions.
        for path in (ROOT/'apps/api/migrations').glob('*.sql'):
            if path.name>'028_model_revisions.sql':shutil.copy2(path,migrations/path.name)
        lab.db.migrate('ev_charging_lab_test')
        lab.runner_enabled=False;lab.start_api();base='/v1/workspaces/pilot/environments/local'
        status,_,result=lab.request('POST',base+'/models',{k:v for k,v in body.items() if k!='parent'},key=key)
        self.assertEqual(status,201,result);self.assertEqual(result,cached)
        self.assertEqual(lab.request('POST',base+'/models',{**{k:v for k,v in body.items() if k!='parent'},'vendor':'New vendor'},key=key)[0],409)
        self.assertEqual(lab.sql("SELECT count(*) FROM evlab.models WHERE workspace_id='pilot';"),'1')

if __name__=='__main__':unittest.main(verbosity=2)
