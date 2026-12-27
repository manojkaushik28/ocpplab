/** Sanitized envelope relationships only. No transport, persistence or authority. */
export const TRACE_IMPORT_LIMITS=Object.freeze({inputBytes:16*1024*1024,records:8192,compactFrameBytes:65536,lineBytes:66560,depth:24,nodes:2000000});
const ACTIONS=Object.freeze({
 'OCPP1.6J':['BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction'],
 'OCPP2.0.1':['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent','Reset','ChangeAvailability','GetVariables','SetVariables']
});
type Protocol=keyof typeof ACTIONS;
type Direction='StationToCSMS'|'CSMSToStation';
type Correlation='Call'|'Matched'|'Orphan'|'Duplicate';
export type TraceEvent=Readonly<{ordinal:number;line:number;connection:string;direction:Direction;rpc:string;kind:'Call'|'Result'|'Error';action:string|null;correlation:Correlation;observedAt:string|null;relativeMicros:string|null;payload:'Omitted';errorDescription:'Omitted'}>;
export type SanitizedTrace=Readonly<{format:'local-offline-trace-envelope@1';protocol:Protocol;coverage:'EnvelopeAndCorrelationOnly';payloadPolicy:'AllBodiesOmitted';validation:'WireSchemaNotValidated';clock:'DeclaredUnverifiedUTC';events:readonly TraceEvent[];connections:number;rpcAliases:number;timestampRegressions:number}>;
export class TraceImportFault extends Error{constructor(readonly code:string,readonly line:number){super(code);this.name='TraceImportFault';}}
const branded=new WeakSet<object>();
function fail(code:string,line:number):never{throw new TraceImportFault(code,line);}
function bytes(s:string,max:number,line:number):number{
 // Every UTF-16 code unit costs at least one UTF-8 byte, including pairs.
 // Reject this lower bound before scanning an already oversized string.
 if(s.length>max)fail('TRACE_SIZE_LIMIT',line);
 // ASCII has no surrogate ambiguity and its code-unit and byte lengths agree.
 // The runtime's regex scan avoids the per-character loop for ASCII text.
 if(!/[^\x00-\x7f]/.test(s))return s.length;
 let total=0;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);if(c>=0xd800&&c<=0xdbff){const next=s.charCodeAt(++i);if(!(next>=0xdc00&&next<=0xdfff))fail('TRACE_UNICODE_INVALID',line);total+=4;}else if(c>=0xdc00&&c<=0xdfff)fail('TRACE_UNICODE_INVALID',line);else total+=c<128?1:c<2048?2:3;if(total>max)fail('TRACE_SIZE_LIMIT',line);}return total;
}
function object(value:unknown,keys:readonly string[],line:number):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)fail('TRACE_OBJECT_REQUIRED',line);
 const actual=Reflect.ownKeys(value);if(actual.length!==keys.length||actual.some(k=>typeof k!=='string'||!keys.includes(k)))fail('TRACE_FIELDS_INVALID',line);
 return value as Record<string,unknown>;
}
function utc(value:unknown,line:number):{text:string;micros:bigint}|null{
 if(value===null)return null;if(typeof value!=='string')fail('TRACE_TIME_INVALID',line);
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?Z$/.exec(value);if(!m)fail('TRACE_TIME_INVALID',line);
 const [y,mo,day,h,mi,s]=m.slice(1,7).map(Number),d=new Date(0);d.setUTCFullYear(y,mo-1,day);d.setUTCHours(h,mi,s,0);
 if(d.getUTCFullYear()!==y||d.getUTCMonth()!==mo-1||d.getUTCDate()!==day||d.getUTCHours()!==h||d.getUTCMinutes()!==mi||d.getUTCSeconds()!==s)fail('TRACE_TIME_INVALID',line);
 return {text:value,micros:BigInt(d.getTime())*1000n+BigInt((m[7]??'').padEnd(6,'0')||'0')};
}
function identity(value:unknown,line:number):string{if(typeof value!=='string'||!value.length||value.length>128)fail('TRACE_ID_INVALID',line);bytes(value,512,line);return value;}
function parse(lineText:string,line:number):unknown{try{return JSON.parse(lineText);}catch{fail('TRACE_JSON_INVALID',line);}}
/** Original bodies and identity maps are transient and never returned. */
export function importTraceEnvelopes(input:unknown):SanitizedTrace{
 if(typeof input!=='string')fail('TRACE_TEXT_REQUIRED',0);bytes(input,TRACE_IMPORT_LIMITS.inputBytes,0);
 const text=input.charCodeAt(0)===0xfeff?input.slice(1):input,events:TraceEvent[]=[];
 const connections=new Map<string,string>(),pending=new Map<string,{rpc:string;action:string}>(),history=new Map<string,{rpc:string;action:string|null;called:boolean}>();
 const stack:{v:Record<string,unknown>;keys:string[];index:number;depth:number}[]=[];
 let protocol:Protocol|null=null,start=0,line=0,nodes=0,rpcCount=0,anchor:bigint|null=null,previous:bigint|null=null,regressions=0;
 while(start<text.length){line++;const newline=text.indexOf('\n',start),end=newline<0?text.length:newline,raw=text.slice(start,end);start=newline<0?text.length:newline+1;
  if(!raw.trim())fail('TRACE_EMPTY_LINE',line);bytes(raw,TRACE_IMPORT_LIMITS.lineBytes,line);const value=parse(raw,line);
  // Retain one traversal frame per container depth, rather than allocating one
  // object for every scalar child. Reverse key order matches the original LIFO
  // walk, including which malformed node reaches a rejection first.
  let current=value,depth=0;
  while(true){
   if(++nodes>TRACE_IMPORT_LIMITS.nodes||depth>TRACE_IMPORT_LIMITS.depth)fail('TRACE_STRUCTURE_LIMIT',line);
   if(typeof current==='number'&&!Number.isFinite(current))fail('TRACE_NUMBER_INVALID',line);
   if(typeof current==='string')bytes(current,TRACE_IMPORT_LIMITS.lineBytes,line);
   else if(current&&typeof current==='object'){
    const keys=Object.keys(current);
    if(keys.length){const v=current as Record<string,unknown>;stack.push({v,keys,index:keys.length-2,depth});current=v[keys[keys.length-1]];depth++;continue;}
   }
   while(stack.length&&stack[stack.length-1].index<0)stack.pop();
   if(!stack.length)break;
   const parent=stack[stack.length-1];current=parent.v[parent.keys[parent.index--]];depth=parent.depth+1;
  }
  if(protocol===null){const h=object(value,['format','protocol','clock'],line);if(h.format!=='evlab-ocpp-trace@1'||h.clock!=='DeclaredUnverifiedUTC'||h.protocol!=='OCPP1.6J'&&h.protocol!=='OCPP2.0.1')fail('TRACE_HEADER_INVALID',line);protocol=h.protocol;continue;}
  if(events.length>=TRACE_IMPORT_LIMITS.records)fail('TRACE_RECORD_LIMIT',line);const r=object(value,['connection','direction','observedAt','frame'],line),connectionId=identity(r.connection,line);
  if(r.direction!=='StationToCSMS'&&r.direction!=='CSMSToStation')fail('TRACE_DIRECTION_INVALID',line);const direction=r.direction;
  if(!connections.has(connectionId))connections.set(connectionId,'connection-'+(connections.size+1));const connection=connections.get(connectionId)!;
  const f=r.frame;if(!Array.isArray(f)||![2,3,4].includes(f[0])||f.length!==(f[0]===2?4:f[0]===3?3:5))fail('TRACE_ENVELOPE_INVALID',line);
  bytes(JSON.stringify(f),TRACE_IMPORT_LIMITS.compactFrameBytes,line);const id=identity(f[1],line),payload=f[f.length-1];if(!payload||typeof payload!=='object'||Array.isArray(payload))fail('TRACE_PAYLOAD_OBJECT_REQUIRED',line);
  const stamp=utc(r.observedAt,line);if(stamp){if(anchor===null)anchor=stamp.micros;if(previous!==null&&stamp.micros<previous)regressions++;previous=stamp.micros;}
  let rpc:string,action:string|null,correlation:Correlation;const requestDirection=f[0]===2?direction:direction==='StationToCSMS'?'CSMSToStation':'StationToCSMS',key=JSON.stringify([connection,requestDirection,id]);
  if(f[0]===2){const selected=(ACTIONS[protocol] as readonly string[]).find(name=>name===f[2]);if(selected===undefined)fail('TRACE_ACTION_OUTSIDE_SELECTED_SUBSET',line);if(pending.has(key))fail('TRACE_DUPLICATE_PENDING_ID',line);rpc='rpc-'+(++rpcCount);action=selected;correlation='Call';pending.set(key,{rpc,action});history.set(key,{rpc,action,called:true});}
  else {if(f[0]===4&&(typeof f[2]!=='string'||typeof f[3]!=='string'))fail('TRACE_ERROR_ENVELOPE_INVALID',line);const open=pending.get(key),prior=history.get(key);if(open){rpc=open.rpc;action=open.action;correlation='Matched';pending.delete(key);}else if(prior){rpc=prior.rpc;action=prior.action;correlation=prior.called?'Duplicate':'Orphan';}else{rpc='rpc-'+(++rpcCount);action=null;correlation='Orphan';history.set(key,{rpc,action,called:false});}}
  events.push(Object.freeze({ordinal:events.length+1,line,connection,direction,rpc,kind:f[0]===2?'Call':f[0]===3?'Result':'Error',action,correlation,observedAt:stamp?.text??null,relativeMicros:stamp&&anchor!==null?(stamp.micros-anchor).toString():null,payload:'Omitted',errorDescription:'Omitted'}));
 }
 if(protocol===null||events.length===0)fail('TRACE_NO_RECORDS',line);const result:SanitizedTrace=Object.freeze({format:'local-offline-trace-envelope@1',protocol,coverage:'EnvelopeAndCorrelationOnly',payloadPolicy:'AllBodiesOmitted',validation:'WireSchemaNotValidated',clock:'DeclaredUnverifiedUTC',events:Object.freeze(events),connections:connections.size,rpcAliases:rpcCount,timestampRegressions:regressions});branded.add(result);return result;
}
export type OfflineTraceState=Readonly<{format:'local-offline-envelope-state@1';consumed:number;calls:number;completed:number;failed:number;orphans:number;duplicates:number;pending:readonly string[];deviceEffect:'NotEvaluated';testGate:'NotEvaluated';network:'NoTransportAdapter'}>;
export function replayTraceEnvelopes(trace:SanitizedTrace,cursor?:number):OfflineTraceState{
 if(!trace||typeof trace!=='object'||!branded.has(trace))fail('TRACE_SANITIZED_INSTANCE_REQUIRED',0);const count=cursor===undefined?trace.events.length:cursor;if(!Number.isSafeInteger(count)||count<0||count>trace.events.length)fail('TRACE_CURSOR_INVALID',0);
 let calls=0,completed=0,failed=0,orphans=0,duplicates=0;const pending=new Set<string>();for(let i=0;i<count;i++){const e=trace.events[i];if(e.kind==='Call'){pending.add(e.rpc);calls++;}else if(e.correlation==='Matched'){if(!pending.delete(e.rpc))fail('TRACE_CORRELATION_INVARIANT',e.line);if(e.kind==='Error')failed++;else completed++;}else if(e.correlation==='Orphan')orphans++;else if(e.correlation==='Duplicate')duplicates++;}
 return Object.freeze({format:'local-offline-envelope-state@1',consumed:count,calls,completed,failed,orphans,duplicates,pending:Object.freeze([...pending]),deviceEffect:'NotEvaluated',testGate:'NotEvaluated',network:'NoTransportAdapter'});
}
export function canonicalTraceEnvelopes(trace:SanitizedTrace):string{if(!trace||typeof trace!=='object'||!branded.has(trace))fail('TRACE_SANITIZED_INSTANCE_REQUIRED',0);return JSON.stringify(trace);}

