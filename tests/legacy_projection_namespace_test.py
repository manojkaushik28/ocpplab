"""Controlled legacy selector/continuation/delivery checks; no DB or network access."""
from pathlib import Path
import json,subprocess,unittest
ROOT=Path(__file__).resolve().parents[1]
DRIVER=r'''
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const mode=process.argv[1],queries=[],cache=new Map();let httpCalls=0,projections=0;
const token='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',scope={workspaceId:'owned',environmentId:'local',principal:'owned-user',authority:'credential:owned:1',membershipRevision:1,role:'Administrator',acr:'machine'};
const event={id:'owned-event',workspace_id:'owned',environment_id:'local',subscription_id:'owned-sub',subscription_revision:1,run_id:'later-run',state:'Pending',next_at:new Date(),attempts:0,destination_revision:1,fence:'owned-fence',lease_until:new Date(Date.now()+10000),live:true,body:'{}',created_at:new Date()};
const subscription={...event,id:'owned-sub',enabled:true,revision:1,owner_id:'owned-user',credential_id:'owned',credential_generation:1,destination_alias:'owned-target'};
let client;
const stubs={
 './store':{verifyScope:async()=>scope,withDatabase:async fn=>fn(client),STATION_FIELDS:'id,identity,created_at'},
 './run_store':{getRun:async(_c,_s,id)=>{if(id==='later-run')throw {status:404,code:'NOT_FOUND'};return {id};},RUN_FIELDS:'id,created_at AS "createdAt"'},
 './evidence_read':{displayCapture:row=>{projections++;return row;}},
 './model_policy':{modelResource:()=>{throw Error('Wrong-version model must not be projected');}},
 './webhook_config':{webhookConfiguration:()=>({destinations:[{workspaceId:'owned',environmentId:'local',alias:'owned-target',revision:1,url:'http://127.0.0.1:1/owned-never-sent',secret:'owned-test-only'}]})},
 './auth':{assertServiceOwner:async()=>{}},'./operation_authority':{assertCurrentOperation:async()=>{}},
 './capacity':{capacitySnapshot:async()=>({meaning:'All protocol versions'})}
};
function load(name){let file=path.resolve(name);if(file.endsWith('.js'))file=file.slice(0,-3)+'.ts';if(!path.extname(file))file+='.ts';if(cache.has(file))return cache.get(file).exports;
 const module={exports:{}};cache.set(file,module);const sandbox={module,exports:module.exports,URL,URLSearchParams,Buffer,console,setTimeout,clearTimeout,setInterval,clearInterval};
 sandbox.require=r=>{if(r==='node:http')return {request:()=>{httpCalls++;throw Error('Network forbidden by controlled test');}};if(stubs[r])return stubs[r];if(r.startsWith('node:'))return require(r);if(!r.startsWith('.'))throw Error('Unexpected package access '+r);return load(path.resolve(path.dirname(file),r));};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,sandbox,{filename:file});return module.exports;}
const policy=load('apps/api/protocol_scope.ts'),runPolicy=policy.legacyRunSql('r');
function query(fn){client={query:async(sql,args=[])=>{queries.push({sql,args});return fn(sql,args)||{rows:[],rowCount:0};}};}
(async()=>{
 if(mode==='webhook-claim'){
  query(sql=>{if(sql.startsWith('SELECT * FROM evlab.webhook_events'))return {rows:[event]};if(sql.startsWith('SELECT 1 FROM evlab.runs r')){assert.ok(sql.includes(runPolicy));return {rows:[]};}return {rows:[],rowCount:1};});
  const result=await load('apps/api/webhook_worker.ts').claimWebhookEvent();assert.equal(result,null);assert.ok(queries.some(q=>q.sql.includes("last_code='WEBHOOK_PROTOCOL_UNAVAILABLE'")));assert.ok(!queries.some(q=>q.sql.startsWith('INSERT INTO evlab.webhook_attempts')));assert.equal(httpCalls,0);
 }else if(mode==='webhook-dispatch'){
  event.state='Sending';event.attempts=1;
  query(sql=>{if(sql.includes('FROM evlab.webhook_subscriptions'))return {rows:[subscription]};if(sql.includes('FROM evlab.developer_credentials'))return {rows:[{role:'Administrator',scopes:['read'],allowed_operations:['runs.get']}]};if(sql.startsWith('SELECT *,lease_until'))return {rows:[event]};if(sql.startsWith('SELECT 1 FROM evlab.runs r')){assert.ok(sql.includes(runPolicy)&&sql.includes('FOR SHARE'));return {rows:[]};}if(sql.startsWith('SELECT lease_until'))return {rows:[{live:true}]};return {rows:[],rowCount:1};});
  await load('apps/api/webhook_worker.ts').dispatchWebhookEvent(event);assert.equal(httpCalls,0);const saved=queries.find(q=>q.sql.startsWith('UPDATE evlab.webhook_events SET state=$3'));assert.equal(saved.args[2],'Blocked');assert.equal(saved.args[3],'WEBHOOK_PROTOCOL_UNAVAILABLE');
 }else if(mode.startsWith('trace-')){
  const ids=['11','22'],bound=mode.startsWith('trace-bound-');
  const missing=mode.endsWith('-gap'),mixed=mode.endsWith('-mixed');
  const allowed=!mixed && (!missing || bound);
  query((sql,args)=>{
   if(sql.includes('FROM evlab.trace_cursors c')){
    assert.ok(sql.includes('q.query_fingerprint IN ($7,$10)'));
    assert.notEqual(args[6],args[9]);
    return {rows:[{id:'owned-query',page_offset:0,sequence_ids:ids,query_fingerprint:bound?args[6]:args[9],
     truncated:false,created_at:new Date(),expires_at:new Date(Date.now()+10000)}]};
   }
   if(sql.includes('SELECT count(*)::integer AS count,')){
    assert.ok(sql.includes(runPolicy));
    assert.ok(sql.includes('LEFT JOIN evlab.runs'));
    return {rows:[{count:missing?1:2,compatible:mixed||missing?1:2}]};
   }
   if(sql.startsWith('SELECT f.sequence::text AS sequence,f.run_id')){
    assert.ok(sql.includes(runPolicy));
    return {rows:(missing?['11']:['22','11']).map(sequence=>({runId:'legacy-run',sequence}))};
   }
   if(sql.startsWith('INSERT INTO evlab.trace_cursors'))return {rows:[{id:token}]};
   if(sql.startsWith('SELECT expires_at'))return {rows:[{valid:true}]};
   return {rows:[],rowCount:1};
  });
  try{
   const page=await load('apps/api/traces.ts').searchTraces(client,scope,new URL('http://owned/traces?cursor='+token));
   assert.ok(allowed);
   assert.equal(page.querySnapshot.selectedCount,2);
   assert.equal(page.querySnapshot.missingOnPage,missing?1:0);
   assert.equal(page.querySnapshot.gap,missing);
   assert.equal(projections,missing?1:2);
  }catch(error){
   if(allowed)throw error;
   assert.equal(error.code,'TRACE_CURSOR_UNAVAILABLE');
   assert.equal(projections,0);
  }
 }else if(mode==='events-resume'||mode==='events-bootstrap'){
  const resume=mode==='events-resume';query(sql=>{if(sql.startsWith('SELECT positions'))return {rows:[{positions:{'legacy-run':'1','later-run':'2'}}]};if(sql.startsWith('SELECT r.id FROM evlab.runs r')){assert.ok(sql.includes(runPolicy));return {rows:[{id:'legacy-run'}]};}if(sql.includes('FROM evlab.event_heads')){assert.ok(sql.includes(runPolicy));return {rows:[]};}if(sql.startsWith('SELECT id::text')){assert.ok(sql.includes(runPolicy));return {rows:[]};}if(sql.startsWith('SELECT EXISTS(SELECT 1 FROM evlab.events')){assert.ok(sql.includes(runPolicy));return {rows:[{gap:false}]};}return {rows:[],rowCount:1};});
  const page=await load('apps/api/events.ts').eventPage(client,scope,new URL('http://owned/events?'+(resume?'cursor='+token:'after=now')));assert.equal(page.gap,false);const saved=queries.find(q=>q.sql.startsWith('INSERT INTO evlab.event_cursors'));const positions=JSON.parse(saved.args[6]);assert.ok(!Object.hasOwn(positions,'later-run'));if(resume)assert.equal(positions['legacy-run'],'1');
 }else if(mode==='assistant'){
  query(sql=>{if(sql.includes('SELECT r.id,r.state')){assert.ok(sql.includes(runPolicy));return {rows:[{id:'legacy-run',state:'Passed',cleanup:'Complete'}]};}if(sql.startsWith('SELECT state,count')){assert.ok(sql.includes(runPolicy));return {rows:[{state:'Passed',count:1}]};}return {rows:[]};});
  const value=await load('apps/api/assistant_evidence.ts').selectAssistantEvidence(client,scope,'fleet-summary');assert.match(value.presentation.denominator.meaning,/OCPP 1.6J/);assert.equal(value.presentation.denominator.available,1);
 }else if(mode==='analytics'){
  query(sql=>{if(sql.startsWith('SELECT count(*)::int AS total')){assert.ok(sql.includes(policy.legacyRunSql('runs')));const activity=sql.slice(sql.indexOf('(SELECT count(*)::int FROM evlab.runs all_runs'),sql.indexOf(' AS active'));assert.ok(!activity.includes('snapshot'));return {rows:[{total:1,active:2}]};}if(sql.startsWith('SELECT to_char(day')){assert.equal(sql.split(runPolicy).length-1,2);return {rows:[]};}if(sql.includes('AS "observedConnected"')){assert.ok(sql.includes(policy.legacyStationSql('stations')));return {rows:[{stations:2,archived:0,observedConnected:1}]};}return {rows:[]};});
  const value=await load('apps/api/insights.ts').analytics(client,scope);assert.equal(value.summary.active,2);assert.match(value.period,/all versions/);
 }else if(mode==='investigation'){
  query(sql=>{if(sql.startsWith('WITH investigation')){assert.ok(sql.includes(policy.legacyStationSql('stations')));assert.ok(sql.includes(policy.legacyModelSql('m')));assert.equal(sql.split(policy.legacyRunSql('runs')).length-1,2);return {rows:[{station:null,total:0,runs:[]}]};}return {rows:[]};});
  await assert.rejects(()=>load('apps/api/station_investigation.ts').stationInvestigation(client,scope,'later-station'),error=>error.status===404&&error.code==='NOT_FOUND');assert.ok(queries.some(q=>q.sql==='ROLLBACK'));
 }else if(mode==='sessions'){
  query(sql=>{if(sql.startsWith('SELECT r.id AS')){assert.ok(sql.includes(runPolicy));return {rows:[]};}return {rows:[]};});
  const value=await load('apps/api/insights.ts').sessions(client,scope);assert.equal(value.items.length,0);assert.match(value.scope,/OCPP 1.6J/);
 }else if(mode==='health'){
  query(sql=>{if(sql==='SELECT clock_timestamp() AS now')return {rows:[{now:new Date()}]};if(sql.includes('AS queued')){assert.ok(!sql.includes('snapshot'));return {rows:[{queued:1,running:2,recovering:0}]};}if(sql.includes('FROM evlab.protocol_observations')){assert.ok(sql.includes(runPolicy));return {rows:[]};}if(sql.includes('AS "recordedConnectionState"')){assert.ok(sql.includes(policy.legacyStationSql('s')));return {rows:[]};}if(sql.includes('AS "terminationReason"')){assert.ok(sql.includes(policy.legacyRunSql('runs')));return {rows:[]};}return {rows:[]};});
  const value=await load('apps/api/health_observations.ts').observedHealth(client,scope,'owned-worker',true);assert.equal(value.workloads.running,2);assert.match(value.workloads.meaning,/every protocol version/);assert.equal(value.protocol.status,'Unknown');
 }else if(mode==='fleet'||mode==='sites'){
  query(sql=>{if(sql.startsWith('WITH ')){assert.ok(sql.includes(policy.legacyStationSql(mode==='fleet'?'stations':'st')));return {rows:[{rows:[],total:0,evaluatedAt:new Date().toISOString()}]};}return {rows:[]};});
  const value=mode==='fleet'?await load('apps/api/fleet_inventory.ts').fleetInventory(client,scope,new URL('http://owned/fleet')):await load('apps/api/site_query.ts').sitePage(client,scope,new URL('http://owned/sites'));assert.equal(value.items.length,0);assert.match(value.pagingMeaning,/OCPP 1.6J/);
 }else throw Error('Unknown fixture');
 assert.equal(httpCalls,0);console.log(JSON.stringify({mode,passed:true,queries:queries.length,actualDatabaseCalls:0,networkCalls:0}));
})().catch(error=>{console.error(error);process.exitCode=1});
'''
class ControlledLegacyProjections(unittest.TestCase):
    def run_mode(self,mode):
        result=subprocess.run(['node','-e',DRIVER,mode],cwd=ROOT,capture_output=True,text=True,timeout=15)
        self.assertEqual(result.returncode,0,result.stderr);value=json.loads(result.stdout);self.assertTrue(value['passed']);self.assertEqual(value['actualDatabaseCalls'],0);self.assertEqual(value['networkCalls'],0)
    def test_wrong_version_pending_webhook_is_blocked_before_claim(self):self.run_mode('webhook-claim')
    def test_wrong_version_owned_webhook_is_blocked_before_dispatch(self):self.run_mode('webhook-dispatch')
    def test_mixed_trace_cursor_never_projects_or_shrinks_inventory(self):self.run_mode('trace-mixed')
    def test_compatible_legacy_trace_cursor_keeps_its_inventory(self):self.run_mode('trace-legacy')
    def test_missing_member_of_old_trace_cursor_is_unverifiable(self):self.run_mode('trace-legacy-gap')
    def test_bound_trace_cursor_preserves_removed_member_as_gap(self):self.run_mode('trace-bound-gap')
    def test_bound_trace_cursor_still_rejects_mixed_protocols(self):self.run_mode('trace-bound-mixed')
    def test_event_resume_scrubs_other_version_positions(self):self.run_mode('events-resume')
    def test_event_bootstrap_and_gap_selectors_are_legacy(self):self.run_mode('events-bootstrap')
    def test_assistant_fresh_rows_and_totals_are_legacy(self):self.run_mode('assistant')
    def test_analytics_legacy_outcomes_and_shared_activity_are_distinct(self):self.run_mode('analytics')
    def test_station_investigation_denies_before_old_projection(self):self.run_mode('investigation')
    def test_sessions_filter_before_legacy_energy_projection(self):self.run_mode('sessions')
    def test_health_shared_workloads_and_legacy_readiness_are_distinct(self):self.run_mode('health')
    def test_fleet_query_filters_before_old_projection(self):self.run_mode('fleet')
    def test_site_station_counts_filter_before_old_projection(self):self.run_mode('sites')
if __name__=='__main__':unittest.main(verbosity=2)
