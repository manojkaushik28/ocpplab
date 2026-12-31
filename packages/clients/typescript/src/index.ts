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
export interface SessionMeasurementDownload {
 readonly sessionId:string;
 readonly workspaceId:string;
 readonly environmentId:string;
 readonly fileName:string;
 readonly mediaType:'application/json';
 readonly data:Uint8Array;
 readonly fromCapture:string|null;
 readonly toCapture:string|null;
 readonly returnedPoints:number;
 readonly availablePoints:number;
 readonly truncated:boolean;
}
export interface TraceImportRecord {
 readonly format:'local-offline-trace-record@1';readonly id:string;readonly workspaceId:string;readonly environmentId:string;readonly revision:number;
 readonly state:'Quarantined'|'Reviewed';readonly evidenceState:'Available'|'Expired'|'Deleted';readonly protocol:'OCPP1.6J'|'OCPP2.0.1';
 readonly createdBy:string;readonly createdAt:string;readonly expiresAt:string;readonly reviewedBy:string|null;readonly reviewedAt:string|null;readonly deletedAt:string|null;readonly expiredAt:string|null;
 readonly digest:string;readonly byteLength:number;readonly eventCount:number;readonly connections:number;readonly rpcAliases:number;readonly timestampRegressions:number;
 readonly coverage:'EnvelopeAndCorrelationOnly';readonly payloadPolicy:'AllBodiesOmitted';readonly validation:'WireSchemaNotValidated';readonly clock:'DeclaredUnverifiedUTC';readonly deviceEffect:'NotEvaluated';readonly testAcceptance:'NotEvaluated';
}
export interface TraceImportList {items:TraceImportRecord[];limit:200;truncated:boolean;}
export interface TraceImportDetail {record:TraceImportRecord;bundle:string;}
export interface TraceEnvelopeDownload {
 readonly importId:string;readonly workspaceId:string;readonly environmentId:string;readonly selectedRevision:number;readonly digest:string;
 readonly fileName:string;readonly mediaType:'application/json';readonly data:Uint8Array;
}
export type SessionTransactionState='Start failed'|'Start rejected'|'Start unconfirmed'|'Start acknowledged'|'Stop failed'|'Stop unconfirmed'|'Stop acknowledged'|'No retained stop acknowledgment';
export type SessionRunState='Queued'|'Running'|'Passed'|'Failed'|'TimedOut'|'Cancelled'|'InfrastructureError'|'Skipped';
export interface SessionHistoryQuery {stationId?:string;
 runId?:string;
 runState?:SessionRunState;
 transactionState?:SessionTransactionState;
 from?:string;
 to?:string;
 limit?:number;
 cursor?:string;
 }
export interface SessionSummary extends JsonRecord {id:string;
 startCapturedAt?:string;
 runId:string;
 stationId:string;
 state:SessionTransactionState;
 runState:SessionRunState;
 source:'Simulated';
 energyWh:number|null;
 startAcknowledged:boolean;
 stopAcknowledged:boolean;
 captureIntegrity:string;
 }
export interface SessionHistoryPage extends Page<SessionSummary>{revision:'local-session-history@1';
 scope:{workspaceId:string;
 environmentId:string};
 source:'Simulated';
 physicalSessions:false;
 query:SessionHistoryQuery;
 matchedCount:number;
 returnedCount:number;
 denominator:{matched:number;
 loaded:number;
 scope:string;
 clock:string;
 paging:string};
 }
export interface SessionMeasurementPoint {ordinal:number;
 kind:'Start'|'Meter'|'Stop';
 capturedAt:string|null;
 acknowledgedAt:string|null;
 payloadTimestamp:string|null;
 requestSequence:string;
 responseSequence:string|null;
 energyRegisterWh:number|null;
 deliveredEnergyWh:number|null;
 powerW:number|null;
 energyStatus:'Gap'|'Acknowledged';
 powerStatus:'Unknown'|'Acknowledged';
 energyReason:string;
 powerReason:string;
 sourceEnergyUnits:string[];
 sourcePowerUnits:string[];
 epoch:string;
 }
export interface SessionHistoryDetail extends JsonRecord {id:string;
 summary:SessionSummary;
 measurements:{revision?:string;
 points:SessionMeasurementPoint[];
 truncated:boolean;
 units:{energy:'Wh';
 power:'W'};
 clock:string;
 gapPolicy:string;
 pricing:{state:'Unavailable';
 cost:null;
 currency:null;
 meaning:string}};
 range:{from:string|null;
 to:string|null;
 availablePoints:number;
 returnedPoints:number;
 clock:string;
 meaning:string};
 }
