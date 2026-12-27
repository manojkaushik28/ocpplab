"""Native201 redaction and optional owned PG capture; never the normal database."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import unittest
import uuid

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab,DATABASE

OUTPUT=ROOT/'.local/dev045-evidence201'
BINARY=OUTPUT/'evidence-qualification'
ARTIFACTS=ROOT/'.local/ocpp201-runtime/artifacts'
SOURCES=['apps/api/evidence201.ts','apps/api/evidence_capture201.ts','apps/api/ocpp201-evidence-qualification.ts','apps/api/identity201.ts','apps/api/ocpp201_transport.ts','apps/api/ocpp201_validation.ts','packages/contracts/ocpp201_runtime.ts']
def quote(value):return "'"+str(value).replace("'","''")+"'"
def jsonsql(value):return quote(json.dumps(value))+'::jsonb'
def native(mode,extra=(),env=None):
    done=subprocess.run([str(BINARY),mode,str(ARTIFACTS),*extra],cwd=ROOT,env=dict(os.environ,LAB_MODE='local',**(env or {})),capture_output=True,text=True,timeout=25)
    lines=[line for line in done.stdout.splitlines() if line.startswith('{')]
    if not lines:raise RuntimeError('Native evidence fixture returned no safe result.')
    result=json.loads(lines[-1])
    if done.returncode or not result.get('ok'):raise AssertionError(result)
    return result

class NativeEvidence201(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not BINARY.is_file():raise RuntimeError('Build the dedicated evidence native fixture first.')
        cls.binary=hashlib.sha256(BINARY.read_bytes()).hexdigest()
        cls.pins={path:hashlib.sha256((ROOT/path).read_bytes()).hexdigest() for path in SOURCES}
        cls.results=[]
    def case(self,mode):
        result=native(mode);self.assertGreater(result['checks'],0);self.assertFalse(result['platformIntegrated']);self.assertFalse(result['rawDataExported']);self.results.append(result)
        self.assertEqual(hashlib.sha256(BINARY.read_bytes()).hexdigest(),self.binary)
        for path,sha in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),sha,path+' changed during qualification')
        (OUTPUT/'native-evidence-results.json').write_text(json.dumps({'scope':'isolated native redaction/proof; no product capability','binarySha256':self.binary,'sourceHashes':self.pins,'cases':self.results},indent=2)+'\n')
    def test_01_fixture_identity_order_and_rpc_correlation(self):self.case('aliases')
    def test_02_unknown_raw_values_never_become_known_aliases(self):self.case('unknown')
    def test_03_only_exact_declared_model_metadata_survives(self):self.case('metadata')
    def test_04_group_certificate_free_text_and_custom_fields_masked(self):self.case('private-fields')
    def test_05_transaction_aliases_and_technical_meter_source(self):self.case('meter')
    def test_06_invalid_original_payload_omitted(self):self.case('invalid')
    def test_07_rpc_error_body_omitted(self):self.case('rpc')
    def test_08_node_budget(self):self.case('structure-budget')
    def test_09_frame_byte_budget(self):self.case('byte-budget')
    def test_10_identifier_budget(self):self.case('identifier-budget')
    def test_11_original_exact_validation_reference(self):self.case('references')
    def test_12_private_port_binding(self):self.case('private-binding')
    def test_13_original_verdict_is_not_a_masked_body_verdict(self):self.case('original-proof')

@unittest.skipUnless(os.environ.get('EVLAB_EVIDENCE_PG_READY')=='1','Owned PG turn not activated; native-only cases remain available.')
class NativeEvidence201Database(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not BINARY.is_file():raise RuntimeError('Dedicated evidence binary missing.')
        cls.lab=WorkspaceLab();cls.addClassCleanup(cls.cleanup)
        cls.lab.guard();cls.lab.db.DATA.parent.mkdir(parents=True,exist_ok=True)
        done=subprocess.run([cls.lab.db.tool('initdb'),'-D',str(cls.lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
        if done.returncode:raise RuntimeError('Owned evidence cluster initialization failed.')
        cls.lab.start_db();cls.lab.db.migrate(DATABASE)
        cls.fixture=native('fixture-metadata');cls.results=[]
        cls.env={'EVLAB_OWNED_EVIDENCE_FIXTURE':'1','LAB_DB_PORT':cls.lab.db.PORT,'LAB_DB_NAME':DATABASE,'LAB_DB_USER':'lab'}
        cls.pins={path:hashlib.sha256((ROOT/path).read_bytes()).hexdigest() for path in SOURCES}
        cls.binary=hashlib.sha256(BINARY.read_bytes()).hexdigest()
    @classmethod
    def cleanup(cls):
        cls.lab.close();cls.lab.guard()
        status=subprocess.run([cls.lab.db.tool('pg_ctl'),'-D',str(cls.lab.db.DATA),'status'],capture_output=True).returncode
        if status==0:raise RuntimeError('Owned evidence cluster remains running; refusing removal.')
        if cls.lab.db.DATA.is_symlink() or not cls.lab.db.DATA.resolve().is_relative_to(cls.lab.output.resolve()):raise RuntimeError('Refusing foreign PGDATA removal.')
        shutil.rmtree(cls.lab.db.DATA,ignore_errors=False)
        (OUTPUT/'postgres-fixture-receipt.json').write_text(json.dumps({'fixture':str(cls.lab.output.relative_to(ROOT)),'port':int(cls.lab.db.PORT),'normalPortExcluded':int(cls.lab.db.PORT)!=55439,'stopped':True,'ownedPgdataRemoved':not cls.lab.db.DATA.exists()},indent=2)+'\n')
    def setUp(self):
        self.lab.sql("UPDATE evlab.members SET active=true WHERE workspace_id='pilot' AND identity='engineer';")
        self.run=uuid.uuid4().hex;self.station=uuid.uuid4().hex;self.fence=uuid.uuid4().hex
        snapshot=json.loads(json.dumps(self.fixture['snapshot']));snapshot['station']['id']=self.station
        model='evidence201-model@'+self.run;suite='evidence201-suite@'+self.run
        snapshot['model']['revisionId']=model;snapshot['suite']['revisionId']=suite;snapshot['target']={'revisionId':'ocpp201-internal@1'}
        definition={**snapshot['model']['definition'],'format':'local-ocpp201-model@1','protocol':'OCPP 2.0.1','baselineId':snapshot['baseline'],'profile':snapshot['profile'],
          'name':'Owned evidence201 model','description':'Original bounded capture fixture','kind':'AC','maxPowerKw':7.4,'connectorType':'Type2'}
        suite_definition={'format':'local-ocpp201-suite@1','protocol':'OCPP 2.0.1','baselineId':snapshot['baseline'],'profile':snapshot['profile'],'fixture':self.fixture['fixture'],
          'name':'Owned evidence201 suite','description':'Original isolated capture fixture',
          'steps':[{'id':'Connect','title':'Connect','description':'Own loopback','kind':'connect'},{'id':'Boot','title':'Boot','description':'Observe accepted registration','kind':'boot'}],
          'assertions':[{'id':'Accepted','title':'Accepted','description':'Actual normal boot','afterStep':2,'subject':'registration','expected':'Accepted','required':True}]}
        snapshot['model']['definition']=definition;snapshot['suite']['definition']=suite_definition
        self.lab.sql("INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,schema_revision,model_id,kind) VALUES('pilot','local',"+quote(model)+",'Owned evidence201','OCPP 2.0.1',"+jsonsql(definition)+",'local-ocpp201-model@1',"+quote(model.split('@')[0]+'-'+self.run)+",'AC');"+
          "INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by) VALUES('pilot','local',"+quote(suite)+",'Owned evidence201',"+jsonsql(suite_definition)+",'engineer');"+
          "INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('pilot','local',"+quote(self.station)+','+quote('EVIDENCE-'+self.station)+','+quote(model)+",'ocpp201-internal@1');"+
          "INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,state,snapshot,fence,lease_until,started_at,execution_phase) VALUES('pilot','local',"+quote(self.run)+','+quote(self.station)+','+quote(suite)+",'engineer','Running',"+jsonsql(snapshot)+','+quote(self.fence)+",clock_timestamp()+INTERVAL '1 minute',clock_timestamp(),'Executing');"+
          "INSERT INTO evlab.ocpp201_run_secrets(workspace_id,environment_id,run_id,identity_seed) VALUES('pilot','local',"+quote(self.run)+",repeat('a',64));")
    def tearDown(self):
        self.lab.sql("UPDATE evlab.runs SET state='Cancelled',execution_phase='Finished',finished_at=clock_timestamp() WHERE id="+quote(self.run)+"; UPDATE evlab.members SET active=true WHERE workspace_id='pilot' AND identity='engineer';")
    def case(self,mode):
        result=native(mode,(self.run,self.station,self.fence),self.env);self.assertGreater(result['checks'],0);self.assertFalse(result['platformIntegrated']);self.results.append(result)
        for path,sha in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/path).read_bytes()).hexdigest(),sha,path+' changed during qualification')
        (OUTPUT/'pg-evidence-results.json').write_text(json.dumps({'scope':'one owned disposable native/PG evidence fixture; no normal API','binarySha256':self.binary,'sourceHashes':self.pins,'cases':self.results},indent=2)+'\n')
    def test_01_persisted_scoped_original_reference_and_correlation(self):self.case('pg-persist')
    def test_02_actual_wire_station_only_and_exact_written_time(self):self.case('pg-wire')
    def test_03_concurrent_callbacks_fifo(self):self.case('pg-fifo')
    def test_04_foreign_context_no_effect(self):self.case('pg-context')
    def test_05_stale_fence_no_effect(self):self.case('pg-fence')
    def test_06_current_membership_guard(self):self.case('pg-guard')
    def test_07_original_schema_source_mismatch(self):self.case('pg-source')
    def test_08_foreign_private_source(self):self.case('pg-seed')
    def test_09_deleted_private_source_invalidates_cache(self):self.case('pg-seed-deleted')
    def test_10_reconstructed_capture_cannot_guess_original_ordinal(self):self.case('pg-ordinal')
    def test_11_evidence_expiry(self):self.case('pg-expiry')
    def test_12_cleanup_deadline(self):self.case('pg-cleanup')
    def test_13_rejected_and_ignored_source_diagnostics(self):self.case('pg-diagnostics')
    def test_14_post_insert_guard_loss_rolls_back(self):self.case('pg-rollback')
    def test_15_201_frame_immutable_update(self):self.case('pg-immutability')

if __name__=='__main__':unittest.main(verbosity=2)
