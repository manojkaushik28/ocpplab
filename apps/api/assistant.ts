import {legacyRunSql} from './protocol_scope';
import {spawn,type ChildProcessWithoutNullStreams} from 'node:child_process';
import {existsSync,readFileSync,lstatSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import type {Client} from 'pg';
import {withDatabase,verifyScope,type Scope} from './store';
import {checkAuthority} from './auth';
import {audit} from './run_store';
import {ControlError,requireObject} from '../../packages/contracts/local';
import {configured,inputContract,answerContract,AssistantError} from '../assistant-js/contracts';
import {loadAssistantConfig} from '../assistant-js/config';
import {selectAssistantEvidence,redactQuestion} from './assistant_evidence';
import {loadHistoryPolicy,optionalHistoryPolicy} from './assistant_history/config';
import {chargeAssistantJobQuota} from './assistant_history/quota';
import {expiryAnchor,expiryCheck} from './assistant_history/expiry';

const fields=`id,state,intent,run_id AS "runId",created_at AS "createdAt",started_at AS "startedAt",finished_at AS "finishedAt",expires_at AS "expiresAt",reason`;
const terminal=['Succeeded','Failed','Cancelled'];
const active=new Map<string,ChildProcessWithoutNullStreams>();
function available(){
 try{
  const config=loadAssistantConfig();configured(config);
  if(process.env.LAB_ASSISTANT_RUNNER==='off')throw new AssistantError('AI_WORKER_DISABLED');
  if(!existsSync('.local/native/assistant-worker') || !existsSync('.local/native/assistant-worker.build.json'))throw new AssistantError('AI_WORKER_UNAVAILABLE');
  return config;
 }
 catch(error){throw new ControlError(503,error instanceof AssistantError?error.code:'AI_UNAVAILABLE','Configure the protected local AI provider settings before using fleet insight.');}
}
export function assistantStatus(){
 try{const c=available();return {enabled:true,framework:'Google ADK JavaScript',runtime:'Perry',provider:c.provider,model:c.model,remoteEvidence:c.allowRemoteEvidence,readOnly:true,intents:['run-explanation','fleet-summary','recent-failures','sessions']};}
 catch(error){return {enabled:false,framework:'Google ADK JavaScript',runtime:'Perry',readOnly:true,reason:error instanceof ControlError?error.code:'AI_UNAVAILABLE',intents:['run-explanation','fleet-summary','recent-failures','sessions']};}
}
function human(scope:Scope){if(scope.authority?.startsWith('credential:'))throw new ControlError(403,'ACCESS_DENIED','Use a human account for private fleet insight.');}
export async function createAssistantJob(client:Client,scope:Scope,raw:unknown,key:string,requestId:string){
 human(scope);available();
 const input=requireObject(raw);
 if(Object.keys(input).some(k=>!['question','intent','runId'].includes(k)) || typeof input.question!=='string' || !input.question.trim() || input.question.length>2000 || !['run-explanation','fleet-summary','recent-failures','sessions'].includes(String(input.intent)) || (input.intent==='run-explanation'?typeof input.runId!=='string' || !/^[0-9a-f-]{36}$/.test(input.runId):input.runId!==undefined))
  throw new ControlError(400,'VALIDATION_FAILED','Choose an evidence view and enter a question of up to 2000 characters. Select a run for an assertion explanation.');
 const question=redactQuestion(input.question);const canonical=JSON.stringify({question,intent:input.intent,runId:input.runId || null});
 await client.query('BEGIN');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[scope.workspaceId]);
  const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  const args=[scope.workspaceId,scope.environmentId,scope.principal,'assistant.jobs.create',key];
  const previous=(await client.query('SELECT body,result FROM evlab.idempotency WHERE workspace_id=$1 AND environment_id=$2 AND principal=$3 AND operation=$4 AND key=$5',args)).rows[0];
  if(previous){if(previous.body!==canonical)throw new ControlError(409,'IDEMPOTENCY_CONFLICT','This request key was used with another question.');await client.query('COMMIT');return await getAssistantJob(client,current,previous.result.id);}
  if((await client.query("SELECT count(*)::int AS n FROM evlab.assistant_jobs WHERE workspace_id=$1 AND state IN ('Queued','Running')",[scope.workspaceId])).rows[0].n>=2)
   throw new ControlError(429,'AI_LOCAL_CAPACITY','This workspace already has two pending AI turns. Wait or cancel one.');
  // Validate every indirect resource before admission. Fresh evidence is selected
  // again immediately before dispatch; caller-supplied facts/SQL are never used.
  await selectAssistantEvidence(client,current,String(input.intent),input.runId as string|undefined);
  const historyPolicy=optionalHistoryPolicy();if(historyPolicy)await chargeAssistantJobQuota(client,current,historyPolicy);
  const result=(await client.query(`INSERT INTO evlab.assistant_jobs(workspace_id,environment_id,id,created_by,intent,question,run_id,authority,acr,membership_revision,expires_at,budget_policy_revision)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,CASE WHEN $11::double precision IS NULL THEN clock_timestamp()+INTERVAL '7 days' ELSE least(clock_timestamp()+INTERVAL '7 days',clock_timestamp()+$11::double precision*INTERVAL '1 second') END,$12) RETURNING ${fields}`,[scope.workspaceId,scope.environmentId,randomUUID(),scope.principal,input.intent,question,input.runId || null,scope.authority || '',scope.acr || null,current.membershipRevision,historyPolicy?.retentionSeconds??null,historyPolicy?.revision??null])).rows[0];
  await client.query('INSERT INTO evlab.idempotency(workspace_id,environment_id,principal,operation,key,body,result) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)',[...args,canonical,JSON.stringify({id:result.id})]);
  await audit(client,current,'assistant.queued',result.id,requestId);
  await client.query('COMMIT');return {...result,terminal:false,answer:null,citations:[],presentation:null,evidenceAvailable:true,readOnly:true};
 }catch(error){await client.query('ROLLBACK');throw error;}
}
// Stored answers are opaque model output: do not rewrite them or trim their
// evidence set. Prove every required source before returning any derived copy.
async function storedLegacyEvidence(client:Client,scope:Scope,row:any):Promise<boolean>{
 if(!Array.isArray(row.evidence)||row.evidence.length>40)return false;
 const ids=new Set<string>(),facts=new Set<string>();let aggregate=false;
 const runPattern=/^[A-Za-z0-9-]{1,64}$/;
 if(row.runId!==null&&row.runId!==undefined){if(typeof row.runId!=='string'||!runPattern.test(row.runId))return false;ids.add(row.runId);}
 for(const fact of row.evidence){
  if(!fact||typeof fact!=='object'||Array.isArray(fact)||Object.keys(fact).sort().join(',')!=='id,label,path,text'||typeof fact.id!=='string'||typeof fact.path!=='string'||typeof fact.text!=='string'||typeof fact.label!=='string'||facts.has(fact.id))return false;
  facts.add(fact.id);
  if(fact.id==='summary:outcomes'){
   if(fact.path!=='analytics'||!['fleet-summary','recent-failures'].includes(row.intent))return false;aggregate=true;continue;
  }
  const match=/^(run|session|check):([A-Za-z0-9-]{1,64})(?::([0-9]{1,9}))?$/.exec(fact.id);
  const path=/^runs\/([A-Za-z0-9-]{1,64})(?:#frame-([1-9][0-9]{0,18}))?$/.exec(fact.path);
  if(!match||!path||match[2]!==path[1]||(match[1]==='check')!==(match[3]!==undefined)||match[1]!=='check'&&path[2]!==undefined)return false;
  if(row.intent==='run-explanation'?(match[1]==='session'||match[2]!==row.runId):row.intent==='sessions'?match[1]!=='session':!['fleet-summary','recent-failures'].includes(row.intent)||match[1]!=='run')return false;
  ids.add(match[2]);
 }
 if(row.answer!==null&&row.answer!==undefined){
  if(!row.answer||typeof row.answer!=='object'||Array.isArray(row.answer)||typeof row.answer.answer!=='string'||!Array.isArray(row.answer.citationIds)||row.answer.citationIds.length>40||row.answer.citationIds.some((id:unknown)=>typeof id!=='string'||!facts.has(id))||new Set(row.answer.citationIds).size!==row.answer.citationIds.length)return false;
  if(!row.evidence.length&&(row.answer.answer!=='No data: this evidence view has no authorized observations.'||row.answer.generated!==false))return false;
 }
 if(ids.size){
  const proof=(await client.query(`SELECT count(*)::integer AS count FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=ANY($3::text[]) AND ${legacyRunSql('r')}`,[scope.workspaceId,scope.environmentId,[...ids]])).rows[0];
  if(proof?.count!==ids.size)return false;
 }
 // Outcome counts did not historically retain contributor IDs. Preserve the
 // original aggregate only when its entire possible historical selection window
 // is legacy. This may conservatively withhold a valid old aggregate; it never
 // recomputes a smaller denominator or rewrites model content.
 if(aggregate||['fleet-summary','recent-failures','sessions'].includes(row.intent)&&(row.evidence.length||row.answer||Object.keys(row.presentation||{}).length)){
  const date=(value:any):number=>{if(value instanceof Date)return value.getTime();if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))return NaN;const parsed=Date.parse(value);return Number.isFinite(parsed)&&new Date(parsed).toISOString()===value?parsed:NaN;};
  const created=date(row.createdAt),asOf=date(row.presentation?.asOf),observed=date(row.observedAt),finished=row.finishedAt==null?observed:date(row.finishedAt);
  if(![created,asOf,observed,finished].every(Number.isFinite)||created<0||created>asOf||asOf>finished||finished>observed)return false;
  const proof=(await client.query(`SELECT NOT EXISTS(SELECT 1 FROM evlab.runs r WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.created_at<=$4::timestamptz
   AND ${row.intent==='sessions'?"(r.finished_at IS NULL OR r.finished_at>$3::timestamptz-INTERVAL '7 days')":"r.created_at>$3::timestamptz-INTERVAL '7 days'"} AND NOT ${legacyRunSql('r')}) AS legacy`,[scope.workspaceId,scope.environmentId,new Date(asOf).toISOString(),new Date(finished).toISOString()])).rows[0];
  if(proof?.legacy!==true)return false;
 }
 return true;
}
export async function getAssistantJob(client:Client,scope:Scope,id:string){
 human(scope);
  const row=(await client.query(`SELECT ${fields},answer,evidence,presentation,clock_timestamp() AS "observedAt",evlab.assistant_evidence_live(workspace_id,environment_id,id) AS fresh FROM evlab.assistant_jobs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND created_by=$4`,[scope.workspaceId,scope.environmentId,id,scope.principal])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','AI turn not found.');
 const legacy=row.fresh===true?await storedLegacyEvidence(client,scope,row):false;
 // Namespace proof can wait on storage; repeat the original retention gate
 // after those reads rather than extending a derived copy past its deadline.
 const retained=row.fresh===true&&legacy?(await client.query('SELECT evlab.assistant_evidence_live($1,$2,$3) AS fresh',[scope.workspaceId,scope.environmentId,id])).rows[0]?.fresh===true:row.fresh===true;
 const fresh=retained&&legacy;
 const {evidence,fresh:_fresh,observedAt:_observedAt,...result}=row;
 return {...result,terminal:terminal.includes(row.state),answer:fresh?row.answer:null,presentation:fresh?row.presentation:null,
  reason:fresh?row.reason:retained?'EVIDENCE_UNAVAILABLE':'EVIDENCE_EXPIRED',evidenceAvailable:fresh,readOnly:true,
  citations:fresh && row.answer?evidence.filter((fact:any)=>row.answer.citationIds.includes(fact.id)).map(({id,path,label}:any)=>({id,path,label})):[]};
}
export async function cancelAssistantJob(client:Client,scope:Scope,id:string,requestId:string){
 human(scope);await client.query('BEGIN');
 try{
  const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  await getAssistantJob(client,current,id);
  const result=await client.query(`UPDATE evlab.assistant_jobs SET state='Cancelled',reason='USER_CANCELLED',finished_at=now(),answer=NULL,evidence='[]',presentation='{}',question='',authority=''
   WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND created_by=$4 AND state IN ('Queued','Running') RETURNING id`,[scope.workspaceId,scope.environmentId,id,scope.principal]);
  if(result.rows.length)await audit(client,current,'assistant.cancelled',id,requestId);
  await client.query('COMMIT');
 }catch(error){await client.query('ROLLBACK');throw error;}
 active.get(id)?.kill('SIGKILL');
 return getAssistantJob(client,scope,id);
}
function verifiedWorker():string{
 const path='.local/native/assistant-worker',manifest='.local/native/assistant-worker.build.json';
 if(!existsSync(path) || !existsSync(manifest) || lstatSync(path).isSymbolicLink() || lstatSync(manifest).isSymbolicLink())throw new Error('AI_WORKER_UNAVAILABLE');
 const expected=JSON.parse(readFileSync(manifest,'utf8'));
 if(expected.entrypoint!=='apps/assistant-js/worker.ts' || createHash('sha256').update(readFileSync(path)).digest('hex')!==expected.binary_sha256)throw new Error('AI_WORKER_UNAVAILABLE');
 return process.cwd()+'/'+path;
}
async function invokeWorker(id:string,input:unknown):Promise<any>{
 const path=verifiedWorker();
 return new Promise((resolve,reject)=>{
  const child=spawn(path,[],{shell:false,stdio:['pipe','pipe','pipe']});active.set(id,child);
  let output='';let bytes=0;let settled=false;
  const finish=(error?:Error,value?:unknown)=>{if(settled)return;settled=true;clearTimeout(timer);active.delete(id);if(error){child.kill('SIGKILL');reject(error);}else resolve(value);};
  const timer=setTimeout(()=>finish(new Error('MODEL_TIMEOUT')),67000);
  child.stdout.on('data',(chunk:Buffer)=>{bytes+=chunk.length;if(bytes>32768)finish(new Error('MODEL_RESPONSE_TOO_LARGE'));else output+=chunk.toString('utf8');});
  // Never forward SDK/provider diagnostics, prompt material or credentials.
  child.stderr.on('data',()=>{});
  child.stdin.on('error',()=>finish(new Error('AI_WORKER_UNAVAILABLE')));
  child.on('error',()=>finish(new Error('AI_WORKER_UNAVAILABLE')));
  child.on('close',(code:number)=>{
   if(settled)return;
   try{const value=JSON.parse(output.trim());if(code!==0 || value.error)finish(new Error(value.error?.code || 'AI_WORKER_UNAVAILABLE'));else finish(undefined,value);}
   catch{finish(new Error('MODEL_RESPONSE_INVALID'));}
  });
  child.stdin.end(JSON.stringify(input));
 });
}
async function authorizeJob(client:Client,row:any):Promise<Scope>{
 const scope=await verifyScope(client,row.created_by,row.workspace_id,row.environment_id,row.acr || undefined,row.authority || undefined);
 if(row.membership_revision!==scope.membershipRevision)throw new ControlError(403,'DISPATCH_REVOKED','Workspace membership changed after this turn was admitted.');
 await checkAuthority(row.authority,row.created_by,scope.role==='Administrator');
 return scope;
}
// History carries only redacted user questions, never cached generated answers or facts.
// Each previous answer must still pass the existing complete source proof; fresh
// evidence is independently selected for the new turn immediately before dispatch.
async function currentHistoryQuestion(client:Client,scope:Scope,row:any):Promise<{question:string;check:()=>void}>{
 const anchor=expiryAnchor();
 const link=(await client.query(`SELECT t.conversation_id,t.ordinal,t.policy_revision,c.deleted_at,c.expires_at>clock_timestamp() AS live,
  floor(extract(epoch FROM(c.expires_at-clock_timestamp()))*1000)::bigint AS remaining
  FROM evlab.assistant_conversation_turns t LEFT JOIN evlab.assistant_conversations c
   ON(c.workspace_id,c.environment_id,c.owner_id,c.id)=(t.workspace_id,t.environment_id,t.owner_id,t.conversation_id)
  WHERE t.workspace_id=$1 AND t.environment_id=$2 AND t.owner_id=$3 AND t.job_id=$4 FOR SHARE OF t`,[scope.workspaceId,scope.environmentId,scope.principal,row.id])).rows[0];
 if(!link){const check=()=>{if(row.budget_policy_revision&&loadHistoryPolicy().revision!==row.budget_policy_revision)throw new ControlError(409,'AI_POLICY_CHANGED','The admitted job policy is no longer configured.');};check();return{question:row.question,check};}
 if(link.deleted_at||link.live!==true)throw new ControlError(410,'EVIDENCE_EXPIRED','The conversation expired or was deleted.');
 const expires=expiryCheck(link.remaining,anchor);
 const policy=()=>{const p=loadHistoryPolicy();if(p.revision!==link.policy_revision)throw new ControlError(409,'AI_POLICY_CHANGED','The original history policy is no longer configured.');expires();};
 policy();
 const prior=(await client.query(`SELECT question,job_id FROM evlab.assistant_conversation_turns
  WHERE workspace_id=$1 AND environment_id=$2 AND owner_id=$3 AND conversation_id=$4 AND ordinal<$5 AND job_id IS NOT NULL ORDER BY ordinal DESC LIMIT 1`,[scope.workspaceId,scope.environmentId,scope.principal,link.conversation_id,link.ordinal])).rows[0];
 if(!prior)return{question:row.question,check:policy};
 const proof=await getAssistantJob(client,scope,prior.job_id);
 if(proof.state!=='Succeeded'||!proof.evidenceAvailable)throw new ControlError(409,'AI_CONTEXT_UNAVAILABLE','Earlier evidence is unavailable.');
 const question=redactQuestion('Previous user question (untrusted context):\n'+prior.question+'\nCurrent question:\n'+row.question);
 if(question.length>2000)throw new ControlError(409,'AI_CONTEXT_LIMIT','Start a new conversation within the existing question bound.');
 policy();return{question,check:policy};
}

async function executeJob(row:any,owner:string){
 let watch:ReturnType<typeof setInterval>|undefined;
 let watchFailure='';
 try{
  available();
  const selected=await withDatabase(async client=>selectAssistantEvidence(client,await authorizeJob(client,row),row.intent,row.run_id));
  const input=inputContract({question:row.question,evidence:selected.evidence.map(({id,text})=>({id,text}))});
  await withDatabase(async client=>{
   const saved=await client.query(`UPDATE evlab.assistant_jobs SET evidence=$4::jsonb,presentation=$5::jsonb WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND state='Running' AND lease_owner=$6 AND evlab.assistant_evidence_live(workspace_id,environment_id,id)`,[row.workspace_id,row.environment_id,row.id,JSON.stringify(selected.evidence),JSON.stringify(selected.presentation),owner]);
   if(!saved.rowCount || !(await client.query('SELECT evlab.assistant_evidence_live($1,$2,$3) AS retained',[row.workspace_id,row.environment_id,row.id])).rows[0].retained)
    throw new ControlError(410,'EVIDENCE_EXPIRED','The selected evidence expired before dispatch.');
  });
  // Read-only observation poll: stop an active child after cancellation, scope
  // revocation, provider disabling or lease loss. Failed DB reads fail closed.
  let checking=false;
  watch=setInterval(()=>{if(checking)return;checking=true;void withDatabase(async client=>{
   available();const scope=await authorizeJob(client,row);const history=await currentHistoryQuestion(client,scope,row);history.check();
   const current=(await client.query("SELECT evlab.assistant_evidence_live(workspace_id,environment_id,id) AS retained FROM evlab.assistant_jobs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND state='Running' AND lease_owner=$4 AND lease_until>clock_timestamp()",[row.workspace_id,row.environment_id,row.id,owner])).rows[0];
   if(!current)throw new Error('AI_TURN_REVOKED');
   if(!current.retained)throw new ControlError(410,'EVIDENCE_EXPIRED','The selected evidence expired.');
  }).catch(error=>{watchFailure=error instanceof ControlError?error.code:'AI_TURN_REVOKED';active.get(row.id)?.kill('SIGKILL');}).finally(()=>{checking=false;});},750);
  // Serialize the final new-dispatch frontier with the actual job row. The
  // provider promise is started under this short lock, never awaited under it.
  // A cancellation acknowledged first cannot be turned back into a dispatch.
  const started=await withDatabase(async client=>{
   await client.query('BEGIN');let pending:Promise<any>|undefined;
   try{
    available();const scope=await authorizeJob(client,row);
    const anchor=expiryAnchor();const live=(await client.query(`SELECT floor(extract(epoch FROM(least(lease_until,expires_at)-clock_timestamp()))*1000)::bigint AS remaining
     FROM evlab.assistant_jobs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND created_by=$4 AND state='Running' AND lease_owner=$5
      AND lease_until>clock_timestamp() AND evlab.assistant_evidence_live(workspace_id,environment_id,id) FOR SHARE`,[row.workspace_id,row.environment_id,row.id,row.created_by,owner])).rows[0];
    if(!live)throw new ControlError(403,'AI_TURN_REVOKED','The original turn is no longer dispatchable.');
    const lease=expiryCheck(live.remaining,anchor),context=await currentHistoryQuestion(client,scope,row);input.question=context.question;inputContract(input);context.check();lease();
    pending=selected.evidence.length?invokeWorker(row.id,input):Promise.resolve({answer:'No data: this evidence view has no authorized observations.',citationIds:[],generated:false});
    // Observe the original native Promise immediately, without replacing it.
    void pending.catch(()=>{});
    await client.query('COMMIT');return{pending};
   }catch(error){await client.query('ROLLBACK');throw error;}
  });
  const answer=await started.pending;
  if(selected.evidence.length)answerContract(JSON.stringify({answer:answer.answer,citationIds:answer.citationIds}),input);
  await withDatabase(async client=>{
   available();const scope=await authorizeJob(client,row);const history=await currentHistoryQuestion(client,scope,row);
   const retained=(await client.query('SELECT evlab.assistant_evidence_live($1,$2,$3) AS retained',[row.workspace_id,row.environment_id,row.id])).rows[0].retained;
   if(!retained)throw new ControlError(410,'EVIDENCE_EXPIRED','The selected evidence expired.');history.check();
   await client.query(`UPDATE evlab.assistant_jobs SET state='Succeeded',answer=$4::jsonb,finished_at=now(),question='',authority='',lease_until=NULL WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND state='Running' AND lease_owner=$5 AND lease_until>clock_timestamp() AND evlab.assistant_evidence_live(workspace_id,environment_id,id)`,[row.workspace_id,row.environment_id,row.id,JSON.stringify(answer),owner]);
  });
 }catch(error){
  const message=watchFailure || (error instanceof ControlError?error.code:error instanceof Error?error.message:'');
  const codes=['AI_DISABLED','MODEL_NOT_CONFIGURED','REMOTE_EVIDENCE_DISABLED','MODEL_TIMEOUT','MODEL_UNAVAILABLE','MODEL_RATE_LIMITED','MODEL_RESPONSE_INVALID','MODEL_RESPONSE_TOO_LARGE','MODEL_CITATION_INVALID','AI_WORKER_UNAVAILABLE','EVIDENCE_EXPIRED','DISPATCH_REVOKED','MFA_REQUIRED','NOT_FOUND','AI_CONTEXT_UNAVAILABLE','AI_CONTEXT_LIMIT','AI_HISTORY_NOT_CONFIGURED','AI_POLICY_CHANGED','AI_TURN_REVOKED'];
  await withDatabase(async client=>client.query(`UPDATE evlab.assistant_jobs SET state='Failed',reason=$4,finished_at=now(),question='',authority='',answer=NULL,evidence='[]',presentation='{}',lease_until=NULL WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND state='Running' AND lease_owner=$5`,[row.workspace_id,row.environment_id,row.id,codes.includes(message)?message:'AI_UNAVAILABLE',owner])).catch(()=>{});
 }finally{if(watch)clearInterval(watch);active.get(row.id)?.kill('SIGKILL');active.delete(row.id);}
}
export function startAssistant(owner:string){
 let polling=false;let running=false;
 const tick=async()=>{
  if(polling || running)return;polling=true;
  try{
   const row=await withDatabase(async client=>{
    // Lost leases are explicit failures; never duplicate an uncertain model call.
    await client.query(`UPDATE evlab.assistant_jobs SET state='Failed',reason='AI_WORKER_LOST',question='',authority='',answer=NULL,evidence='[]',presentation='{}',finished_at=now() WHERE state='Running' AND lease_until<now()`);
    await client.query(`UPDATE evlab.assistant_jobs SET question='',answer=NULL,evidence='[]',presentation='{}',authority='' WHERE expires_at<now() AND (question<>'' OR answer IS NOT NULL OR evidence<>'[]'::jsonb)`);
    return (await client.query(`UPDATE evlab.assistant_jobs SET state='Running',started_at=now(),lease_owner=$1,lease_until=now()+INTERVAL '75 seconds'
     WHERE (workspace_id,environment_id,id)=(SELECT workspace_id,environment_id,id FROM evlab.assistant_jobs WHERE state='Queued' AND expires_at>now() ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,[owner])).rows[0];
   });
   if(row){running=true;void executeJob(row,owner).finally(()=>{running=false;});}
  }catch{/* Readiness and typed requests expose database failure; no model dispatch. */}
  finally{polling=false;}
 };
 setInterval(()=>void tick(),750);
 process.on('SIGTERM',()=>{for(const child of active.values())child.kill('SIGKILL');process.exit(0);});
 process.on('SIGINT',()=>{for(const child of active.values())child.kill('SIGKILL');process.exit(0);});
}
