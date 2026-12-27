"""Original service/receipt fixtures with real pure terminal proof. No native PG/API claim."""
from copy import deepcopy
from pathlib import Path
import json,os,subprocess,tempfile,unittest
import ocpp201_result_gate_test as terminal_fixtures
ROOT=Path(__file__).resolve().parents[1]
class Runs201Pure(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  parent=ROOT/'.local/dev045-runs';parent.mkdir(parents=True,exist_ok=True);cls.temp=tempfile.TemporaryDirectory(prefix='pure-',dir=parent);cls.addClassCleanup(cls.temp.cleanup);cls.work=Path(cls.temp.name)
  cls.module=cls.work/'fixture.cjs';entry=cls.work/'entry.ts';entry.write_text('\n'.join('export * as '+name+' from "'+str(ROOT/path)+'";' for name,path in [('api','apps/api/ocpp201_runs.ts'),('gate','apps/api/ocpp201_result_gate.ts'),('assertions','apps/api/ocpp201_assertions.ts'),('schemas','packages/contracts/ocpp201_schemas.ts')]))
  build=r'''require('esbuild').build({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:'node',format:'cjs',plugins:[{name:'original-fixture-loader',setup(b){b.onLoad({filter:/\/ocpp201_result_store\.ts$/},()=>({contents:'export async function terminalInput201(){globalThis.__loaderCalls++;return globalThis.__loaded;}',loader:'js'}));}}]}).catch(e=>{console.error(e.message);process.exitCode=1;});'''
  subprocess.run(['node','-e',build,str(entry),str(cls.module)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
  cls.driver=cls.work/'driver.cjs';cls.driver.write_text(r'''
const fs=require('node:fs'),m=require(process.argv[2]),{Validator}=require(process.argv[4]);
function prepare(d){const fp=m.assertions.fingerprintAssertion201;
 const dataset=c=>({format:'local-ocpp201-assertion-input@1',scope:d.scope,protocol:d.protocol,baselineId:d.baselineId,profile:d.profile,suite:d.admitted.suite,suiteFingerprint:d.admitted.suiteFingerprint,validator:d.admitted.validator,checkpoint:c,source:{state:'Available',complete:true},frames:d.frames.filter(v=>c.receipt.frameSequences.includes(v.sequence)),cores:d.cores.filter(v=>c.receipt.coreIds.includes(v.coreId)),attempts:d.attempts.filter(v=>c.receipt.attemptRecordIds.includes(v.recordId))});
 d.checks=d.admitted.suite.assertions.map(p=>{const payload=m.assertions.evaluateOcpp201Assertion(dataset(d.checkpoints[p.afterStep]),p.id);return {scope:d.scope,checkId:p.id,stepIndex:p.afterStep,subject:p.subject,resultStatus:payload.status,resultReason:payload.reason,fingerprint:fp(payload),sourceCount:payload.refs.length,payload,sources:payload.refs};});
 const refs=[...d.frames.map(v=>({kind:'Frame',id:v.sequence,fingerprint:fp(v)})),...d.cores.map(v=>({kind:'EventCore',id:v.coreId,fingerprint:v.fingerprint})),...d.attempts.map(v=>({kind:'EventAttempt',id:v.recordId,fingerprint:v.fingerprint})),...d.checkpoints.map(v=>({kind:'Checkpoint',id:v.id,fingerprint:v.fingerprint})),...d.checks.map(v=>({kind:'Check',id:v.checkId,fingerprint:v.fingerprint}))];
 const last=d.checkpoints.at(-1),payload={format:'local-ocpp201-terminal-seal@1',policy:m.gate.RESULT201_POLICY,sourceFingerprint:d.admitted.sourceFingerprint,suiteFingerprint:d.admitted.suiteFingerprint,planFingerprint:m.gate.terminal201PlanFingerprint(d.admitted.suite),lastCheckpointId:last.id,lastCheckpointFingerprint:last.fingerprint,recorded:d.recorded,inventoryFingerprint:m.gate.terminal201InventoryFingerprint(refs)};
 d.seal={scope:d.scope,fingerprint:fp(payload),sourceCount:refs.length,payload,sources:refs};return d;}
async function invoke(item){const d=prepare(item.input),queries=[],operations=[];let audits=0,updates=0;global.__loaderCalls=0;
 if(item.fault==='missing')d.checks[0].payload=null;
 if(item.fault==='bad-frame')d.frames[0].wire[1]='raw-sensitive-rpc-id';
 if(item.fault==='raw-token')d.frames.find(f=>f.action==='Authorize'&&f.wire[0]===2).wire[3].idToken.idToken='raw-sensitive-token';
 if(item.fault==='extra-private-field')d.frames.find(f=>f.action==='Authorize'&&f.wire[0]===2).wire[3].privateMaterial='raw-sensitive-content';
 if(item.fault==='raw-certificate')d.frames.find(f=>f.action==='Authorize'&&f.wire[0]===2).wire[3].certificate='raw-sensitive-certificate';
 if(item.fault==='foreign-validator')d.frames[0].validationReference.buildId='f'.repeat(64);
 if(item.expired)d.source={state:'Expired',complete:false};
 const scope={workspaceId:d.scope.workspaceId,environmentId:d.scope.environmentId,principal:'engineer',role:item.viewer?'Viewer':'Operator'};
 let row={id:d.scope.runId,station_id:'owned-station',suite_revision_id:'owned-suite@1',created_by:item.foreignOwner?'other':'engineer',state:item.state??d.recorded.state,gate:d.recorded.gate,cleanup:d.recorded.cleanup,reason:null,created_at:'2026-01-01T00:00:00.000Z',started_at:null,finished_at:null,cancel_requested:item.cancelRequested??false,termination_state:item.termination??null,model_revision_id:item.badBindings?'<unsafe>':'owned-model@1',target_revision_id:item.badBindings?['unsafe']:'owned-target@1',expired:item.expired??false,recorded_state:d.recorded.state,recorded_gate:d.recorded.gate,recorded_cleanup:d.recorded.cleanup,terminal_payload_present:true,expected_count:d.frames.length};
 global.__loaded={run:{id:row.id,stationId:row.station_id,suiteRevisionId:row.suite_revision_id,createdAt:row.created_at,startedAt:null,finishedAt:null,reason:null},input:d};
 const client={query:async(sql,args=[])=>{queries.push({sql,args});if(sql.startsWith('SELECT m.role'))return {rows:[{role:scope.role,revision:1}]};if(sql.startsWith('SELECT id FROM evlab.workspaces'))return {rows:[{id:scope.workspaceId}]};if(/^BEGIN|^COMMIT|^ROLLBACK/.test(sql))return {rows:[]};
 if(sql.startsWith('SELECT 1 FROM evlab.export_grants'))return {rows:item.noEntitlement?[]:[{'?column?':1}]};
 if(sql.startsWith('SELECT count(*) AS total'))return {rows:[{total:item.matched??1}]};
 if(sql.includes('FOR SHARE OF r')||sql.includes('FOR UPDATE OF r'))return {rows:item.wrongVersion?[]:item.op==='list'?Array.from({length:item.rows??1},(_,i)=>({...row,id:i?row.id+'-'+i:row.id})): [row]};
 if(sql.startsWith('SELECT (r.evidence_expired_at'))return {rows:[{expired:item.endExpired??item.expired??false}]};
 if(sql.startsWith('SELECT r.id,(r.evidence_expired_at'))return {rows:Array.from({length:item.rows??1},(_,i)=>({id:i?row.id+'-'+i:row.id,expired:item.endExpired??item.expired??false}))};
 if(sql.startsWith('UPDATE evlab.runs')){updates++;const queued=row.state==='Queued';row={...row,cancel_requested:true,state:queued?(row.termination_state??'Cancelled'):row.state,gate:queued?'Blocked':row.gate,termination_state:row.termination_state??'Cancelled'};return {rows:[row],rowCount:1};}
 if(sql.startsWith('INSERT INTO evlab.audit')){audits++;return {rows:[],rowCount:1};}throw new Error('Unexpected original query.');}};
 const gate=async(c,s,op)=>{operations.push(op);if(item.onlyOperation&&op!==item.onlyOperation||item.revokeAfter&&operations.length>=item.revokeAfter)throw Object.assign(new Error('Original current operation denied.'),{code:'ACCESS_DENIED',status:403});};
 try{let value,op='runs201.'+item.op;
 const g=item.missingGate?undefined:gate,id=item.badId?'../foreign':row.id;
 if(item.op==='list')value=await m.api.listRuns201(client,scope,g);
 if(item.op==='get')value=await m.api.getRun201(client,scope,id,g);
 if(item.op==='frames')value=await m.api.frames201(client,scope,id,g);
 if(item.op==='report')value=await m.api.report201(client,scope,id,g);
 if(item.op==='cancel')value=await m.api.cancelRun201(client,scope,id,'owned-request',g);
 const errors=new Validator().validate(value,m.schemas.OCPP201_RESPONSE_SCHEMAS[op]).errors.map(e=>e.name+':'+e.property);
 return {ok:true,value,queries,operations,loaderCalls:global.__loaderCalls,audits,updates,errors};
 }catch(error){return {ok:false,code:error.code??'UNEXPECTED',status:error.status??null,queries,operations,loaderCalls:global.__loaderCalls,audits,updates};}}
(async()=>{const out=[];for(const item of JSON.parse(fs.readFileSync(process.argv[3],'utf8')))out.push(await invoke(item));console.log(JSON.stringify(out));})();
''')
 def invoke(self,op='get',**kwargs):
  data=kwargs.pop('input',terminal_fixtures.complete());path=self.work/'input.json';path.write_text(json.dumps([{'op':op,'input':data,**kwargs}]))
  p=subprocess.run(['node',str(self.driver),str(self.module),str(path),str(ROOT/'node_modules/jsonschema')],cwd=ROOT,env={**os.environ,'LAB_AUTH_MODE':'development'},capture_output=True,text=True,check=True,timeout=30);self.assertEqual(p.stderr,'');r=json.loads(p.stdout)[0]
  if r['ok']:self.assertEqual(r['errors'],[],r)
  return r
 def test_01_detail_uses_real_terminal_proof_without_exposing_private_source(self):
  r=self.invoke();self.assertTrue(r['ok'],r);self.assertEqual(r['value']['result']['current']['gate'],'Passed');self.assertEqual(r['loaderCalls'],1);self.assertNotIn('snapshot',r['value']);self.assertNotIn('authority',json.dumps(r['value']));self.assertNotIn('wire',json.dumps(r['value']));self.assertEqual(r['operations'],['runs201.get']*2)
 def test_02_missing_gate_and_invalid_id_fail_before_queries(self):
  for args,code in [({'missingGate':True},'RESOURCE_GUARD_REQUIRED'),({'badId':True},'VALIDATION_FAILED')]:
   r=self.invoke(**args);self.assertFalse(r['ok']);self.assertEqual(r['code'],code);self.assertEqual(r['queries'],[])
 def test_03_wrong_version_denied_before_retained_loader(self):
  for op in ['get','frames','report','cancel']:
   r=self.invoke(op,wrongVersion=True);self.assertFalse(r['ok']);self.assertEqual(r['code'],'NOT_FOUND');self.assertEqual(r['loaderCalls'],0);self.assertEqual(r['updates'],0)
 def test_04_detail_expiry_returns_metadata_and_preserves_recorded_statuses(self):
  for args in [{'expired':True},{'endExpired':True}]:
   r=self.invoke(**args);self.assertTrue(r['ok'],r);result=r['value']['result'];self.assertEqual(result['source'],{'state':'Expired','integrity':'Unproven'});self.assertIn('EVIDENCE_EXPIRED',result['current']['reasons']);self.assertEqual(result['recorded']['gate'],'Passed');self.assertTrue(all(c['recordedStatus']=='Passed' and c['currentStatus']=='Inconclusive' for c in result['checks']))
 def test_05_frames_and_report_deny_start_or_end_expiry(self):
  for op in ['frames','report']:
   for args in [{'expired':True},{'endExpired':True}]:
    r=self.invoke(op,**args);self.assertFalse(r['ok'],r);self.assertEqual((r['status'],r['code']),(410,'EVIDENCE_EXPIRED'));self.assertEqual(r['queries'][-1]['sql'],'ROLLBACK')
 def test_06_whole_original_frames_available_with_safe_aliases(self):
  r=self.invoke('frames');self.assertTrue(r['ok'],r);v=r['value'];self.assertEqual(v['availability'],'Available');self.assertEqual(v['returnedCount'],v['expectedCount']);self.assertEqual(v['items'][0]['wire'][1],'rpc-1')
 def test_07_corrupt_frame_or_raw_identity_omitted_from_partial_document(self):
  for fault in ['bad-frame','raw-token','extra-private-field','raw-certificate','foreign-validator']:
   r=self.invoke('frames',fault=fault);self.assertTrue(r['ok'],r);self.assertEqual(r['value']['availability'],'Incomplete');self.assertEqual(r['value']['returnedCount'],r['value']['expectedCount']-1);self.assertNotIn('raw-sensitive',json.dumps(r['value']))
 def test_08_missing_required_source_blocks_report_but_detail_remains_unproven(self):
  r=self.invoke(fault='missing');self.assertTrue(r['ok'],r);self.assertEqual(r['value']['result']['source']['integrity'],'Unproven');r=self.invoke('report',fault='missing');self.assertEqual((r['status'],r['code']),(503,'OCPP201_REPORT_SOURCE_UNAVAILABLE'))
 def test_09_complete_failed_comparison_is_still_exportable_under_report_grant_only(self):
  d=terminal_fixtures.complete();d['admitted']['suite']['assertions'][0]['expected']=not d['admitted']['suite']['assertions'][0]['expected'];d['recorded']={'state':'Failed','gate':'Blocked','cleanup':'Complete'}
  r=self.invoke('report',input=d,onlyOperation='runs201.report');self.assertTrue(r['ok'],r);self.assertEqual(r['value']['frames']['availability'],'Available');self.assertEqual(r['value']['run']['result']['current']['gate'],'Blocked');self.assertIn('REQUIRED_COMPARISON_FAILED',r['value']['run']['result']['current']['reasons']);self.assertEqual(r['operations'],['runs201.report']*2)
 def test_10_current_authority_denial_after_source_loading_rolls_back(self):
  for op in ['get','frames','report']:
   r=self.invoke(op,revokeAfter=2);self.assertFalse(r['ok']);self.assertEqual(r['code'],'ACCESS_DENIED');self.assertEqual(r['queries'][-1]['sql'],'ROLLBACK')
 def test_11_list_metadata_never_calls_loader_or_claims_current_gate(self):
  r=self.invoke('list',matched=201,rows=200);self.assertTrue(r['ok'],r);v=r['value'];self.assertEqual((v['matchedCount'],v['returnedCount'],v['truncated']),(201,200,True));self.assertEqual(r['loaderCalls'],0);self.assertTrue(all(i['qualification']=='NotEvaluated' and 'result' not in i for i in v['items']));self.assertTrue(all('snapshot' not in i for i in v['items']))
 def test_12_list_ttl_recheck_and_malformed_binding_nulls(self):
  r=self.invoke('list',endExpired=True,badBindings=True);self.assertTrue(r['ok'],r);v=r['value']['items'][0];self.assertEqual(v['evidenceState'],'Expired');self.assertIsNone(v['bindings']['modelRevisionId']);self.assertIsNone(v['bindings']['targetRevisionId'])
 def test_13_queued_cancel_minimal_own_grant_no_execution_or_read(self):
  r=self.invoke('cancel',state='Queued',onlyOperation='runs201.cancel');self.assertTrue(r['ok'],r);v=r['value'];self.assertEqual((v['state'],v['terminationState'],v['accepted']),('Cancelled','Cancelled',True));self.assertEqual(r['audits'],1);self.assertEqual(r['loaderCalls'],0);self.assertTrue(all(op=='runs201.cancel' for op in r['operations']))
 def test_14_repeated_or_terminal_cancel_has_no_duplicate_audit(self):
  for state in ['Running','Cancelled','Passed']:
   r=self.invoke('cancel',state=state,cancelRequested=True,termination='Cancelled' if state!='Passed' else None);self.assertTrue(r['ok'],r);self.assertEqual((r['updates'],r['audits']),(0,0))
 def test_15_running_late_cancel_preserves_prior_cause(self):
  r=self.invoke('cancel',state='Running',termination='TimedOut');self.assertTrue(r['ok'],r);v=r['value'];self.assertEqual(v['terminationState'],'TimedOut');self.assertTrue(v['cancelRequested']);self.assertFalse(v['accepted']);self.assertEqual(v['state'],'Running')
 def test_16_foreign_owner_and_viewer_denied_before_cancel_effect(self):
  for args in [{'foreignOwner':True},{'viewer':True}]:
   r=self.invoke('cancel',state='Running',**args);self.assertFalse(r['ok'],r);self.assertEqual(r['code'],'ACCESS_DENIED');self.assertEqual((r['updates'],r['audits']),(0,0))
 def test_17_report_requires_distinct_current_export_entitlement_before_loading(self):
  r=self.invoke('report',onlyOperation='runs201.report',noEntitlement=True);self.assertFalse(r['ok']);self.assertEqual(r['code'],'ACCESS_DENIED');self.assertEqual(r['loaderCalls'],0);self.assertEqual(r['queries'][-1]['sql'],'ROLLBACK')
if __name__=='__main__':unittest.main(verbosity=2)
