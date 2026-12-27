"""Controlled retained-journal UI tests. Not browser/native/API qualification."""
from pathlib import Path
import json, subprocess, tempfile, unittest
ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'apps/console/ocpp201_journal.ts'
DRIVER=r'''
const assert=require('node:assert/strict'),api=require(process.argv[1]),mode=process.argv[2];
const triple={protocol:'OCPP 2.0.1',baselineId:'ocpp201-ed4-errata-2026-11-app15',profile:'local-ocpp201-internal@1'},stamp='2026-12-26T00:00:00.000Z',fp='a'.repeat(64),tp='b'.repeat(64),cp='c'.repeat(64),ap='d'.repeat(64);
const cap=()=>({format:'local-ocpp201-capability@2',...triple,workspaceId:'owned',environmentId:'local',evaluatedAt:new Date().toISOString(),validForMs:30000,source:{state:'Available',reasonCode:null},qualification:'InternalFiveActionSubset',actions:['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent'],formats:{model:'local-ocpp201-model@1',suite:'local-ocpp201-suite@1'},runnerEnabled:false,allowedOperations:['runs201.journal'],canExport:false});
const context=()=>({apiBase:'/v1/workspaces/owned/environments/local',runId:'owned-run',namespace:'ownedJournal',principal:'owned-actor',capability:cap()});
function fixture(){
 const core={format:'local-ocpp201-event-core@1',id:'event-1',transactionAlias:'tx-1',eventType:'Started',seqNo:0,timestamp:stamp,triggerReason:'Authorized',chargingState:'EVConnected',identityAlias:'LAB_DRIVER',stoppedReason:null,samples:[{timestamp:stamp,energyWh:0,context:'Transaction.Begin'}]};
 const intent={coreId:'event-1',attemptAlias:'attempt-1',ordinal:1,epoch:2,offline:true,wallTimestamp:stamp,logicalTimestamp:stamp,outcome:'Prepared',responsePermission:'Unknown',sourceFrameSequence:null};
 const result={format:'local-ocpp201-run-result@1',...triple,recorded:{state:'Failed',gate:'Blocked',cleanup:'Complete'},current:{evaluatedAt:stamp,gate:'Blocked',reasons:['REQUIRED_CHECK_FAILED']},source:{state:'Available',integrity:'Verified'},capture:{state:'Complete',matchedRequests:3,recoveredTimeouts:0,unclassified:0},delivery:{totalCores:1,acknowledged:1,queued:0,disposed:0,unconfirmed:0,activeTransactions:0},comparisonCoverage:{planned:1,recorded:1,missing:0,unexpected:0,failed:1,inconclusive:0,unproven:0},checks:[{checkId:'active',recordedStatus:'Failed',currentStatus:'Failed',currentReason:'COMPARISON_FAILED'}],provenance:{policy:'local-ocpp201-result-gate@1',sourceFingerprint:fp,terminalFingerprint:tp,wholeInventoryVerified:true},protocolActionsEnabled:false};
 return {format:'local-ocpp201-journal-document@1',...triple,scope:{workspaceId:'owned',environmentId:'local',runId:'owned-run'},evaluatedAt:stamp,proof:{mode:'TerminalWholeInventory',policy:'local-ocpp201-result-gate@1',sourceIntegrity:'Verified',wholeInventoryVerified:true,sourceFingerprint:fp,terminalFingerprint:tp,inventoryFingerprint:'e'.repeat(64)},result,cores:[{coreId:'event-1',fingerprint:cp,core}],attempts:[{recordId:'event-1:1:Prepared',fingerprint:ap,attempt:intent},{recordId:'event-1:1:Written',fingerprint:ap,attempt:{...intent,outcome:'Written',sourceFrameSequence:'9223372036854775807'}},{recordId:'event-1:1:Acknowledged',fingerprint:ap,attempt:{...intent,outcome:'Acknowledged',responsePermission:'Rejected',sourceFrameSequence:'2'}}],comparisons:[{checkId:'active',title:'<script>original title</script>',description:'An original comparison, never executable markup.',afterStep:2,stepId:'authorize',subject:'transaction-active',required:true,expected:true,fingerprint:fp,recorded:{status:'Failed',reason:'COMPARISON_FAILED',actual:false},current:{status:'Failed',reason:'COMPARISON_FAILED',actual:false},refs:[{kind:'EventCore',id:'event-1',fingerprint:cp},{kind:'EventAttempt',id:'event-1:1:Acknowledged',fingerprint:ap},{kind:'Frame',id:'9223372036854775807',fingerprint:fp},{kind:'Fixture',id:'admitted-suite',fingerprint:fp},{kind:'Checkpoint',id:'step-2',fingerprint:fp}],diagnostics:{queuedCount:0,disposedCount:null}}],protocolQualification:'InternalFiveActionSubset'};
}
const clone=v=>JSON.parse(JSON.stringify(v)),wait=()=>new Promise(r=>setTimeout(r,5));
(async()=>{
 const c=context();
 if(mode==='no-io'){
  let touched=0;global.document=new Proxy({},{get(){touched++;throw Error('DOM IO');}});global.fetch=()=>{touched++;throw Error('fetch IO');};global.sessionStorage=new Proxy({},{get(){touched++;throw Error('storage IO');}});
  const out=api.ocpp201JournalScreen(c);assert.match(out,/Load original journal/);assert.equal(touched,0);const old=api.ocpp201JournalScreen({...c,capability:{...cap(),format:'local-ocpp201-capability@1',allowedOperations:[]}});assert.match(old,/data-journal-load disabled/);assert.match(old,/older v1 access is unchanged/);
 }else if(mode==='capability'){
  assert.equal(api.journalCapability201(c),true);for(const patch of [{format:'local-ocpp201-capability@1'},{allowedOperations:['runs201.frames']},{environmentId:'foreign'},{source:{state:'Unavailable',reasonCode:'SOURCE_UNAVAILABLE'}},{evaluatedAt:new Date(Date.now()-30001).toISOString()},{evaluatedAt:new Date(Date.now()+1000).toISOString()},{allowedOperations:['runs201.journal','runs201.journal']},{unknown:true}])assert.equal(api.journalCapability201(c,{...cap(),...patch}),false);
 }else if(mode==='render'){
  const doc=api.parseJournal201(fixture(),c),out=api.journalMarkup201(doc);assert.match(out,/Current evidence gate<\/span>: Blocked/);assert.match(out,/Recorded Failed \/ Blocked/);assert.match(out,/&lt;script&gt;/);assert.ok(!out.includes('<script>'));assert.match(out,/false · Failed/);assert.match(out,/Unknown \(null\)/);assert.match(out,/Prepared · permission Unknown/);assert.match(out,/Acknowledged · permission Rejected/);assert.match(out,/9223372036854775807/);assert.match(out,/Logical:/);assert.match(out,/Wall:/);assert.match(out,/not latency/);assert.match(out,/No extra endpoint is called/);assert.ok(!out.includes('data-report'));
 }else if(mode==='incomplete-capture'){const raw=fixture();raw.result.capture.state='Incomplete';raw.result.capture.unclassified=1;raw.result.current.reasons=['UNCLASSIFIED_UNMATCHED_REQUEST'];const out=api.journalMarkup201(api.parseJournal201(raw,c));assert.match(out,/Source Available \/ Verified<\/span> · <span data-journal-capture-label>Capture Incomplete/);assert.match(out,/Current evidence gate<\/span>: Blocked/);assert.ok(!out.includes('Capture Complete'));
 }else if(mode==='zero'){
  const raw=fixture();raw.cores=[];raw.attempts=[];raw.result.delivery={totalCores:0,acknowledged:0,queued:0,disposed:0,unconfirmed:0,activeTransactions:0};raw.comparisons[0].refs=raw.comparisons[0].refs.filter(r=>r.kind!=='EventCore'&&r.kind!=='EventAttempt');const out=api.journalMarkup201(api.parseJournal201(raw,c));assert.match(out,/verified terminal document contains zero logical events/);assert.match(out,/not an unavailable-source placeholder/);assert.match(out,/original title/);
 }else if(mode==='null'){
  const raw=fixture();raw.comparisons[0].recorded.actual=null;raw.comparisons[0].current.actual=null;raw.comparisons[0].recorded.status='Inconclusive';raw.comparisons[0].current.status='Inconclusive';raw.result.checks[0].recordedStatus='Inconclusive';raw.result.checks[0].currentStatus='Inconclusive';const out=api.journalMarkup201(api.parseJournal201(raw,c));assert.match(out,/Unknown \(null\) · Inconclusive/);assert.ok(!out.includes('false · Inconclusive'));
 }else if(mode==='bad-docs'){
  const edits=[v=>v.privateSeed=7,v=>v.scope.workspaceId='foreign',v=>v.proof.wholeInventoryVerified=false,v=>v.result.current.evaluatedAt='invalid',v=>v.cores[0].core.rawTransactionId='secret',v=>v.attempts[0].attempt.sourceFrameSequence='2',v=>v.attempts[1].attempt.sourceFrameSequence='9223372036854775808',v=>v.comparisons[0].refs[0].fingerprint='f'.repeat(64),v=>v.comparisons[0].expected=1,v=>v.comparisons[0].recorded.actual='false',v=>v.comparisons[0].refs.push(v.comparisons[0].refs[0]),v=>v.cores.push(v.cores[0]),v=>v.attempts[0].attempt.epoch=null,v=>v.comparisons[0].unknown=true];
  for(const edit of edits){const v=fixture();edit(v);assert.throws(()=>api.parseJournal201(v,c));}
 }else if(mode==='large-valid'){
  const raw=fixture(),comparison=raw.comparisons[0],refs=Array.from({length:3000},(_,n)=>({kind:'Frame',id:String(n+1),fingerprint:fp}));raw.comparisons=Array.from({length:32},(_,n)=>({...clone(comparison),checkId:'check-'+n,title:'Original large comparison '+n,refs:clone(refs)}));raw.result.checks=raw.comparisons.map(v=>({checkId:v.checkId,recordedStatus:'Failed',currentStatus:'Failed',currentReason:'COMPARISON_FAILED'}));raw.result.comparisonCoverage={planned:32,recorded:32,missing:0,unexpected:0,failed:32,inconclusive:0,unproven:0};const encoded=new TextEncoder().encode(JSON.stringify(raw)).byteLength;assert.ok(encoded>8000000&&encoded<16777216);const parsed=api.parseJournal201(raw,c),out=api.journalMarkup201(parsed);assert.equal(parsed.comparisons.length,32);assert.match(out,/Showing 1–64 of 3000 already loaded records/);assert.ok(out.length<1000000,'Local display windows bound DOM despite complete source');
 }else if(mode==='pages'){
  const raw=fixture();raw.comparisons[0].refs=Array.from({length:70},(_,n)=>({kind:'Frame',id:String(n+1),fingerprint:fp}));const v=api.parseJournal201(raw,c),first=api.journalMarkup201(v),second=api.journalMarkup201(v,{refs:new Map([['active',1]])});assert.match(first,/Showing 1–64 of 70 already loaded records/);assert.ok(!first.includes('Frame · 70'));assert.match(second,/Frame · 70/);assert.match(second,/<details open><summary>Original source references/);assert.match(second,/Showing 65–70 of 70/);
 }else if(mode.startsWith('mount-')){
  class Element{
   constructor(name,host){this.name=name;this.host=host||this;this.listeners={};this.hidden=false;this.disabled=false;this.isConnected=true;this.html='';this.text='';this.descendants=new Map();this.htmlWrites=0;}
   set innerHTML(v){this.html=v;this.text='';this.htmlWrites++;this.descendants=new Map();for(const match of v.matchAll(/<(?:p|span|th)\b[^>]*(data-journal-[\w-]+)[^>]*>([^<]*)</g)){const el=new Element(match[1],this.host);el.textContent=match[2];this.descendants.set('['+match[1]+']',el);}if(v.includes('<summary>Original scope and proof anchors</summary>'))this.descendants.set('details',new Element('proof-details',this.host));if(v.includes('aria-label="Original logical event cores"'))this.descendants.set('[aria-label="Original logical event cores"]',new Element('core-table',this.host));}
   get innerHTML(){return this.html;}set textContent(v){this.text=v;this.html='';this.descendants.clear();}get textContent(){return this.text;}
   matches(){return this===this.host;}querySelector(s){return this.descendants.get(s)||this.host.nodes.get(s)||null;}querySelectorAll(s){return this.descendants.has(s)?[this.descendants.get(s)]:[];}focus(){this.host.focused=this;}
   addEventListener(name,fn,opt){(this.listeners[name]??=[]).push(fn);opt?.signal?.addEventListener('abort',()=>this.listeners[name]=this.listeners[name].filter(x=>x!==fn),{once:true});}emit(name){for(const fn of this.listeners[name]||[])fn({currentTarget:this});}
  }
  const host=new Element('host');host.nodes=new Map(['access','load','status','content'].map(n=>['[data-journal-'+n+']',new Element(n,host)]));const node=n=>host.nodes.get('[data-journal-'+n+']');let interval;global.setInterval=fn=>{interval=fn;return 1;};global.clearInterval=()=>{};
  const calls=[];let response=fixture(),failure=null,capFailure=false,hold=null,release=null,holdPath=null;
  const request=async(path,options)=>{calls.push({path,options});if(hold&&(!holdPath||path===holdPath))await hold;if(path===c.apiBase)return {ocpp201:capFailure?{...cap(),allowedOperations:[]}:cap()};if(failure)throw failure;return response;};
  const binding=api.bindOcpp201Journal(host,c,request);assert.equal(calls.length,0);assert.equal(node('load').disabled,false);
  if(mode==='mount-dispose'){hold=new Promise(r=>release=r);node('load').emit('click');await wait();binding.dispose();release();await wait();assert.equal(calls.length,1);assert.equal(node('content').innerHTML,'');}
  else if(mode==='mount-negotiation'){node('load').emit('click');await wait();assert.equal(calls.length,2);assert.equal(calls[0].path,c.apiBase);assert.equal(calls[1].path,c.apiBase+'/ocpp201/runs/owned-run/journal');for(const call of calls)assert.deepEqual(Object.keys(call.options.headers),['X-EVLab-API-Revision']);assert.equal(calls[0].options.headers['X-EVLab-API-Revision'],'local-v1.28');assert.match(node('content').innerHTML,/Current evidence gate<\/span>: Blocked/);capFailure=true;node('load').emit('click');await wait();assert.equal(calls.length,3);assert.equal(node('content').innerHTML,'');assert.match(node('status').textContent,/denied/);}
  else if(mode==='mount-payload-expiry'||mode==='mount-scope-race'||mode==='mount-run-race'||mode==='mount-payload-dispose'){
   node('load').emit('click');await wait();assert.match(node('content').innerHTML,/Complete terminal/);holdPath=c.apiBase+'/ocpp201/runs/owned-run/journal';hold=new Promise(r=>release=r);node('load').emit('click');await wait();
   if(mode==='mount-payload-expiry'){c.capability.evaluatedAt=new Date(Date.now()-31000).toISOString();interval();}else if(mode==='mount-scope-race'){c.principal='replacement-actor';interval();}else if(mode==='mount-run-race'){c.runId='replacement-run';interval();}else binding.dispose();
   release();await wait();assert.equal(node('content').innerHTML,'');if(mode==='mount-scope-race'||mode==='mount-run-race')assert.match(node('status').textContent,/context changed/);if(mode==='mount-payload-expiry')assert.match(node('status').textContent,/access is unavailable or denied/);
  }else if(mode==='mount-errors'){
   for(const [status,code,match] of [[409,'OCPP201_JOURNAL_NOT_TERMINAL',/not terminal/],[410,'EVIDENCE_EXPIRED',/expired/],[503,'OCPP201_JOURNAL_LIMIT',/No truncated/],[503,'OCPP201_JOURNAL_SOURCE_UNAVAILABLE',/unavailable or unproven/],[403,'ACCESS_DENIED',/Protected journal observations were removed/],[404,'NOT_FOUND',/exact scope or version/],[0,'NETWORK',/not confirmed/]]){failure=null;node('load').emit('click');await wait();assert.match(node('content').innerHTML,/Complete terminal/);failure={status,code};node('load').emit('click');await wait();assert.equal(node('content').innerHTML,'');assert.match(node('status').textContent,match);assert.ok(!node('status').textContent.includes('zero logical events'));}
  }else if(mode==='mount-stale'||mode==='mount-stale-preserves-dom'){
   node('load').emit('click');await wait();const panel=node('content'),gate=()=>panel.querySelector('[data-journal-gate-label]'),proof=panel.querySelector('details'),table=panel.querySelector('[aria-label="Original logical event cores"]');proof.open=true;table.scrollLeft=48;table.focus();const writes=panel.htmlWrites;
   c.capability.evaluatedAt=new Date(Date.now()-31000).toISOString();interval();assert.match(gate().textContent,/Previously observed.*stale/);assert.equal(node('load').disabled,true);assert.match(panel.querySelector('[data-journal-source-label]').textContent,/current availability unverified/);assert.match(panel.querySelector('[data-journal-comparison-label]').textContent,/Previously evaluated.*stale/);
   assert.equal(panel.htmlWrites,writes,'Background expiry must not replace journal DOM');assert.equal(panel.querySelector('details'),proof);assert.equal(proof.open,true);assert.equal(panel.querySelector('[aria-label="Original logical event cores"]'),table);assert.equal(table.scrollLeft,48);assert.equal(host.focused,table,'Background expiry must not steal keyboard focus');
   node('access').emit('click');await wait();assert.match(gate().textContent,/Previously observed/);assert.equal(node('load').disabled,false);assert.equal(panel.htmlWrites,writes,'Capability refresh alone must preserve the same stale disclosure and JSON/table DOM');assert.equal(proof.open,true);assert.equal(host.focused,table);
   node('load').emit('click');await wait();assert.equal(gate().textContent,'Current evidence gate');assert.ok(panel.htmlWrites>writes,'An explicit successful payload read may replace the view');
  }
  else if(mode==='mount-mismatch'){response=fixture();response.scope.runId='foreign';node('load').emit('click');await wait();assert.equal(node('content').innerHTML,'');assert.match(node('status').textContent,/unrecognized/);}
  else throw Error('Unknown mount case');binding.dispose();assert.ok(calls.every(call=>call.path===c.apiBase||call.path===c.apiBase+'/ocpp201/runs/owned-run/journal'));assert.ok(!JSON.stringify(calls).includes('/frames'));
 }else throw Error('Unknown test '+mode);
 console.log(JSON.stringify({ok:true,mode}));
})().catch(error=>{console.error(error);process.exitCode=1});
'''

