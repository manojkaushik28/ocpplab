"""Pure controlled stored-result namespace tests; no database/provider/network calls."""
from pathlib import Path
import json,subprocess,unittest
ROOT=Path(__file__).resolve().parents[1]
DRIVER=r'''
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const mode=process.argv[1],queries=[],cache=new Map();
const scope={workspaceId:'owned',environmentId:'local',principal:'owned-user',authority:'human-owned',membershipRevision:1,role:'Administrator',acr:'2'};
let client;const stubs={'./store':{verifyScope:async()=>scope},'./auth':{},'./run_store':{},'./assistant_evidence':{},'./webhook_config':{webhookConfiguration:()=>null}};
function load(name){let file=path.resolve(name);if(file.endsWith('.js'))file=file.slice(0,-3)+'.ts';if(!path.extname(file))file+='.ts';if(cache.has(file))return cache.get(file).exports;const module={exports:{}};cache.set(file,module);const sandbox={module,exports:module.exports,URL,URLSearchParams,Buffer,console,setTimeout,clearTimeout,setInterval,clearInterval};sandbox.require=r=>{if(stubs[r])return stubs[r];if(r==='node:child_process')return {spawn:()=>{throw Error('Provider process forbidden');}};if(r==='node:http'||r==='node:https')throw Error('Network module forbidden');if(r.startsWith('node:'))return require(r);if(!r.startsWith('.'))throw Error('Unexpected package '+r);return load(path.resolve(path.dirname(file),r));};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,sandbox,{filename:file});return module.exports;}
const policy=load('apps/api/protocol_scope.ts').legacyRunSql('r');
function query(fn){client={query:async(sql,args=[])=>{queries.push({sql,args});return fn(sql,args)||{rows:[],rowCount:0};}};}
const fact=(kind='run',id='legacy-run')=>({id:kind+':'+id+(kind==='check'?':1':''),path:'runs/'+id+(kind==='check'?'#frame-1':''),text:'Owned historical fact',label:'Owned source'});
const created='2026-12-20T01:00:00.000Z',asOf='2026-12-20T01:00:01.000Z',finished='2026-12-20T01:00:02.000Z',now='2026-12-22T00:00:00.000Z';
(async()=>{
 if(mode.startsWith('webhook-')){
  const detail=mode!=='webhook-list',legacy=mode==='webhook-legacy',event={id:'owned-event',runId:'legacy-run',observation:{result:{state:'Passed'}}};
  query(sql=>{if(sql.includes('FROM evlab.webhook_subscriptions'))return {rows:[]};if(sql.includes('FROM evlab.webhook_events e')){assert.ok(sql.includes('JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(e.workspace_id,e.environment_id,e.run_id)'));assert.ok(sql.includes(policy));assert.ok(sql.includes('e.workspace_id=$1 AND e.environment_id=$2'));return {rows:legacy?[event]:[]};}if(sql.includes('FROM evlab.webhook_attempts a')){assert.ok(sql.includes(policy));assert.ok(sql.includes('JOIN evlab.runs r'));return {rows:[]};}return {rows:[]};});
  const mod=load('apps/api/webhook_admin.ts');if(!detail){const value=await mod.webhookList(client,scope);assert.equal(value.events.length,0);assert.equal(value.attempts.length,0);}else if(legacy){const value=await mod.webhookEvent(client,scope,'owned-event');assert.equal(value.event.id,'owned-event');assert.ok(queries.some(q=>q.sql.includes('FROM evlab.webhook_attempts a')&&q.args.join(',')==='owned,local,owned-event'));}else{await assert.rejects(()=>mod.webhookEvent(client,scope,'later-event'),e=>e.status===404);assert.ok(!queries.some(q=>q.sql.includes('FROM evlab.webhook_attempts a')));}
 }else{
  const row={id:'owned-job',intent:'run-explanation',runId:'legacy-run',state:'Succeeded',createdAt:created,startedAt:created,finishedAt:finished,observedAt:now,expiresAt:'2026-12-27T00:00:00.000Z',reason:null,evidence:[fact()],presentation:{tables:[['owned historical answer']]},answer:{answer:'Owned historical answer',citationIds:['run:legacy-run'],generated:true},fresh:true};
  let count=1,window=true,expected=true;
  if(['mixed','missing'].includes(mode)){count=0;expected=false;}
  if(mode==='check'){row.evidence=[fact('check')];row.answer.citationIds=['check:legacy-run:1'];}
  if(mode==='session'){row.intent='sessions';row.runId=null;row.evidence=[fact('session')];row.answer.citationIds=['session:legacy-run'];row.presentation.asOf=asOf;}
  if(mode==='unknown-fact'){row.evidence[0].id='unknown:legacy-run';expected=false;}
  if(mode==='mismatched-path'){row.evidence[0].path='runs/later-run';expected=false;}
  if(mode==='unknown-citation'){row.answer.citationIds=['run:later-run'];expected=false;}
  if(mode==='expired'){row.fresh=false;expected=false;}
  if(mode==='expiry-after-proof'){expected=false;}
  if(mode==='empty-pending'){row.state='Queued';row.runId=null;row.evidence=[];row.presentation={};row.answer=null;row.finishedAt=null;}
  if(mode==='empty-no-data'){row.intent='fleet-summary';row.runId=null;row.evidence=[];row.presentation={asOf};row.answer={answer:'No data: this evidence view has no authorized observations.',citationIds:[],generated:false};}
  if(mode.startsWith('aggregate')){row.intent='fleet-summary';row.runId=null;row.evidence=[fact(),{id:'summary:outcomes',path:'analytics',text:'Owned historical total',label:'Recorded outcomes'}];row.answer.citationIds=['summary:outcomes'];row.presentation.asOf=asOf;
   if(mode==='aggregate-mixed'){window=false;expected=false;}
   if(mode==='aggregate-missing-time'){delete row.presentation.asOf;expected=false;}
   if(mode==='aggregate-future'){row.presentation.asOf='2027-01-01T00:00:00.000Z';expected=false;}
   if(mode==='aggregate-reversed'){row.finishedAt=created;expected=false;}
  }
  query((sql,args)=>{if(sql.startsWith('SELECT evlab.assistant_evidence_live'))return {rows:[{fresh:mode!=='expiry-after-proof'&&row.fresh}]};if(sql.includes('FROM evlab.assistant_jobs'))return {rows:[row]};if(sql.startsWith('SELECT count(*)::integer')){assert.ok(sql.includes(policy));assert.equal(args[0],'owned');assert.equal(args[1],'local');assert.ok(args[2].includes('legacy-run'));return {rows:[{count}]};}if(sql.startsWith('SELECT NOT EXISTS')){assert.ok(sql.includes('AND NOT '+policy));assert.equal(args[2],asOf);assert.equal(args[3],finished);if(mode==='session')assert.ok(sql.includes('r.finished_at IS NULL'));else assert.ok(sql.includes("r.created_at>$3::timestamptz-INTERVAL '7 days'"));return {rows:[{legacy:window}]};}throw Error('Unexpected SQL '+sql);});
  const value=await load('apps/api/assistant.ts').getAssistantJob(client,scope,'owned-job');assert.equal(value.evidenceAvailable,expected);assert.ok(!Object.hasOwn(value,'observedAt'));assert.ok(!Object.hasOwn(value,'evidence'));
  if(expected){assert.equal(value.answer,row.answer);assert.equal(value.presentation,row.presentation);assert.equal(value.citations.length,row.answer?.citationIds.length||0);}else{assert.equal(value.answer,null);assert.equal(value.presentation,null);assert.equal(value.citations.length,0);assert.equal(value.reason,['expired','expiry-after-proof'].includes(mode)?'EVIDENCE_EXPIRED':'EVIDENCE_UNAVAILABLE');}
  if(mode==='aggregate-legacy')assert.ok(queries.some(q=>q.sql.startsWith('SELECT NOT EXISTS')));
 }
 console.log(JSON.stringify({passed:true,mode,actualDatabaseCalls:0,networkCalls:0}));
})().catch(error=>{console.error(error);process.exitCode=1});
'''
class StoredLegacyNamespace(unittest.TestCase):
    def mode(self,name):
        result=subprocess.run(['node','-e',DRIVER,name],cwd=ROOT,capture_output=True,text=True,timeout=15)
        self.assertEqual(result.returncode,0,result.stderr);value=json.loads(result.stdout);self.assertTrue(value['passed']);self.assertEqual(value['actualDatabaseCalls'],0);self.assertEqual(value['networkCalls'],0)
    def test_legacy_run_answer_preserved(self):self.mode('legacy')
    def test_legacy_check_path_preserved(self):self.mode('check')
    def test_legacy_session_preserved_with_window_proof(self):self.mode('session')
    def test_mixed_sources_withhold_entire_copy(self):self.mode('mixed')
    def test_missing_source_withholds_entire_copy(self):self.mode('missing')
    def test_unknown_fact_withholds_entire_copy(self):self.mode('unknown-fact')
    def test_path_identity_mismatch_withholds_entire_copy(self):self.mode('mismatched-path')
    def test_unknown_citation_withholds_entire_copy(self):self.mode('unknown-citation')
    def test_retention_gate_preserved(self):self.mode('expired')
    def test_retention_expiry_after_namespace_wait_withholds(self):self.mode('expiry-after-proof')
    def test_empty_pending_metadata_preserved(self):self.mode('empty-pending')
    def test_original_no_data_answer_preserved(self):self.mode('empty-no-data')
    def test_legacy_aggregate_uses_frozen_historical_upper_bound(self):self.mode('aggregate-legacy')
    def test_mixed_aggregate_window_withholds_without_recount(self):self.mode('aggregate-mixed')
    def test_missing_aggregate_timeline_withholds(self):self.mode('aggregate-missing-time')
    def test_future_aggregate_timeline_withholds(self):self.mode('aggregate-future')
    def test_reversed_aggregate_timeline_withholds(self):self.mode('aggregate-reversed')
    def test_webhook_list_and_attempts_filter_before_projection(self):self.mode('webhook-list')
    def test_wrong_version_webhook_detail_denied_before_attempts(self):self.mode('webhook-denied')
    def test_legacy_webhook_detail_and_scoped_attempts_preserved(self):self.mode('webhook-legacy')
if __name__=='__main__':unittest.main(verbosity=2)
