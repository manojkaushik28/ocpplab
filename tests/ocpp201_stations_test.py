"""Pure original station contracts; no PostgreSQL/route/authority qualification claim."""
from copy import deepcopy
from pathlib import Path
import json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
def body():return {'identity':'LAB-201_A','modelRevisionId':'owned-model@1','targetRevisionId':'ocpp201-internal@1'}
def row():return {'id':'6a2918c4-602a-4e9b-b336-84627f71db0b','identity':'LAB-201_A','revision':1,'model_revision_id':'owned-model@1','target_revision_id':'ocpp201-internal@1','created_at':'2026-12-26T00:00:00.000Z','archived_at':None,'source':'Simulated','model_protocol':'OCPP 2.0.1','connection_state':'NeverConnected','observed_at':None,'connection_run_id':None,'connection_epoch':None}

class Stations201Pure(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        parent=ROOT/'.local/dev045-stations';parent.mkdir(parents=True,exist_ok=True)
        cls.temp=tempfile.TemporaryDirectory(prefix='pure-',dir=parent);cls.addClassCleanup(cls.temp.cleanup);cls.work=Path(cls.temp.name);cls.module=cls.work/'stations.cjs'
        program='require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:"node",format:"cjs"})'
        subprocess.run(['node','-e',program,str(ROOT/'apps/api/ocpp201_stations.ts'),str(cls.module)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
        cls.driver=cls.work/'run.cjs';cls.driver.write_text(r'''const fs=require('node:fs'),api=require(process.argv[2]);
const values=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),scope={workspaceId:'owned-workspace',environmentId:'local',principal:'engineer',role:'Operator'};
async function run(item){
 const before=JSON.stringify(item.value);let queries=[],gates=0;
 const denyDb={query:async()=>{queries.push('UNEXPECTED_DATABASE_EFFECT');throw new Error('No database in a pure fixture.');}};
 const gate=async()=>{gates++;};
 try{
  let value;
  if(item.kind==='createInput')value=api.stationCreate201Input(item.value);
  else if(item.kind==='rebindInput')value=api.stationRebind201Input(item.value);
  else if(item.kind==='revision')value=api.stationExpectedRevision201(item.value);
  else if(item.kind==='project')value=api.station201Resource(item.value);
  else if(item.kind==='createNoEffect')value=await api.createStation201(denyDb,scope,item.value,item.key??'original-key','request',item.missingGate?undefined:gate);
  else if(item.kind==='rebindNoEffect')value=await api.rebindStation201(denyDb,scope,'owned-station',item.revision??1,item.value,'original-key','request',item.missingGate?undefined:gate);
  else if(item.kind==='archiveNoEffect')value=await api.archiveStation201(denyDb,scope,'owned-station',item.value,'original-key','request',item.missingGate?undefined:gate);
  else if(item.kind==='readMissingGate')value=await api.stations201(denyDb,scope,undefined);
  else if(item.kind==='loadNeutral'){
   const client={query:async(sql,args)=>{queries.push({sql,args});return {rows:item.value?[item.value]:[]};}};
   value=await api.loadStation201(client,{workspaceId:scope.workspaceId,environmentId:scope.environmentId},'6a2918c4-602a-4e9b-b336-84627f71db0b',item.includeArchived??false);
  }else throw new Error('Unknown original fixture.');
  return {ok:true,value,queries,gates,inputUnchanged:before===JSON.stringify(item.value)};
 }catch(error){return {ok:false,code:error.code??'PURE_UNEXPECTED',status:error.status??null,queries,gates,inputUnchanged:before===JSON.stringify(item.value)};}
}
(async()=>{const out=[];for(const item of values)out.push(await run(item));console.log(JSON.stringify(out));})();
''')
    def invoke(self,values):
        path=self.work/'input.json';path.write_text(json.dumps(values));done=subprocess.run(['node',str(self.driver),str(self.module),str(path)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=15);self.assertEqual(done.stderr,'');rows=json.loads(done.stdout);self.assertTrue(all(v['inputUnchanged'] for v in rows));return rows
    def test_01_exact_create_body_keeps_identity_and_original_input(self):
        value=self.invoke([{'kind':'createInput','value':body()}])[0];self.assertTrue(value['ok']);self.assertEqual(value['value'],body());self.assertEqual(value['queries'],[])
    def test_02_create_rejects_unknown_fields_coercion_overflow_and_implicit_trimming(self):
        values=[]
        for change in [{'identity':' LAB-201_A'},{'identity':'L'*65},{'identity':'..unsafe'},{'identity':['LAB-201_A']},{'modelRevisionId':['owned-model@1']},{'targetRevisionId':2},{'protocol':'OCPP 1.6J'},{'id':'caller-owned-id'},{'source':'Physical'},{'archived':False},{'modelRevisionId':'bad revision'}]:values.append({**body(),**change})
        for value in [None,[],{},'station',*values]:
            result=self.invoke([{'kind':'createInput','value':value}])[0];self.assertFalse(result['ok']);self.assertEqual(result['code'],'VALIDATION_FAILED');self.assertEqual(result['queries'],[])
    def test_03_rebind_body_excludes_identity_metadata_and_embedded_revision(self):
        binding={k:v for k,v in body().items() if k!='identity'};good=self.invoke([{'kind':'rebindInput','value':binding}])[0];self.assertTrue(good['ok']);self.assertEqual(good['value'],binding)
        for value in [body(),{**binding,'revision':1},{**binding,'archived':False},{**binding,'modelRevisionId':None},{'targetRevisionId':'ocpp201-internal@1'}]:
            result=self.invoke([{'kind':'rebindInput','value':value}])[0];self.assertFalse(result['ok']);self.assertEqual(result['code'],'VALIDATION_FAILED')
    def test_04_expected_revision_is_a_bounded_integer_not_body_or_coerced_value(self):
        rows=self.invoke([{'kind':'revision','value':v} for v in [1,2147483646,0,-1,0.5,2147483647,'1',[1],{},None,True]])
        self.assertEqual([r['ok'] for r in rows],[True,True]+[False]*9)
    def test_05_original_dto_is_explicit_version_simulated_and_physically_unverified(self):
        result=self.invoke([{'kind':'project','value':row()}])[0];self.assertTrue(result['ok']);dto=result['value'];self.assertEqual(dto['protocol'],'OCPP 2.0.1');self.assertEqual(dto['baselineId'],'ocpp201-ed4-errata-2026-11-app15');self.assertEqual(dto['profile'],'local-ocpp201-internal@1');self.assertEqual(dto['source'],'Simulated');self.assertEqual(dto['physicalCapability'],'Unverified');self.assertEqual(dto['connection'],{'source':'Simulated','state':'NeverConnected','observedAt':None,'qualification':'Unverified'})
        for key in ['connectorStatus','transactionId','registrationStatus','heartbeatIntervalSeconds','referenceState','model','configuration']:self.assertNotIn(key,dto)
    def test_06_old_ready_or_numeric_status_cannot_become_201_readiness(self):
        value=row();value.update(connection_state='Ready',registration_status='Accepted',connector_status=2,last_heartbeat_at='2026-12-26T00:01:00.000Z',connection_run_id='old-run',connection_epoch='legacy-epoch',observed_at='2026-12-26T00:01:00.000Z');dto=self.invoke([{'kind':'project','value':value}])[0]['value'];self.assertEqual(dto['connection']['state'],'Unknown');self.assertEqual(dto['connection']['qualification'],'Unverified');self.assertNotIn('registrationStatus',dto);self.assertNotIn('connector_status',json.dumps(dto))
    def test_07_legacy_protocol_bad_metadata_physical_source_and_invalid_archive_do_not_project(self):
        values=[]
        for change in [{'model_protocol':'OCPP 1.6J'},{'source':'Physical'},{'revision':0},{'revision':'1'},{'created_at':'not-time'},{'archived_at':'not-time'},{'identity':['LAB_A']}]:values.append({**row(),**change})
        for result in self.invoke([{'kind':'project','value':v} for v in values]):self.assertFalse(result['ok']);self.assertEqual(result['code'],'STATION_SOURCE_UNAVAILABLE')
    def test_08_invalid_writes_and_keys_have_no_database_or_gate_effect(self):
        items=[{'kind':'createNoEffect','value':{**body(),'identity':' bad'}},{'kind':'createNoEffect','value':body(),'key':'bad key'},{'kind':'rebindNoEffect','value':body()},{'kind':'archiveNoEffect','value':0}]
        for result in self.invoke(items):self.assertFalse(result['ok']);self.assertEqual(result['code'],'VALIDATION_FAILED');self.assertEqual(result['queries'],[]);self.assertEqual(result['gates'],0)
    def test_09_missing_mandatory_gate_refuses_reads_writes_and_archive_before_database(self):
        values=[{'kind':'createNoEffect','value':body(),'missingGate':True},{'kind':'rebindNoEffect','value':{'modelRevisionId':'owned-model@1','targetRevisionId':'ocpp201-internal@1'},'missingGate':True},{'kind':'archiveNoEffect','value':1,'missingGate':True},{'kind':'readMissingGate','value':None}]
        for result in self.invoke(values):self.assertFalse(result['ok']);self.assertEqual(result['code'],'RESOURCE_GUARD_REQUIRED');self.assertEqual(result['queries'],[])
    def test_10_transaction_neutral_loader_issues_one_scoped_version_query_and_no_transaction(self):
        value=self.invoke([{'kind':'loadNeutral','value':row()}])[0];self.assertTrue(value['ok']);self.assertEqual(len(value['queries']),1);query=value['queries'][0];self.assertTrue(query['sql'].startswith('SELECT'));self.assertEqual(query['args'],['owned-workspace','local',row()['id'],'OCPP 2.0.1',False]);self.assertNotIn('BEGIN',query['sql']);self.assertEqual(value['gates'],0)
    def test_11_loader_default_hides_archived_but_explicit_detail_retains_original(self):
        value=row();value['archived_at']='2026-12-26T01:00:00.000Z';a,b=self.invoke([{'kind':'loadNeutral','value':value},{'kind':'loadNeutral','value':value,'includeArchived':True}]);self.assertFalse(a['ok']);self.assertEqual(a['code'],'NOT_FOUND');self.assertTrue(b['ok']);self.assertEqual(b['value']['archivedAt'],value['archived_at'])

if __name__=='__main__':unittest.main(verbosity=2)
