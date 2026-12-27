"""Controlled legacy parent/replay namespace tests; no database or network access."""
from pathlib import Path
import json,subprocess,unittest
ROOT=Path(__file__).resolve().parents[1]
DRIVER=r'''
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const mode=process.argv[1],queries=[],cache=new Map(),runId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sessionId=runId+'.1';let projected=0,audited=0,replays=0,fullRunReads=0;
const scope={workspaceId:'owned',environmentId:'local',principal:'owned',role:'Administrator',acr:'2',authority:'human-owned'};let client;
const stubs={'./ocpp16':{BASELINE:'fixture-legacy',TRANSPORT_REVISION:'fixture-legacy'},'./store':{verifyScope:async()=>scope},'./auth':{checkAuthority:async()=>{}},'./operation_authority':{assertCurrentOperation:async()=>{}},'./reports':{mayExport:async()=>true},'./test_tariffs':{priceRead:async(c,s,o,fn)=>fn(scope)},'./run_store':{RUN_FIELDS:'id,state,created_at',write:async(c,s,fn)=>fn(scope),idempotent:async()=>{replays++;return {id:'owned-receipt',decision:'Confirmed'};},audit:async()=>{audited++;},getRun:async()=>{fullRunReads++;throw Error('A valid replay must not requalify the mutable case parent');}},'./session_evidence':{projectSessions:row=>{projected++;return [{startRequestSequence:'1',runId:row.runId}];}},'./session_measurements':{sessionIdentity:(r,s)=>r+'.'+s,SESSION_HISTORY_REVISION:'local-session-history@1',measurementHistory:()=>({measurements:{points:[]}})},'./model_policy':{modelResource:()=>{projected++;throw Error('Wrong namespace must not project original model');}}};
function load(file){file=path.resolve(file);if(!path.extname(file))file+='.ts';if(cache.has(file))return cache.get(file).exports;const module={exports:{}};cache.set(file,module);const sandbox={module,exports:module.exports,Object,Buffer,URL,URLSearchParams,console};sandbox.require=r=>{if(stubs[r])return stubs[r];if(r==='node:http'||r==='node:https'||r==='node:child_process')throw Error('Network/process forbidden');if(r.startsWith('node:'))return require(r);if(!r.startsWith('.'))throw Error('Unexpected package '+r);return load(path.resolve(path.dirname(file),r));};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,sandbox);return module.exports;}
const policy=load('apps/api/protocol_scope.ts'),rPolicy=policy.legacyRunSql('r');
function query(fn){client={query:async(sql,args=[])=>{queries.push({sql,args});return fn(sql,args)||{rows:[],rowCount:0};}};}
async function denied(fn,status=404){await assert.rejects(fn,error=>error.status===status);assert.equal(projected,0);assert.equal(audited,0);}
(async()=>{
 if(mode.startsWith('history-')){
  const selected=['history-legacy','history-changed-parent'].includes(mode),expired=mode==='history-expired';
  query(sql=>{if(sql.startsWith('WITH attempts')){assert.equal(sql.split(rPolicy).length-1,2);return {rows:[{evaluatedAt:'2026-12-22T00:00:00.000Z',total:selected?1:0,expired,rows:selected?[{runId,stationId:'station',startSequence:'1',startCapturedAt:'2026-12-22T00:00:00.000Z',retainedFrameCount:0,frames:[]}]:[]}]};}if(sql.startsWith('SELECT r.id,')){assert.ok(sql.includes(rPolicy)&&sql.includes('FOR SHARE OF r'));return {rows:mode==='history-changed-parent'?[]:[{id:runId,expired:false}]};}if(sql.startsWith('SELECT 1 FROM evlab.runs')){assert.ok(sql.includes(policy.legacyRunSql('runs')));return {rows:[]};}return {rows:[]};});
  const fn=()=>load('apps/api/session_history.ts').sessionHistory(client,scope,new URL('http://owned/session-history'),mode==='history-list'?undefined:sessionId,mode==='history-export', 'owned-request');
  if(['history-201','history-export','history-changed-parent'].includes(mode))await denied(fn);else if(expired)await denied(fn,410);else{const out=await fn();assert.ok(mode==='history-list'?out.items.length===0:out.summary.runId===runId);}
 }else if(mode.startsWith('basis-')){
  query(sql=>{if(sql.startsWith('SELECT r.id AS')){assert.ok(sql.includes(rPolicy)&&sql.includes('FOR SHARE OF r'));return {rows:mode==='basis-expired'?[{expired:true}]:[]};}return {rows:[]};});
  await denied(()=>load('apps/api/test_cost_basis.ts').retainedCostBasis(client,scope,sessionId,{}),mode==='basis-expired'?410:404);
 }else if(mode.startsWith('cost-')){
  query(sql=>{if(sql.startsWith('SELECT e.*,p.observation')){assert.ok(sql.includes('JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(e.workspace_id,e.environment_id,e.run_id)'));assert.ok(sql.includes(rPolicy)&&sql.includes('FOR SHARE OF r'));return {rows:mode==='cost-expired-detail'?[{id:'owned-estimate',run_id:runId,start_sequence:'1',association_revision_id:'association@1',evidence_fingerprint:'a'.repeat(64),created_by:'owned',created_at:'2026-12-22T00:00:00.000Z',observation:{private:'MUST_NOT_PROJECT'}}]:[]};}if(sql.startsWith('SELECT(evidence_expired_at')){assert.ok(sql.includes(rPolicy)&&sql.includes('FOR SHARE OF r'));return {rows:['cost-legacy-list','cost-replay'].includes(mode)?[{expired:false,attempt:true}]:mode==='cost-expired-list'||mode==='cost-expired-detail'?[{expired:true,attempt:true}]:[]};}if(sql.startsWith('WITH matches'))return {rows:[{total:0,items:[]}]};return {rows:[]};});
  const api=load('apps/api/test_session_cost.ts');
  if(mode==='cost-legacy-list'){const value=await api.sessionCostList(client,scope,sessionId);assert.equal(value.items.length,0);assert.equal(value.matchedCount,0);}
  else if(mode==='cost-list'||mode==='cost-expired-list')await denied(()=>api.sessionCostList(client,scope,sessionId),mode==='cost-expired-list'?410:404);
  else if(mode==='cost-admission-denied'){await denied(()=>api.saveSessionCost(client,scope,sessionId,{associationRevisionId:'association@1',expectedEvidenceFingerprint:'a'.repeat(64)},'owned-key','owned-request',{}));assert.equal(replays,0);}
  else if(mode==='cost-replay'){await denied(()=>api.saveSessionCost(client,scope,sessionId,{associationRevisionId:'association@1',expectedEvidenceFingerprint:'a'.repeat(64)},'owned-key','owned-request',{}));assert.equal(replays,1);}
  else await denied(()=>api.sessionCostDetail(client,scope,'owned-estimate',mode==='cost-export','owned-request'),mode==='cost-expired-detail'?410:404);
 }else if(mode.startsWith('case-')){
  query(sql=>{if(sql.startsWith('SELECT id,state')){assert.ok(sql.includes(policy.legacyRunSql('runs')));return {rows:[]};}if(sql.startsWith('SELECT 1 FROM evlab.runs r')){assert.ok(sql.includes(rPolicy)&&sql.includes('FOR SHARE OF r'));return {rows:mode==='case-replay'?[{exists:1}]:[]};}return {rows:[]};});
  const api=load('apps/api/case_reviews.ts');if(mode==='case-history'){const out=await api.caseResults(client,scope,api.caseCatalog().items[0].id);assert.equal(out.latestRun,null);}
  else{const fn=()=>api.recordCaseReview(client,scope,runId,{checkId:'capture-continuity',expectedRevision:0,decision:'Confirmed',reason:'Owned original review',evidenceSequences:[]},'owned-key','owned-request');if(mode==='case-replay'){const value=await fn();assert.equal(value.id,'owned-receipt');assert.equal(replays,1);assert.equal(fullRunReads,0);assert.equal(audited,0);}else{await denied(fn);assert.equal(replays,0);}}
 }else throw Error('Unknown fixture');
 console.log(JSON.stringify({passed:true,actualDatabaseCalls:0,networkCalls:0}));
})().catch(error=>{console.error(error);process.exitCode=1});
'''
class LegacySessionCostCaseNamespace(unittest.TestCase):
    def mode(self,name):
        value=subprocess.run(['node','-e',DRIVER,name],cwd=ROOT,capture_output=True,text=True,timeout=20)
        self.assertEqual(value.returncode,0,value.stderr);out=json.loads(value.stdout);self.assertTrue(out['passed']);self.assertEqual(out['actualDatabaseCalls'],0);self.assertEqual(out['networkCalls'],0)
    def test_history_list_namespaces_attempts_and_expiry(self):self.mode('history-list')
    def test_history_201_detail_is_not_found_before_projection(self):self.mode('history-201')
    def test_history_201_export_is_not_found_before_audit(self):self.mode('history-export')
    def test_history_real_legacy_expiry_remains_gone(self):self.mode('history-expired')
    def test_history_legacy_detail_is_preserved(self):self.mode('history-legacy')
    def test_history_changed_parent_is_denied_after_wait_before_projection(self):self.mode('history-changed-parent')
    def test_cost_basis_201_is_denied_before_original_model_projection(self):self.mode('basis-201')
    def test_cost_basis_real_legacy_expiry_remains_gone(self):self.mode('basis-expired')
    def test_saved_cost_201_detail_is_not_found(self):self.mode('cost-detail')
    def test_saved_cost_201_export_is_not_found_without_audit(self):self.mode('cost-export')
    def test_cost_create_201_denied_before_any_receipt_resolution(self):self.mode('cost-admission-denied')
    def test_saved_cost_replay_cannot_bypass_namespace(self):self.mode('cost-replay')
    def test_saved_cost_legacy_expiry_remains_gone(self):self.mode('cost-expired-detail')
    def test_cost_list_201_is_not_found(self):self.mode('cost-list')
    def test_cost_list_legacy_expiry_remains_gone(self):self.mode('cost-expired-list')
    def test_cost_list_valid_legacy_metadata_preserved(self):self.mode('cost-legacy-list')
    def test_case_history_namespaces_before_old_dto(self):self.mode('case-history')
    def test_case_wrong_namespace_denied_before_receipt_resolution(self):self.mode('case-denied')
    def test_case_legacy_receipt_replays_without_mutable_parent_requalification(self):self.mode('case-replay')
if __name__=='__main__':unittest.main(verbosity=2)
