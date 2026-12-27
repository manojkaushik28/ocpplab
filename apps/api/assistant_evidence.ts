import {legacyRunSql} from './protocol_scope';
import {EvidenceRedactor} from './evidence';
import type {Client} from 'pg';
import type {Scope} from './store';
import {getRun} from './run_store';
import {sessions} from './insights';
import {ControlError} from '../../packages/contracts/local';
export type Evidence={id:string;text:string;path:string;label:string};
export type EvidenceSelection={evidence:Evidence[];presentation:any};
export function redactQuestion(text:string):string{return new EvidenceRedactor('assistant-question').text(text);}
const scalar=(value:any):unknown=>value===null || typeof value==='number' || typeof value==='boolean'?value:
 ['Accepted','Rejected','Invalid','Blocked','Available','Charging','Finishing','SuspendedEV','SuspendedEVSE','Faulted','true','false'].includes(value)?value:'[REDACTED VALUE]';
export async function selectAssistantEvidence(client:Client,scope:Scope,intent:string,runId?:string):Promise<EvidenceSelection>{
 const evidence:Evidence[]=[];let presentation:any={asOf:new Date().toISOString(),source:'Actual local OCPP 1.6J simulated-station records',period:'Last seven days unless otherwise stated',tables:[],charts:[]};
 if(intent==='run-explanation'){
  const run=await getRun(client,scope,runId!);
  if(run.evidenceState==='Expired')throw new ControlError(410,'EVIDENCE_EXPIRED','This run evidence has expired.');
  evidence.push({id:'run:'+run.id,text:JSON.stringify({source:'Simulated',state:run.state,cleanup:run.cleanup,gate:run.gate,captureIntegrity:run.captureIntegrity,createdAt:run.createdAt,finishedAt:run.finishedAt}),path:'runs/'+run.id,label:'Run '+run.id.slice(0,8)});
  for(const check of run.checks.slice(0,30)){
   evidence.push({id:'check:'+run.id+':'+check.ordinal,text:JSON.stringify({ordinal:check.ordinal,passed:check.passed,expected:scalar(check.expected),actual:scalar(check.actual),frameSequence:check.frameSequence}),path:'runs/'+run.id+(check.frameSequence?'#frame-'+check.frameSequence:''),label:'Assertion '+check.ordinal});
  }
  presentation.period='Selected run';
  presentation.tables=[{title:'Selected run assertions',columns:['Assertion','Passed','Expected','Observed'],rows:run.checks.slice(0,30).map((c:any)=>[c.ordinal,c.passed,scalar(c.expected),scalar(c.actual)])}];
 }else if(intent==='sessions'){
  const page=await sessions(client,scope);const rows=page.items.slice(0,30);
  for(const row of rows)evidence.push({id:'session:'+row.runId,text:JSON.stringify({source:'Simulated',energyWh:row.energyWh,state:row.state,createdAt:row.createdAt,finishedAt:row.finishedAt}),path:'runs/'+row.runId,label:'Session evidence '+row.runId.slice(0,8)});
  presentation.denominator={included:rows.length,available:page.items.length,limit:30,meaning:'Most recent retained OCPP 1.6J internal session evidence; not all physical sessions'};
  presentation.tables=[{title:'Retained simulated sessions',columns:['Run','Status','Energy (Wh)','Created at'],rows:rows.map((r:any)=>[r.runId,r.state,r.energyWh,r.createdAt])}];
 }else{
  const rows=(await client.query(`SELECT r.id,r.state,r.cleanup,i.status AS integrity,r.created_at AS "createdAt",r.finished_at AS "finishedAt"
   FROM evlab.runs r JOIN evlab.run_evidence_integrity i USING(workspace_id,environment_id,id)
   WHERE r.workspace_id=$1 AND r.environment_id=$2 AND ${legacyRunSql('r')} AND r.created_at>now()-INTERVAL '7 days'
   AND r.evidence_expired_at IS NULL AND (r.finished_at IS NULL OR r.finished_at>now()-INTERVAL '7 days')
   AND ($3::boolean=false OR r.state IN ('Failed','TimedOut','InfrastructureError')) ORDER BY r.created_at DESC,r.id LIMIT 30`,[scope.workspaceId,scope.environmentId,intent==='recent-failures'])).rows;
  for(const row of rows)evidence.push({id:'run:'+row.id,text:JSON.stringify({source:'Simulated',...row}),path:'runs/'+row.id,label:'Run '+row.id.slice(0,8)});
  const counts=(await client.query(`SELECT state,count(*)::int AS count FROM evlab.runs r WHERE workspace_id=$1 AND environment_id=$2 AND ${legacyRunSql('r')} AND created_at>now()-INTERVAL '7 days' AND evidence_expired_at IS NULL AND (finished_at IS NULL OR finished_at>now()-INTERVAL '7 days') GROUP BY state ORDER BY state`,[scope.workspaceId,scope.environmentId])).rows;
  // An empty outcome set means no observations; never turn that into a success rate.
  if(counts.length)evidence.push({id:'summary:outcomes',text:JSON.stringify({source:'Simulated',period:'Last seven days',outcomes:counts}),path:'analytics',label:'Recorded run outcomes'});
  presentation.denominator={included:rows.length,available:counts.reduce((n,r)=>n+r.count,0),limit:30,meaning:'Rows are most recent matching runs; totals include retained OCPP 1.6J outcomes in seven days'};
  presentation.tables=[{title:'Recorded run outcomes, last seven days',columns:['Recorded outcome','Runs'],rows:counts.map(r=>[r.state,r.count])}];
  presentation.charts=[{title:'Recorded run outcomes',unit:'runs',values:counts.map(r=>({label:r.state,value:r.count}))}];
 }
 return {evidence,presentation};
}
