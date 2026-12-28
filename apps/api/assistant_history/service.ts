import type {Client} from 'pg';
import {createHash,randomUUID} from 'node:crypto';
import {ControlError} from '../../../packages/contracts/local';
import {closed,draftInput,historyId,historyRevision} from '../../../packages/contracts/assistant_history';
import {verifyScope,type Scope} from '../store';
import {checkAuthority} from '../auth';
import {EvidenceRedactor} from '../evidence';
import {selectAssistantEvidence} from '../assistant_evidence';
import {assistantStatus,getAssistantJob} from '../assistant';
import {inputContract} from '../../assistant-js/contracts';
import {audit} from '../run_store';
import {loadHistoryPolicy,conversationPolicyCompatible} from './config';
import {chargeAssistantJobQuota} from './quota';
import {expiryAnchor,expiryCheck,type ExpiryAnchor} from './expiry';
const requestExpiry=new WeakMap<Client,(()=>void)[]>();
const requestResources=new WeakMap<Client,Set<string>>();
const requestJobs=new WeakMap<Client,Set<string>>();
const nf=()=>new ControlError(404,'NOT_FOUND','Conversation not found.');
const projection=`id,revision,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "updatedAt",to_char(expires_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "expiresAt",floor(extract(epoch FROM(expires_at-clock_timestamp()))*1000)::bigint AS "_remaining"`;
function params(s:Scope){return[s.workspaceId,s.environmentId,s.principal];}
function invalid():never{throw new ControlError(400,'VALIDATION_FAILED','Use the bounded conversation contract.');}
function key(raw:string){try{return historyId(raw);}catch{return invalid();}}
function rev(raw:unknown){try{return historyRevision(raw);}catch{return invalid();}}
async function current(c:Client,s:Scope,write=false):Promise<Scope>{
 if(s.authority?.startsWith('credential:'))throw new ControlError(403,'ACCESS_DENIED','Use a current human account for private conversations.');
 const v=await verifyScope(c,s.principal,s.workspaceId,s.environmentId,s.acr,s.authority);
 await checkAuthority(s.authority||'',s.principal,v.role==='Administrator');
 if(write&&v.role==='Viewer')throw new ControlError(403,'ACCESS_DENIED','Conversation changes require Operator or Administrator access.');
 return v;
}
const answerDeadlineSql=`SELECT a.state,evlab.assistant_evidence_live(a.workspace_id,a.environment_id,a.id) AS fresh,
 floor(extract(epoch FROM(least(a.expires_at,coalesce((
  SELECT min(r.finished_at+INTERVAL '7 days') FROM (
   SELECT a.run_id AS id WHERE a.run_id IS NOT NULL
   UNION SELECT split_part(split_part(f->>'path','/',2),'#',1) FROM jsonb_array_elements(a.evidence) f WHERE f->>'path' LIKE 'runs/%'
  ) sources JOIN evlab.runs r ON r.workspace_id=a.workspace_id AND r.environment_id=a.environment_id AND r.id=sources.id
 ),a.expires_at))-clock_timestamp()))*1000)::bigint AS remaining
 FROM evlab.assistant_jobs a WHERE a.workspace_id=$1 AND a.environment_id=$2 AND a.created_by=$3 AND a.id=$4`;
function answerExpiry(raw:unknown,anchor:ExpiryAnchor):()=>void{
 const check=expiryCheck(raw,anchor);
 return()=>{try{check();}catch(error){if(error instanceof ControlError&&error.code==='NOT_FOUND')throw new ControlError(409,'AI_CONTEXT_UNAVAILABLE','Answer evidence is no longer available.');throw error;}};
}
async function transaction<T>(c:Client,s:Scope,write:boolean,body:(s:Scope)=>Promise<T>,ownDeletion=false):Promise<T>{
 if(requestExpiry.has(c))throw new ControlError(503,'AI_HISTORY_UNAVAILABLE','This database client already has an active history transaction.');
 requestExpiry.set(c,[]);requestResources.set(c,new Set());requestJobs.set(c,new Set());let committing=false;
 try{
  await c.query('BEGIN');
  // Match workspace administration/retention lock order before membership SHARE locks.
  if(write)await serial(c,s);
  const v=await current(c,s,write),result=await body(v);
  await current(c,s,write);for(const check of requestExpiry.get(c)!)check();
  committing=true;await c.query('COMMIT');await current(c,s,write);
  if(!ownDeletion)for(const id of requestResources.get(c)!)await fresh(c,s,id);
  for(const id of requestJobs.get(c)!){
   const anchor=expiryAnchor(),row=(await c.query(answerDeadlineSql,[...params(s),id])).rows[0];
   if(row?.state!=='Succeeded'||row.fresh!==true)throw new ControlError(409,'AI_CONTEXT_UNAVAILABLE','Answer evidence is no longer available.');
   const check=answerExpiry(row.remaining,anchor);requestExpiry.get(c)!.push(check);check();
  }
  for(const check of requestExpiry.get(c)!)check();return result;
 }catch(error){if(!committing)await c.query('ROLLBACK');throw error;}
 finally{requestExpiry.delete(c);requestResources.delete(c);requestJobs.delete(c);}
}