/** Reopen data only; a valid bundle is never an execution or workspace capability. */
export function decodeTraceEnvelopes(input:unknown):SanitizedTrace{
 if(typeof input!=='string')fail('TRACE_TEXT_REQUIRED',0);bytes(input,TRACE_IMPORT_LIMITS.inputBytes,0);
 const b=object(parse(input,0),['format','protocol','coverage','payloadPolicy','validation','clock','events','connections','rpcAliases','timestampRegressions'],0);
 if(b.format!=='local-offline-trace-envelope@1'||b.protocol!=='OCPP1.6J'&&b.protocol!=='OCPP2.0.1'||b.coverage!=='EnvelopeAndCorrelationOnly'||b.payloadPolicy!=='AllBodiesOmitted'||b.validation!=='WireSchemaNotValidated'||b.clock!=='DeclaredUnverifiedUTC')fail('TRACE_BUNDLE_HEADER_INVALID',0);
 if(!Array.isArray(b.events)||b.events.length<1||b.events.length>TRACE_IMPORT_LIMITS.records)fail('TRACE_BUNDLE_RECORD_LIMIT',0);
 const protocol=b.protocol,events:TraceEvent[]=[],connections=new Set<string>(),exchanges=new Map<string,{connection:string;direction:Direction;action:string|null;called:boolean;ended:boolean}>();
 let anchor:bigint|null=null,previous:bigint|null=null,regressions=0;
 for(let i=0;i<b.events.length;i++){
  const line=i+2,e=object(b.events[i],['ordinal','line','connection','direction','rpc','kind','action','correlation','observedAt','relativeMicros','payload','errorDescription'],line);
  if(e.ordinal!==i+1||e.line!==line||e.payload!=='Omitted'||e.errorDescription!=='Omitted')fail('TRACE_BUNDLE_EVENT_INVALID',line);
  if(typeof e.connection!=='string'||!/^connection-[1-9][0-9]*$/.test(e.connection)||typeof e.rpc!=='string'||!/^rpc-[1-9][0-9]*$/.test(e.rpc))fail('TRACE_BUNDLE_ALIAS_INVALID',line);
  if(!connections.has(e.connection)){if(e.connection!=='connection-'+(connections.size+1))fail('TRACE_BUNDLE_ALIAS_ORDER',line);connections.add(e.connection);}
  if(e.direction!=='StationToCSMS'&&e.direction!=='CSMSToStation')fail('TRACE_DIRECTION_INVALID',line);const direction=e.direction;
  if(e.kind!=='Call'&&e.kind!=='Result'&&e.kind!=='Error')fail('TRACE_BUNDLE_EVENT_INVALID',line);
  if(e.action!==null&&(typeof e.action!=='string'||!(ACTIONS[protocol] as readonly string[]).includes(e.action)))fail('TRACE_ACTION_OUTSIDE_SELECTED_SUBSET',line);
  const requestDirection=e.kind==='Call'?direction:direction==='StationToCSMS'?'CSMSToStation':'StationToCSMS',prior=exchanges.get(e.rpc);
  if(!prior){
   if(e.rpc!=='rpc-'+(exchanges.size+1))fail('TRACE_BUNDLE_ALIAS_ORDER',line);
   if(e.kind==='Call'?(e.correlation!=='Call'||e.action===null):(e.correlation!=='Orphan'||e.action!==null))fail('TRACE_BUNDLE_CORRELATION_INVALID',line);
   exchanges.set(e.rpc,{connection:e.connection,direction:requestDirection,action:e.action,called:e.kind==='Call',ended:false});
  }else{
   if(e.kind==='Call'||prior.connection!==e.connection||prior.direction!==requestDirection||prior.action!==e.action||e.correlation!==(prior.called?(prior.ended?'Duplicate':'Matched'):'Orphan'))fail('TRACE_BUNDLE_CORRELATION_INVALID',line);
   prior.ended=true;
  }
  const stamp=utc(e.observedAt,line);if(stamp){if(anchor===null)anchor=stamp.micros;if(previous!==null&&stamp.micros<previous)regressions++;previous=stamp.micros;}
  const relative=stamp&&anchor!==null?(stamp.micros-anchor).toString():null;if(e.relativeMicros!==relative)fail('TRACE_BUNDLE_CLOCK_INVALID',line);
  events.push(Object.freeze({ordinal:i+1,line,connection:e.connection,direction,rpc:e.rpc,kind:e.kind,action:e.action as string|null,correlation:e.correlation as Correlation,observedAt:stamp?.text??null,relativeMicros:relative,payload:'Omitted',errorDescription:'Omitted'}));
 }
 if(b.connections!==connections.size||b.rpcAliases!==exchanges.size||b.timestampRegressions!==regressions)fail('TRACE_BUNDLE_SUMMARY_INVALID',0);
 const result:SanitizedTrace=Object.freeze({format:'local-offline-trace-envelope@1',protocol,coverage:'EnvelopeAndCorrelationOnly',payloadPolicy:'AllBodiesOmitted',validation:'WireSchemaNotValidated',clock:'DeclaredUnverifiedUTC',events:Object.freeze(events),connections:connections.size,rpcAliases:exchanges.size,timestampRegressions:regressions});branded.add(result);return result;
}
