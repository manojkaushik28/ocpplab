import {operationResponseBytes,operationRequestBytes} from './operation_limits.js';
import { OPERATIONS } from './operations.js';
export type OperationId = typeof OPERATIONS[number]['id'];
export type JsonRecord = Record<string,any>;
export interface Page<T=JsonRecord> { items:T[];nextCursor:string|null; }
export interface Station extends JsonRecord {id:string;identity:string;modelRevisionId:string;targetRevisionId:string;source:'Simulated';connectionState:string;createdAt:string;}
export type CiTrigger={kind:'ci';provider:string;pipelineId:string;executionId:string;commitSha:string};
export type RunAdmission={stationId:string;suiteRevisionId:string;seed:number;inputs?:Record<string,number>;caseId?:string;caseSelection?:'none';authorizationSelection?:{catalogRevisionId:string;alias:string};trigger?:CiTrigger;catalogCase?:{catalogRevision:'evlab-original-regressions@1';caseId:'registration-heartbeat'|'internal-charge'|'authorization-rejection'}};
export interface Run extends JsonRecord {id:string;state:string;gate:string;cleanup:string;evidenceState:string;checks:{passed:boolean;frameSequence?:string|number|null}[];}
export interface RunReportDownload {readonly runId:string;readonly workspaceId:string;readonly environmentId:string;readonly fileName:string;readonly mediaType:'application/json';readonly data:Uint8Array;readonly gate:'Passed'|'Blocked';readonly evidenceComplete:boolean;}
export interface RequestOptions { id?:string;body?:unknown;query?:Record<string,string|number|boolean>;headers?:Record<string,string>;idempotencyKey?:string;signal?:AbortSignal; }
export class LabError extends Error {
 constructor(public code:string,message:string,public status=0,public fieldErrors:Record<string,string>={},public requestId='',public retryable=false){super(message);}
}
function checkRequestSignal(signal?:AbortSignal):void {if(signal?.aborted)throw new LabError('ABORTED','Client request stopped; no server cancellation was requested. A mutation may have committed.');}
export function requireCompletePass(run:Run):void {
 if(run.state!=='Passed' || run.gate!=='Passed' || !['Complete','NotNeeded'].includes(run.cleanup) || run.evidenceState!=='Available' || !run.checks?.length || run.checks.some(c=>!c.passed || !c.frameSequence)) throw new LabError('RUN_GATE_BLOCKED','Run did not satisfy execution, evidence and cleanup gates.');
}
export class Client {
 readonly baseUrl:string;
 constructor(private config:{baseUrl:string;token:string|(()=>string|Promise<string>);workspaceId:string;environmentId:string}) {
  const url=new URL(config.baseUrl);
  if(url.username || url.password || url.search || url.hash || (url.protocol!=='https:' && !(url.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))))throw new LabError('CLIENT_CONFIG','Use an HTTPS API URL or a loopback development URL.');
  if(![config.workspaceId,config.environmentId].every(v=>/^[A-Za-z0-9_.-]{1,64}$/.test(v)))throw new LabError('CLIENT_CONFIG','Explicit workspace and environment IDs are required.');
  this.baseUrl=url.href.replace(/\/$/,'');
 }
 async call<T=JsonRecord>(operationId:OperationId,options:RequestOptions={}):Promise<T> {return this.request<T>(operationId,options);}
 private async request<T>(operationId:OperationId,options:RequestOptions,downloadReport=false):Promise<T> {
  const requestedScope={workspaceId:this.config.workspaceId,environmentId:this.config.environmentId};
  const op=OPERATIONS.find(op=>op.id===operationId) as any;
  if(!op)throw new LabError('UNKNOWN_OPERATION','Operation is absent from the released catalog.');
  if(op.id==='traceImports.validateCreate'){
   const destination=new URL(this.baseUrl);
   if(!['http:','https:'].includes(destination.protocol)||!['localhost','127.0.0.1','[::1]'].includes(destination.hostname))throw new LabError('CLIENT_CONFIG','Raw trace validation requires a loopback EV Lab API URL.');
  }
  if(op.path.includes('{id}') && !/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(options.id || ''))throw new LabError('VALIDATION_FAILED','A valid resource ID is required.');
  if(op.idempotency && !/^[A-Za-z0-9_.:-]{1,128}$/.test(options.idempotencyKey || ''))throw new LabError('VALIDATION_FAILED','Provide the original logical request idempotency key.');
  if(op.body && options.body===undefined)throw new LabError('VALIDATION_FAILED','Request body is required.');
  if(!op.body && options.body!==undefined)throw new LabError('VALIDATION_FAILED','This operation does not accept a body.');
  const extra:Record<string,string>={};
  if(options.headers!==undefined && (!op.headers || !options.headers || typeof options.headers!=='object' || Array.isArray(options.headers)))throw new LabError('VALIDATION_FAILED','Headers must match the declared operation contract.');
  for(const [name,value] of Object.entries(options.headers || {})){
   if(name!=='If-Match' || !op.headers?.properties?.[name] || typeof value!=='string' || !/^"[1-9][0-9]{0,9}"$/.test(value) || Number(value.slice(1,-1))>2147483646)throw new LabError('VALIDATION_FAILED','Use only a declared quoted If-Match revision.');
   extra[name]=value;
  }
  if((op.headers?.required || []).some((name:string)=>!Object.prototype.hasOwnProperty.call(extra,name)))throw new LabError('VALIDATION_FAILED','Required operation headers are missing.');
  const version201=op.path==='ocpp201' || op.path.startsWith('ocpp201/');
  checkRequestSignal(options.signal);
  const payload=options.body===undefined?undefined:JSON.stringify(options.body);
  if(payload!==undefined&&(version201||op.path.startsWith('ocpp201-device/')||op.id==='traceImports.create'||op.id==='traceImports.validateCreate')&&new TextEncoder().encode(payload).length>operationRequestBytes(op.id,version201?65536:16384))throw new LabError('VALIDATION_FAILED',version201?'Request exceeds 64 KiB.':'Request exceeds this operation’s byte limit.');
  const query=new URLSearchParams();
  for(const [key,value]of Object.entries(options.query || {})){if(!(op.query || []).includes(key))throw new LabError('VALIDATION_FAILED','Unknown query parameter: '+key);query.set(key,String(value));}
  const path=op.path.replace('{id}',options.id || '');
  const url=this.baseUrl+`/v1/workspaces/${this.config.workspaceId}/environments/${this.config.environmentId}`+(path?'/'+path:'')+(query.size?'?'+query:'');
  const token=typeof this.config.token==='function'?await this.config.token():this.config.token;
  checkRequestSignal(options.signal);
  if(!token || /[\r\n]/.test(token))throw new LabError('CLIENT_CONFIG','A valid explicit credential is required.');
  const headers:Record<string,string>={Authorization:'Bearer '+token,Accept:'application/json',Origin:new URL(this.baseUrl).origin};
  if(options.body!==undefined)headers['Content-Type']='application/json';
  if(options.idempotencyKey)headers['Idempotency-Key']=options.idempotencyKey;
  Object.assign(headers,extra);
  const response=await fetch(url,{method:op.method,headers,body:payload,signal:options.signal,redirect:'error',credentials:'omit'});
  const reader=response.body?.getReader();const chunks:Uint8Array[]=[];let length=0;
  const cancelReader=()=>{try{reader?.cancel().catch(()=>{});}catch{/* Cleanup must preserve the request outcome. */}};
  options.signal?.addEventListener('abort',cancelReader,{once:true});
  try{
   if(options.signal?.aborted)cancelReader();checkRequestSignal(options.signal);
   if(reader)while(true){const next=await reader.read();checkRequestSignal(options.signal);if(next.done)break;length+=next.value.length;if(length>operationResponseBytes(op.id,version201?16777216:5242880)){await reader.cancel();throw new LabError('RESULT_TOO_LARGE','Narrow the requested evidence.');}chunks.push(next.value);}
  }finally{options.signal?.removeEventListener('abort',cancelReader);reader?.releaseLock();}
  const all=new Uint8Array(length);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;}
  let text:string;try{text=new TextDecoder('utf-8',{fatal:downloadReport}).decode(all);}catch{throw new LabError('INVALID_RESPONSE','Unreadable UTF-8 report response.',response.status);}
  let value:any;try{value=JSON.parse(text);}catch{if(response.ok && op.id==='runs.report' && options.query?.format==='junit')return text as T;throw new LabError('INVALID_RESPONSE','Server returned an unreadable response.',response.status);}
  if(!response.ok){const e=value.error || {};throw new LabError(e.code || 'API_ERROR',e.message || 'Request rejected.',response.status,e.fieldErrors,e.requestId,e.retryable);}
  if(downloadReport){
   const manifest=value?.manifest,scope=manifest?.scope;
   if(!value||typeof value!=='object'||manifest?.kind!=='Export'||manifest.runId!==options.id||value.run?.id!==options.id||scope?.workspaceId!==requestedScope.workspaceId||scope?.environmentId!==requestedScope.environmentId||value.schemaVersion!==1||value.redacted!==true||manifest.revision!=='local-evidence-manifest@1'||!['Passed','Blocked'].includes(value.gate)||value.gate==='Passed'&&value.evidenceComplete!==true||typeof value.evidenceComplete!=='boolean'||manifest.gate!==value.gate||manifest.evidenceComplete!==value.evidenceComplete)throw new LabError('INVALID_RESPONSE','Report identity, scope or evidence metadata did not match the requested export.',response.status);
   return Object.freeze({runId:options.id!,workspaceId:requestedScope.workspaceId,environmentId:requestedScope.environmentId,fileName:'run-'+options.id+'.json',mediaType:'application/json' as const,data:all.slice(),gate:value.gate,evidenceComplete:value.evidenceComplete})as T;
  }
  return value as T;
 }
 async downloadRunReport(id:string,{signal}:{signal?:AbortSignal}={}):Promise<RunReportDownload>{if(!/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.exec(id)||/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.exec(id)?.[0]!==id)throw new LabError('VALIDATION_FAILED','A valid resource ID is required.');return this.request<RunReportDownload>('runs.report',{id,query:{format:'json'},signal},true);}
 async *pages<T=JsonRecord>(operationId:OperationId,query:Record<string,string|number|boolean>={},signal?:AbortSignal):AsyncGenerator<Page<T>> {
  const op=OPERATIONS.find(op=>op.id===operationId) as any;
  if(!op?.paginated)throw new LabError('VALIDATION_FAILED','This operation is not paginated.');
  const filter={...query};const seen=new Set<string>();
  while(true){const page=await this.call<Page<T>>(operationId,{query:filter,signal});yield page;if(!page.nextCursor)return;if(seen.has(page.nextCursor))throw new LabError('CURSOR_LOOP','Server repeated a page cursor.');seen.add(page.nextCursor);filter.cursor=page.nextCursor;}
 }
 async waitRun(id:string,{timeoutMs=120000,signal}:{timeoutMs?:number;signal?:AbortSignal}={}):Promise<Run>{
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>3600000)throw new LabError('VALIDATION_FAILED','Use a bounded positive wait timeout.');
  const started=performance.now();if(!Number.isFinite(started))throw new LabError('WATCH_TIMEOUT','Client wait expired; the server run was not cancelled.');
  const deadline=started+timeoutMs;let last=started;
  const stopped=()=>new LabError(signal?.aborted?'ABORTED':'WATCH_TIMEOUT',signal?.aborted?'Client wait stopped; the server run was not cancelled.':'Client wait expired; the server run was not cancelled.');
  const remaining=()=>{const now=performance.now();if(signal?.aborted||!Number.isFinite(now)||now<last||now>=deadline)throw stopped();last=now;return deadline-now;};
  while(true){
   const budget=remaining(),observation=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined,abort:()=>void=()=>{};
   const stop=new Promise<never>((_,reject)=>{abort=()=>{reject(stopped());observation.abort();};signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(abort,budget);if(signal?.aborted)abort();});
   try{const run=await Promise.race([this.call<Run>('runs.get',{id,signal:observation.signal}),stop]);remaining();if(!['Queued','Running'].includes(run.state))return run;}
   catch(error){remaining();throw error;}
   finally{if(timer!==undefined)clearTimeout(timer);signal?.removeEventListener('abort',abort);}
   const pause=Math.min(250,remaining());
   await new Promise<void>((resolve,reject)=>{const done=()=>{signal?.removeEventListener('abort',abort);resolve();};const timer=setTimeout(done,pause);const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(stopped());};signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();});
  }
 }
 readonly stations={list:(query:Record<string,string|number>={},signal?:AbortSignal)=>this.call<Page<Station>>('stations.list',{query,signal}),get:(id:string)=>this.call<Station>('stations.get',{id}),create:(body:{identity:string;modelRevisionId:string;targetRevisionId:string},idempotencyKey:string)=>this.call<Station>('stations.create',{body,idempotencyKey})};
 readonly suites={list:()=>this.call<Page>('suites.list'),create:(body:JsonRecord,idempotencyKey:string)=>this.call('suites.create',{body,idempotencyKey})};
 readonly runs={downloadReport:(id:string,options?:{signal?:AbortSignal})=>this.downloadRunReport(id,options),list:()=>this.call<Page<Run>>('runs.list'),get:(id:string)=>this.call<Run>('runs.get',{id}),create:(body:RunAdmission,idempotencyKey:string)=>this.call<Run>('runs.create',{body,idempotencyKey}),wait:(id:string,options?:{timeoutMs?:number;signal?:AbortSignal})=>this.waitRun(id,options),cancel:(id:string)=>this.call<Run>('runs.cancel',{id,body:{}}),frames:(id:string)=>this.call<Page>('runs.frames',{id}),report:(id:string,format:'json'|'junit'='json')=>this.call<JsonRecord|string>('runs.report',{id,query:{format}})};
}