function tracked(c:Client,r:any,anchor:ExpiryAnchor){const {_remaining,_policy,...value}=r;const check=expiryCheck(_remaining,anchor);requestExpiry.get(c)!.push(check);requestResources.get(c)!.add(value.id);check();return value;}
async function live(c:Client,s:Scope,id:string,lock=false){
 const anchor=expiryAnchor();const r=(await c.query(`SELECT ${projection},policy_revision AS "_policy" FROM evlab.assistant_conversations WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND id=$4 AND deleted_at IS NULL AND expires_at>clock_timestamp()${lock?' FOR UPDATE':''}`,[...params(s),key(id)])).rows[0];if(!r)throw nf();return tracked(c,r,anchor);
}
async function fresh(c:Client,s:Scope,id:string){if(!(await c.query('SELECT EXISTS(SELECT 1 FROM evlab.assistant_conversations WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND id=$4 AND deleted_at IS NULL AND expires_at>clock_timestamp()) AS live',[...params(s),id])).rows[0]?.live)throw nf();}
async function replay(c:Client,s:Scope,op:string,k:string,fingerprint:string){
 const r=(await c.query('SELECT fingerprint,resource_id,turn_id FROM evlab.assistant_history_requests WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND operation=$4 AND key=$5',[...params(s),op,key(k)])).rows[0];
 if(r&&r.fingerprint!==fingerprint)throw new ControlError(409,'IDEMPOTENCY_CONFLICT','This key was used with different conversation input.');return r;
}
async function remember(c:Client,s:Scope,op:string,k:string,fingerprint:string,id:string,turn:string|null){await c.query('INSERT INTO evlab.assistant_history_requests(workspace_id,environment_id,owner_id,operation,key,fingerprint,resource_id,turn_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[...params(s),op,key(k),fingerprint,id,turn]);}
async function serial(c:Client,s:Scope){await c.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[s.workspaceId]);}
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export function conversationStatus(){let enabled=false;try{loadHistoryPolicy();enabled=true;}catch{}return{enabled,reason:enabled?null:'AI_HISTORY_NOT_CONFIGURED',volatileDraft:!enabled,revision:'assistant-history@1',unit:'admittedAssistantJobs',providerEnabled:assistantStatus().enabled,streaming:false,sharing:false,tokenUsage:'Unavailable',currencyUsage:'Unavailable'};}
export async function listConversations(c:Client,s:Scope){return transaction(c,s,false,async()=>{const anchor=expiryAnchor();const rows=(await c.query(`SELECT ${projection} FROM evlab.assistant_conversations WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND deleted_at IS NULL AND expires_at>clock_timestamp() ORDER BY updated_at DESC,id LIMIT 30`,params(s))).rows;return{items:rows.map(r=>tracked(c,r,anchor)),limit:30};});}
export async function createConversation(c:Client,s:Scope,raw:unknown,k:string,requestId:string){
 try{closed(raw,[]);}catch{return invalid();}const p=loadHistoryPolicy();
 return transaction(c,s,true,async v=>{const previous=await replay(c,v,'create',k,digest({}));if(previous)return live(c,v,previous.resource_id);
 const id=randomUUID(),anchor=expiryAnchor();const row=(await c.query(`INSERT INTO evlab.assistant_conversations(workspace_id,environment_id,owner_id,id,policy_revision,expires_at) VALUES($1,$2,$3,$4,$5,clock_timestamp()+$6::double precision*INTERVAL '1 second') RETURNING ${projection}`,[...params(v),id,p.revision,p.retentionSeconds])).rows[0];await remember(c,v,'create',k,digest({}),id,null);await audit(c,v,'assistant.conversation.created',id,requestId);return tracked(c,row,anchor);});
}
export async function saveConversationDraft(c:Client,s:Scope,id:string,raw:unknown,k:string,requestId:string){
 let input:ReturnType<typeof draftInput>;try{input=draftInput(raw);}catch{return invalid();}
 const p=loadHistoryPolicy(),question=new EvidenceRedactor('assistant-question').text(input.question),fingerprint=digest({...input,question});
 return transaction(c,s,true,async v=>{const row=await live(c,v,id,true),old=await replay(c,v,'draft',k,fingerprint);if(old){if(old.resource_id!==id)throw new ControlError(409,'IDEMPOTENCY_CONFLICT','This key belongs to another conversation.');return{conversation:row,turnId:old.turn_id};}if(!conversationPolicyCompatible((await c.query('SELECT policy_revision FROM evlab.assistant_conversations WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND id=$4',[...params(v),id])).rows[0]?.policy_revision,p))throw new ControlError(409,'AI_POLICY_CHANGED','Start a conversation under the current policy. Your draft is preserved.');if(row.revision!==input.revision)throw new ControlError(409,'REVISION_CONFLICT','Reload the conversation before changing it.');
 const last=(await c.query("SELECT coalesce(j.state,t.state) AS state FROM evlab.assistant_conversation_turns t LEFT JOIN evlab.assistant_jobs j ON j.workspace_id=t.workspace_id AND j.environment_id=t.environment_id AND j.id=t.job_id WHERE t.workspace_id=$1 AND t.environment_id=$2 AND t.owner_id=$3 AND t.conversation_id=$4 ORDER BY t.ordinal DESC LIMIT 1",[...params(v),id])).rows[0];if(last&&['Draft','Queued','Running'].includes(last.state))throw new ControlError(409,'AI_TURN_PENDING','Finish or cancel the current draft or turn first.');
 const turn=randomUUID();await c.query(`INSERT INTO evlab.assistant_conversation_turns(workspace_id,environment_id,owner_id,conversation_id,id,ordinal,question,intent,run_id) SELECT $1,$2,$3,$4,$5,coalesce(max(ordinal),0)+1,$6,$7,$8 FROM evlab.assistant_conversation_turns WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4`,[...params(v),id,turn,question,input.intent,input.runId]);
 await c.query('UPDATE evlab.assistant_conversations SET revision=revision+1,updated_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND id=$4',[...params(v),id]);await remember(c,v,'draft',k,fingerprint,id,turn);await audit(c,v,'assistant.conversation.draft',id,requestId);return{conversation:await live(c,v,id),turnId:turn};});
}
export async function submitConversationTurn(c:Client,s:Scope,id:string,turnId:string,raw:unknown,k:string,requestId:string){
 let revision:number;try{const v=closed(raw,['revision']);revision=rev(v.revision);}catch{return invalid();}key(turnId);const p=loadHistoryPolicy();
 return transaction(c,s,true,async v=>{const row=await live(c,v,id,true),fingerprint=digest({id,turnId,revision}),old=await replay(c,v,'submit',k,fingerprint);
 if(old){if(old.resource_id!==id||old.turn_id!==turnId)throw new ControlError(409,'IDEMPOTENCY_CONFLICT','This key belongs to another turn.');const prior=(await c.query('SELECT job_id FROM evlab.assistant_conversation_turns WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4 AND id=$5',[...params(v),id,turnId])).rows[0];if(!prior?.job_id)throw new ControlError(503,'AI_HISTORY_UNAVAILABLE','The original submission is unavailable.');return{jobId:prior.job_id,replayed:true};}
 if(!conversationPolicyCompatible((await c.query('SELECT policy_revision FROM evlab.assistant_conversations WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND id=$4',[...params(v),id])).rows[0]?.policy_revision,p))throw new ControlError(409,'AI_POLICY_CHANGED','Start a conversation under the current policy.');if(row.revision!==revision)throw new ControlError(409,'REVISION_CONFLICT','Reload the conversation before submitting.');
 const turn=(await c.query('SELECT * FROM evlab.assistant_conversation_turns WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4 AND id=$5 FOR UPDATE',[...params(v),id,turnId])).rows[0];if(!turn)throw nf();if(turn.state!=='Draft')throw new ControlError(409,'AI_TURN_PENDING','This turn has already been submitted or cancelled.');
 const capacity=(await c.query("SELECT count(*)::integer AS n FROM evlab.assistant_jobs WHERE workspace_id=$1 AND state IN ('Queued','Running')",[v.workspaceId])).rows[0];if(capacity.n>=2)throw new ControlError(429,'AI_LOCAL_CAPACITY','This workspace already has two pending AI turns.');
 const selected=await selectAssistantEvidence(c,v,turn.intent,turn.run_id||undefined);const noModel=selected.evidence.length===0;if(!noModel&&!assistantStatus().enabled)throw new ControlError(503,'AI_UNAVAILABLE','The configured native assistant worker is unavailable. Your draft is preserved.');inputContract({question:turn.question,evidence:selected.evidence.map(({id,text})=>({id,text}))});await chargeAssistantJobQuota(c,v,p);
 const jobId=randomUUID();const admitted=await c.query(`INSERT INTO evlab.assistant_jobs(workspace_id,environment_id,id,created_by,intent,question,run_id,authority,acr,membership_revision,expires_at,budget_policy_revision) SELECT $1,$2,$4,$3,$5,$6,$7,$8,$9,$10,least(expires_at,clock_timestamp()+INTERVAL '7 days'),$12 FROM evlab.assistant_conversations WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND id=$11 AND deleted_at IS NULL AND expires_at>clock_timestamp()`,[...params(v),jobId,turn.intent,turn.question,turn.run_id,v.authority||'',v.acr||null,v.membershipRevision,id,p.revision]);if(admitted.rowCount!==1)throw nf();
 await c.query("UPDATE evlab.assistant_conversation_turns SET state='Queued',job_id=$6,policy_revision=$7,budget_state='Spent' WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4 AND id=$5",[...params(v),id,turnId,jobId,p.revision]);if(noModel){const freshSelection=await selectAssistantEvidence(c,v,turn.intent,turn.run_id||undefined);if(freshSelection.evidence.length)throw new ControlError(503,'AI_UNAVAILABLE','Current evidence now requires the disabled provider. Your draft is preserved.');await c.query("UPDATE evlab.assistant_jobs SET state='Succeeded',answer=$5::jsonb,evidence='[]',presentation=$6::jsonb,finished_at=clock_timestamp(),question='',authority='' WHERE workspace_id=$1 AND environment_id=$2 AND created_by=$3 AND id=$4 AND state='Queued'",[...params(v),jobId,JSON.stringify({answer:'No data: this evidence view has no authorized observations.',citationIds:[],generated:false}),JSON.stringify(freshSelection.presentation)]);}
 await c.query('UPDATE evlab.assistant_conversations SET revision=revision+1,updated_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND id=$4',[...params(v),id]);await remember(c,v,'submit',k,fingerprint,id,turnId);await audit(c,v,'assistant.conversation.submitted',id,requestId);await fresh(c,v,id);return{jobId,replayed:false};});
}
export async function getConversation(c:Client,s:Scope,id:string){return transaction(c,s,false,async v=>{
 const row=await live(c,v,id),turns=(await c.query('SELECT id,ordinal,state,question,intent,run_id,job_id,budget_state,reason FROM evlab.assistant_conversation_turns WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4 ORDER BY ordinal DESC LIMIT 31',[...params(v),id])).rows;const truncated=turns.length>30;const selected=turns.slice(0,30).reverse();const output=[];
 for(const t of selected){let answer=null,presentation=null,citations:any[]=[],evidenceAvailable=false,state=t.state,reason=t.reason;if(t.job_id){const job=await getAssistantJob(c,v,t.job_id);state=job.state==='Succeeded'?(job.evidenceAvailable?'Complete':'Incomplete'):job.state;answer=state==='Complete'?job.answer:null;presentation=state==='Complete'?job.presentation:null;citations=state==='Complete'?job.citations:[];if(answer)requestJobs.get(c)!.add(t.job_id);evidenceAvailable=job.evidenceAvailable;reason=job.reason;}
 output.push({id:t.id,ordinal:t.ordinal,state,question:t.question,jobId:t.job_id,budgetState:t.budget_state,answer,presentation,citations,reason,evidenceAvailable});}
 await fresh(c,v,id);return{...row,turns:output,turnsTruncated:truncated,readOnly:true,streaming:false,tokenUsage:'Unavailable',currencyUsage:'Unavailable'};
 });}
export async function conversationBudget(c:Client,s:Scope){const p=loadHistoryPolicy();return transaction(c,s,false,async v=>{const row=(await c.query('SELECT spent::text AS spent,reserved::text AS reserved FROM evlab.assistant_call_budgets WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND policy_revision=$4', [...params(v),p.revision])).rows[0];return{unit:p.unit,limit:p.callLimit,spent:row?Number(row.spent):0,reserved:row?Number(row.reserved):0,periodStart:p.periodStart,periodEnd:p.periodEnd,tokenUsage:'Unavailable',currencyUsage:'Unavailable'};});}
export async function cancelConversationTurn(c:Client,s:Scope,id:string,turnId:string,raw:unknown,requestId:string){let revision:number;try{const v=closed(raw,['revision']);revision=rev(v.revision);}catch{return invalid();}
 return transaction(c,s,true,async v=>{const row=await live(c,v,id,true);if(row.revision!==revision)throw new ControlError(409,'REVISION_CONFLICT','Reload before cancelling.');const t=(await c.query('SELECT * FROM evlab.assistant_conversation_turns WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4 AND id=$5 FOR UPDATE',[...params(v),id,key(turnId)])).rows[0];if(!t)throw nf();
 let changed=false;if(t.job_id)changed=Boolean((await c.query("UPDATE evlab.assistant_jobs SET state='Cancelled',reason='USER_CANCELLED',finished_at=clock_timestamp(),answer=NULL,evidence='[]',presentation='{}',question='',authority='' WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND created_by=$4 AND state IN ('Queued','Running')",[v.workspaceId,v.environmentId,t.job_id,v.principal])).rowCount);
 if(t.state==='Draft'){changed=true;await c.query("UPDATE evlab.assistant_conversation_turns SET state='Cancelled',reason='USER_CANCELLED' WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4 AND id=$5",[...params(v),id,turnId]);}if(changed)await c.query('UPDATE evlab.assistant_conversations SET revision=revision+1,updated_at=clock_timestamp() WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND id=$4',[...params(v),id]);await audit(c,v,'assistant.conversation.cancelled',id,requestId);return{cancelRequested:changed,quotaRefunded:false};});}
export async function deleteConversation(c:Client,s:Scope,id:string,raw:unknown,requestId:string){let revision:number;try{const v=closed(raw,['revision']);revision=rev(v.revision);}catch{return invalid();}
 return transaction(c,s,true,async v=>{const row=await live(c,v,id,true);if(row.revision!==revision)throw new ControlError(409,'REVISION_CONFLICT','Reload before deleting.');
 await c.query("UPDATE evlab.assistant_jobs SET state=CASE WHEN state IN ('Queued','Running') THEN 'Cancelled' ELSE state END,reason=coalesce(reason,'HISTORY_DELETED'),finished_at=coalesce(finished_at,clock_timestamp()),question='',answer=NULL,evidence='[]',presentation='{}',authority='' WHERE workspace_id=$1 AND environment_id=$2 AND created_by=$3 AND id IN (SELECT job_id FROM evlab.assistant_conversation_turns WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4)",[...params(v),id]);
 await c.query("UPDATE evlab.assistant_conversation_turns SET question='',state=CASE WHEN state IN ('Draft','Queued','Running') THEN 'Cancelled' ELSE state END,reason=coalesce(reason,'HISTORY_DELETED') WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4",[...params(v),id]);await c.query('UPDATE evlab.assistant_conversations SET deleted_at=clock_timestamp(),revision=revision+1 WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND id=$4',[...params(v),id]);await audit(c,v,'assistant.conversation.deleted',id,requestId);return{deleted:true};},true);}