export interface RequestOptions { id?:string;body?:unknown;query?:Record<string,string|number|boolean>;headers?:Record<string,string>;idempotencyKey?:string;signal?:AbortSignal; }
export class LabError extends Error {
 constructor(public code:string,message:string,public status=0,public fieldErrors:Record<string,string>={},public requestId='',public retryable=false){super(message);}
}
function checkRequestSignal(signal?:AbortSignal):void {if(signal?.aborted)throw new LabError('ABORTED','Client request stopped; no server cancellation was requested. A mutation may have committed.');}
// The API accepts UTC Z through milliseconds and normalizes with toISOString().
function canonicalSessionRange(input:string|undefined):string|null {
 if(input===undefined||input==='')return null;
 const date=new Date(input);
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(input)||
  !Number.isFinite(date.getTime())||date.toISOString().slice(0,19)!==input.slice(0,19)) {
  throw new LabError('INVALID_RESPONSE','Session selected range cannot be matched.');
 }
 return date.toISOString();
}
const TRACE_POLICIES={coverage:'EnvelopeAndCorrelationOnly',payloadPolicy:'AllBodiesOmitted',validation:'WireSchemaNotValidated',clock:'DeclaredUnverifiedUTC'}as const;
const TRACE_ACTIONS={
 'OCPP1.6J':['BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction'],
 'OCPP2.0.1':['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent','Reset','ChangeAvailability','GetVariables','SetVariables']
};
const TRACE_EVENT_KEYS=['ordinal','line','connection','direction','rpc','kind','action','correlation','observedAt','relativeMicros','payload','errorDescription'];
const TRACE_RECORD_KEYS=['format','id','workspaceId','environmentId','revision','state','evidenceState','protocol','createdBy','createdAt','expiresAt','reviewedBy','reviewedAt','deletedAt','expiredAt','digest','byteLength','eventCount','connections','rpcAliases','timestampRegressions',...Object.keys(TRACE_POLICIES),'deviceEffect','testAcceptance'];
const TRACE_ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function traceInvalid():never {throw new LabError('INVALID_RESPONSE','Retained sanitized trace identity, shape or integrity did not match.');}
function traceExact(value:unknown,keys:string[]):asserts value is Record<string,any> {
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||Object.keys(value).some(key=>!keys.includes(key)))traceInvalid();
}
function traceInteger(value:unknown,minimum:number,maximum:number):boolean {return typeof value==='number'&&Number.isSafeInteger(value)&&value>=minimum&&value<=maximum;}
function checkedTraceRecord(value:unknown,workspace:string,environment:string):TraceImportRecord {
 traceExact(value,TRACE_RECORD_KEYS);
 if(value.format!=='local-offline-trace-record@1'||typeof value.id!=='string'||TRACE_ID.exec(value.id)?.[0]!==value.id||
  value.workspaceId!==workspace||value.environmentId!==environment||!traceInteger(value.revision,1,2147483647)||
  !['Quarantined','Reviewed'].includes(value.state)||!['Available','Expired','Deleted'].includes(value.evidenceState)||
  !Object.hasOwn(TRACE_ACTIONS,value.protocol)||typeof value.digest!=='string'||/^[a-f0-9]{64}$/.exec(value.digest)?.[0]!==value.digest)traceInvalid();
 for(const[key,expected]of Object.entries({...TRACE_POLICIES,deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated'}))if(value[key]!==expected)traceInvalid();
 for(const key of ['createdBy','createdAt','expiresAt'])if(typeof value[key]!=='string'||!value[key].length||value[key].length>128)traceInvalid();
 for(const key of ['reviewedBy','reviewedAt','deletedAt','expiredAt'])if(value[key]!==null&&(typeof value[key]!=='string'||!value[key].length||value[key].length>128))traceInvalid();
 for(const[key,min,max]of [['byteLength',1,16777216],['eventCount',1,8192],['connections',1,8192],['rpcAliases',1,8192],['timestampRegressions',0,8191]]as const)if(!traceInteger(value[key],min,max))traceInvalid();
 return value as unknown as TraceImportRecord;
}
async function checkedTraceEnvelope(value:unknown,record:TraceImportRecord,signal?:AbortSignal):Promise<Uint8Array> {
 traceExact(value,['format','protocol',...Object.keys(TRACE_POLICIES),'events','connections','rpcAliases','timestampRegressions']);
 if(value.format!=='local-offline-trace-envelope@1'||value.protocol!==record.protocol)traceInvalid();
 for(const[key,expected]of Object.entries(TRACE_POLICIES))if(value[key]!==expected)traceInvalid();
 if(!Array.isArray(value.events)||value.events.length<1||value.events.length>8192||value.events.length!==record.eventCount)traceInvalid();
 const connections=new Set<string>(),rpcs=new Set<string>(),events:Record<string,unknown>[]=[];
 for(const[index,event]of value.events.entries()) {
  traceExact(event,TRACE_EVENT_KEYS);
  if(event.ordinal!==index+1||event.line!==index+2||!['StationToCSMS','CSMSToStation'].includes(event.direction)||
   !['Call','Result','Error'].includes(event.kind)||!['Call','Matched','Orphan','Duplicate'].includes(event.correlation)||
   event.action!==null&&!TRACE_ACTIONS[record.protocol].includes(event.action)||event.payload!=='Omitted'||event.errorDescription!=='Omitted')traceInvalid();
  for(const[key,prefix,seen]of [['connection','connection',connections],['rpc','rpc',rpcs]]as const) {
   const alias=event[key];const matched=typeof alias==='string'?new RegExp('^'+prefix+'-[1-9][0-9]{0,3}$').exec(alias):null;
   if(!matched||matched[0]!==alias||Number(alias.split('-')[1])>8192)traceInvalid();seen.add(alias);
  }
  if(event.observedAt!==null&&(typeof event.observedAt!=='string'||/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?Z$/.exec(event.observedAt)?.[0]!==event.observedAt))traceInvalid();
  if(event.relativeMicros!==null&&(typeof event.relativeMicros!=='string'||event.relativeMicros.length>32||/^-?(?:0|[1-9][0-9]*)$/.exec(event.relativeMicros)?.[0]!==event.relativeMicros))traceInvalid();
  events.push(Object.fromEntries(TRACE_EVENT_KEYS.map(key=>[key,event[key]])));
 }
 if(value.connections!==connections.size||value.rpcAliases!==rpcs.size)traceInvalid();
 for(const key of ['connections','rpcAliases','timestampRegressions']as const)if(value[key]!==record[key])traceInvalid();
 const canonical={format:value.format,protocol:value.protocol,...TRACE_POLICIES,events,connections:value.connections,rpcAliases:value.rpcAliases,timestampRegressions:value.timestampRegressions};
 const data=new TextEncoder().encode(JSON.stringify(canonical));
 if(data.length!==record.byteLength)traceInvalid();
 if(!globalThis.crypto?.subtle)throw new LabError('CLIENT_CONFIG','SHA-256 verification is unavailable; sanitized data was not returned.');
 checkRequestSignal(signal);
 const digest=new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',data));
 checkRequestSignal(signal);
 if(Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('')!==record.digest)traceInvalid();
 return data;
}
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
 private async request<T>(operationId:OperationId,options:RequestOptions,downloadReport=false,downloadMeasurements=false):Promise<T> {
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
  let text:string;try{text=new TextDecoder('utf-8',{fatal:downloadReport||downloadMeasurements}).decode(all);}catch{throw new LabError('INVALID_RESPONSE',downloadMeasurements?'Unreadable UTF-8 session export response.':'Unreadable UTF-8 report response.',response.status);}
  let value:any;try{value=JSON.parse(text);}catch{if(response.ok && op.id==='runs.report' && options.query?.format==='junit')return text as T;throw new LabError('INVALID_RESPONSE','Server returned an unreadable response.',response.status);}
  if(!response.ok){const e=value.error || {};throw new LabError(e.code || 'API_ERROR',e.message || 'Request rejected.',response.status,e.fieldErrors,e.requestId,e.retryable);}
  if(downloadMeasurements)return {data:all.slice(),value}as T;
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
 private sessionContext():string {
  return JSON.stringify([this.baseUrl,this.config.workspaceId,this.config.environmentId]);
 }
 private checkSession(value:any,context:string):void {
  if(context!==this.sessionContext()) {
   throw new LabError('CLIENT_CONTEXT_CHANGED','Session scope changed; start a separate query explicitly.');
  }
  const valid=value && typeof value==='object' && !Array.isArray(value) &&
   value.revision==='local-session-history@1' && value.source==='Simulated' &&
   value.physicalSessions===false && value.scope?.workspaceId===this.config.workspaceId &&
   value.scope?.environmentId===this.config.environmentId;
  if(!valid)throw new LabError('INVALID_RESPONSE','Session response scope or revision did not match.');
 }
 async sessionHistoryList(query:SessionHistoryQuery={},signal?:AbortSignal):Promise<SessionHistoryPage> {
  const original={...query},context=this.sessionContext();
  const op=OPERATIONS.find(op=>op.id==='sessionhistory.list')as any;
  for(const field of ['transactionState','runState']as const) {
   if(original[field]!==undefined && !op.querySchema.properties[field].enum.includes(original[field])) {
    throw new LabError('VALIDATION_FAILED','Use an exact released session filter.');
   }
  }
  if(original.limit!==undefined && (!Number.isInteger(original.limit)||original.limit<1||original.limit>200)) {
   throw new LabError('VALIDATION_FAILED','Use a session page limit from 1 to 200.');
  }
  const value=await this.call<SessionHistoryPage>('sessionhistory.list',{
   query:original as Record<string,string|number>,signal
  });
  this.checkSession(value,context);
  const object=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const validPage=object(value.query) && object(value.denominator) && Array.isArray(value.items) &&
   Number.isSafeInteger(value.matchedCount) && value.matchedCount>=0 &&
   Number.isSafeInteger(value.returnedCount) && value.returnedCount===value.items.length &&
   value.matchedCount>=value.returnedCount && value.items.length<=(original.limit??25) &&
   (value.nextCursor===null||value.items.length>0) && value.denominator.matched===value.matchedCount &&
   value.denominator.loaded===value.returnedCount && (value.nextCursor===null ||
    typeof value.nextCursor==='string'&&value.nextCursor.length>0&&value.nextCursor.length<=64);
  if(!validPage)throw new LabError('INVALID_RESPONSE','Session page query, counts or cursor are unavailable.');
  for(const field of ['transactionState','runState','stationId','runId','limit']as const) {
   if(original[field]!==undefined && value.query[field]!==original[field]) {
    throw new LabError('INVALID_RESPONSE','Session filter response changed.');
   }
  }
  const selectedBounds:{from?:string|null;to?:string|null}={};
  if(original.from!==undefined||original.to!==undefined) {
   for(const field of ['from','to']as const) {
    selectedBounds[field]=canonicalSessionRange(original[field]);
    // Lists echo empty bounds as '', unlike detail range nulls.
    if(value.query[field]!== (selectedBounds[field]??'')) {
     throw new LabError('INVALID_RESPONSE','Session list capture range changed.');
    }
   }
  }
  const rowFilters=[['transactionState','state'],['runState','runState'],['stationId','stationId'],['runId','runId']]as const;
  for(const item of value.items) {
   if(!object(item)||item.source!=='Simulated'||typeof item.id!=='string') {
    throw new LabError('INVALID_RESPONSE','Session item identity/source is unavailable.');
   }
   if(selectedBounds.from||selectedBounds.to) {
    const captured=canonicalSessionRange(item.startCapturedAt);
    if(captured===null||(selectedBounds.from&&captured<selectedBounds.from)||
     (selectedBounds.to&&captured>selectedBounds.to)) {
     throw new LabError('INVALID_RESPONSE','Session item start-capture range changed.');
    }
   }
   for(const [filter,field]of rowFilters) {
    if(original[filter]!==undefined && original[filter]!=='' && item[field]!==original[filter]) {
     throw new LabError('INVALID_RESPONSE','Session item/filter binding changed.');
    }
   }
  }
  return value;
 }
 sessionHistoryPages(query:SessionHistoryQuery={},signal?:AbortSignal):AsyncGenerator<SessionHistoryPage> {
  const original={...query},context=this.sessionContext(),client=this;
  return(async function*(){
   // A resumed cursor already belongs to this chain; never refetch it.
   const seen=new Set<string>(original.cursor?[original.cursor]:[]);
   while(true) {
    if(context!==client.sessionContext()) {
     throw new LabError('CLIENT_CONTEXT_CHANGED','Session scope changed; start a separate query explicitly.');
    }
    const page=await client.sessionHistoryList(original,signal),next=page.nextCursor;
    if(next&&seen.has(next))throw new LabError('CURSOR_LOOP','Server repeated a session cursor.');
    if(next)seen.add(next);
    yield page;
    if(!next)return;
    original.cursor=next;
   }
  })();
 }
 async sessionHistoryGet(id:string,range:{from?:string;to?:string}={},signal?:AbortSignal):Promise<SessionHistoryDetail> {
  const selected={...range},context=this.sessionContext();
  const value=await this.call<SessionHistoryDetail>('sessionhistory.get',{id,query:selected,signal});
  return this.checkedSessionDetail(value,id,selected,context);
 }
 private checkedSessionDetail(value:SessionHistoryDetail,id:string,selected:{from?:string;to?:string},context:string):SessionHistoryDetail {
  this.checkSession(value,context);
  const object=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const validDetail=object(value.summary) && value.id===id && value.summary.id===id &&
   value.summary.source==='Simulated' && object(value.measurements) &&
   Array.isArray(value.measurements.points) && value.measurements.points.length<=2048 &&
   object(value.range) && value.range.returnedPoints===value.measurements.points.length;
  if(!validDetail)throw new LabError('INVALID_RESPONSE','Original session detail identity/source or points changed.');
  for(const name of ['from','to']as const) {
   if(value.range[name]!==canonicalSessionRange(selected[name])) {
    throw new LabError('INVALID_RESPONSE','Session returned range changed.');
   }
  }
  return value;
 }
 async downloadSessionMeasurements(id:string,range:{from?:string;to?:string}={},signal?:AbortSignal):Promise<SessionMeasurementDownload> {
  if(typeof id!=='string'||/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.exec(id)?.[0]!==id) {
   throw new LabError('VALIDATION_FAILED','A valid original session ID is required.');
  }
  if(!range||typeof range!=='object'||Array.isArray(range)||Object.keys(range).some(key=>!['from','to'].includes(key))) {
   throw new LabError('VALIDATION_FAILED','Export accepts only the measurement range.');
  }
  const selected:{from?:string;to?:string}={};
  for(const key of ['from','to']as const)if(range[key]!==undefined)selected[key]=range[key];
  const context=this.sessionContext();
  const scope={workspaceId:this.config.workspaceId,environmentId:this.config.environmentId};
  const bounds:Record<string,string|null>={};
  for(const key of ['from','to']as const) {
   const input=selected[key];
   if(input===undefined||input===''){bounds[key]=null;continue;}
   if(typeof input!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(input)) {
    throw new LabError('VALIDATION_FAILED','Use valid UTC capture range boundaries.');
   }
   const date=new Date(input);
   if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,19)!==input.slice(0,19)) {
    throw new LabError('VALIDATION_FAILED','Use valid UTC capture range boundaries.');
   }
   bounds[key]=date.toISOString();
  }
  if(bounds.from!==null&&bounds.to!==null&&bounds.from>bounds.to) {
   throw new LabError('VALIDATION_FAILED','Use an ordered UTC capture range.');
  }
  const {data,value}=await this.request<{data:Uint8Array;value:SessionHistoryDetail}>(
   'sessionhistory.export',{id,query:selected,signal},false,true);
  this.checkedSessionDetail(value,id,selected,context);
  const measurements=value.measurements,returned=value.range.returnedPoints,available=value.range.availablePoints;
  if(measurements.revision!=='local-session-measurements@1'||
   measurements.units?.energy!=='Wh'||measurements.units?.power!=='W'||Object.keys(measurements.units).length!==2||
   typeof measurements.truncated!=='boolean'||!Number.isInteger(available)||available<returned||available>2048) {
   throw new LabError('INVALID_RESPONSE','Session export measurement metadata is unavailable.');
  }
  return Object.freeze({sessionId:id,...scope,fileName:'session-'+id+'-measurements.json',mediaType:'application/json' as const,
   data,fromCapture:value.range.from,toCapture:value.range.to,returnedPoints:returned,availablePoints:available,truncated:measurements.truncated});
 }
 readonly sessionHistory={
  list:(query:SessionHistoryQuery={},signal?:AbortSignal)=>this.sessionHistoryList(query,signal),
  pages:(query:SessionHistoryQuery={},signal?:AbortSignal)=>this.sessionHistoryPages(query,signal),
  get:(id:string,range:{from?:string;to?:string}={},signal?:AbortSignal)=>this.sessionHistoryGet(id,range,signal),
  downloadMeasurements:(id:string,range:{from?:string;to?:string}={},signal?:AbortSignal)=>this.downloadSessionMeasurements(id,range,signal)
 };
 private checkTraceContext(context:string):void {
  if(context!==this.sessionContext())throw new LabError('CLIENT_CONTEXT_CHANGED','Trace scope changed; begin a separate explicit read.');
 }
 async traceImportsList(signal?:AbortSignal):Promise<TraceImportList> {
  const context=this.sessionContext();const value=await this.call<TraceImportList>('traceImports.list',{signal});this.checkTraceContext(context);
  traceExact(value,['items','limit','truncated']);
  if(value.limit!==200||typeof value.truncated!=='boolean'||!Array.isArray(value.items)||value.items.length>200||value.truncated&&value.items.length!==200)traceInvalid();
  const ids=new Set<string>();
  for(const item of value.items){const record=checkedTraceRecord(item,this.config.workspaceId,this.config.environmentId);if(ids.has(record.id))traceInvalid();ids.add(record.id);}
  return value;
 }
 async traceImportsGet(id:string,signal?:AbortSignal):Promise<TraceImportDetail> {
  if(typeof id!=='string'||TRACE_ID.exec(id)?.[0]!==id)throw new LabError('VALIDATION_FAILED','Use an original retained import ID.');
  const context=this.sessionContext();const value=await this.call<TraceImportDetail>('traceImports.get',{id,signal});this.checkTraceContext(context);
  traceExact(value,['record','bundle']);const record=checkedTraceRecord(value.record,this.config.workspaceId,this.config.environmentId);
  if(record.id!==id||record.evidenceState!=='Available'||typeof value.bundle!=='string'||value.bundle.length>16777216)traceInvalid();
  let decoded:unknown;try{decoded=JSON.parse(value.bundle);}catch{traceInvalid();}
  const data=await checkedTraceEnvelope(decoded,record,signal);this.checkTraceContext(context);
  if(new TextDecoder().decode(data)!==value.bundle)traceInvalid();return value;
 }
 async downloadTraceEnvelope(record:TraceImportRecord,signal?:AbortSignal):Promise<TraceEnvelopeDownload> {
  const context=this.sessionContext();const selected=checkedTraceRecord({...record},this.config.workspaceId,this.config.environmentId);
  if(selected.state!=='Reviewed'||selected.evidenceState!=='Available')throw new LabError('VALIDATION_FAILED','Select an available reviewed record; metadata never grants export access.');
  const value=await this.call('traceImports.export',{id:selected.id,signal});this.checkTraceContext(context);
  const data=await checkedTraceEnvelope(value,selected,signal);this.checkTraceContext(context);
  return Object.freeze({importId:selected.id,workspaceId:selected.workspaceId,environmentId:selected.environmentId,selectedRevision:selected.revision,digest:selected.digest,fileName:'sanitized-trace-'+selected.id+'.json',mediaType:'application/json' as const,data});
 }
 readonly traceImports={list:(signal?:AbortSignal)=>this.traceImportsList(signal),get:(id:string,signal?:AbortSignal)=>this.traceImportsGet(id,signal),download:(record:TraceImportRecord,signal?:AbortSignal)=>this.downloadTraceEnvelope(record,signal)};
 readonly stations={list:(query:Record<string,string|number>={},signal?:AbortSignal)=>this.call<Page<Station>>('stations.list',{query,signal}),get:(id:string)=>this.call<Station>('stations.get',{id}),create:(body:{identity:string;modelRevisionId:string;targetRevisionId:string},idempotencyKey:string)=>this.call<Station>('stations.create',{body,idempotencyKey})};
 readonly suites={list:()=>this.call<Page>('suites.list'),create:(body:JsonRecord,idempotencyKey:string)=>this.call('suites.create',{body,idempotencyKey})};
 readonly runs={downloadReport:(id:string,options?:{signal?:AbortSignal})=>this.downloadRunReport(id,options),list:()=>this.call<Page<Run>>('runs.list'),get:(id:string)=>this.call<Run>('runs.get',{id}),create:(body:RunAdmission,idempotencyKey:string)=>this.call<Run>('runs.create',{body,idempotencyKey}),wait:(id:string,options?:{timeoutMs?:number;signal?:AbortSignal})=>this.waitRun(id,options),cancel:(id:string)=>this.call<Run>('runs.cancel',{id,body:{}}),frames:(id:string)=>this.call<Page>('runs.frames',{id}),report:(id:string,format:'json'|'junit'='json')=>this.call<JsonRecord|string>('runs.report',{id,query:{format}})};
}