class JournalDraft(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory(prefix='evlab-journal-ui-pure-');cls.addClassCleanup(cls.temp.cleanup);cls.module=Path(cls.temp.name)/'ui.cjs'
        subprocess.run(['node','-e','require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:"node",format:"cjs"})',str(SOURCE),str(cls.module)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
    def mode(self,name):
        r=subprocess.run(['node','-e',DRIVER,str(self.module),name],cwd=ROOT,capture_output=True,text=True,timeout=15)
        self.assertEqual(r.returncode,0,r.stderr);self.assertTrue(json.loads(r.stdout)['ok'])
    def test_render_and_bind_have_no_automatic_io(self):self.mode('no-io')
    def test_exact_v2_journal_grant_is_independent_of_other_reads(self):self.mode('capability')
    def test_original_clocks_permission_status_and_scalars_render_safely(self):self.mode('render')
    def test_verified_zero_event_negative_is_distinct_from_unavailable(self):self.mode('zero')
    def test_verified_whole_source_does_not_relabel_incomplete_capture(self):self.mode('incomplete-capture')
    def test_unknown_actual_is_not_false_or_zero(self):self.mode('null')
    def test_closed_shape_scope_and_pointer_bounds_reject_partial_documents(self):self.mode('bad-docs')
    def test_local_reference_pages_preserve_complete_loaded_count(self):self.mode('pages')
    def test_valid_large_document_above_old_node_budget_remains_displayable(self):self.mode('large-valid')
    def test_revision_negotiation_and_exact_grant_loss_precede_journal_read(self):self.mode('mount-negotiation')
    def test_nonterminal_expired_limit_denied_and_network_failures_clear_payload(self):self.mode('mount-errors')
    def test_dispose_during_access_wait_prevents_late_payload_read(self):self.mode('mount-dispose')
    def test_access_refresh_does_not_freshen_old_journal(self):self.mode('mount-stale')
    def test_background_expiry_preserves_focus_disclosure_and_table_dom_in_place(self):self.mode('mount-stale-preserves-dom')
    def test_foreign_response_never_becomes_displayed_evidence(self):self.mode('mount-mismatch')
    def test_capability_expiry_during_payload_wait_discards_late_arrays(self):self.mode('mount-payload-expiry')
    def test_actor_scope_change_during_payload_wait_clears_prior_payload(self):self.mode('mount-scope-race')
    def test_dispose_during_payload_wait_clears_prior_payload(self):self.mode('mount-payload-dispose')
    def test_selected_run_change_during_payload_wait_rejects_late_original_response(self):self.mode('mount-run-race')

if __name__=='__main__':unittest.main(verbosity=2)
