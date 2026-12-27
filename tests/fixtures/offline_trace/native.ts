import {importTraceEnvelopes,decodeTraceEnvelopes,canonicalTraceEnvelopes,replayTraceEnvelopes,TraceImportFault,TRACE_IMPORT_LIMITS} from '../../../packages/contracts/imported_trace';
let checks=0;function need(ok:boolean){if(!ok)throw Error('OFFLINE_LEAF_CHECK_FAILED');}function check(body:()=>void){console.log(JSON.stringify({case:checks+1,stage:'Start'}));body();checks++;console.log(JSON.stringify({case:checks,stage:'Passed'}));}function reject(body:()=>void,code:string){let matched=false;try{body();}catch(e){matched=e instanceof TraceImportFault&&e.code===code;}need(matched);}
const h={format:'evlab-ocpp-trace@1',protocol:'OCPP1.6J',clock:'DeclaredUnverifiedUTC'};function rec(frame:unknown,direction='StationToCSMS',observedAt:string|null='2026-12-27T00:00:00.000002Z'){return{connection:'private-host',direction,observedAt,frame};}function raw(rows:unknown[]){return[h,...rows].map(x=>JSON.stringify(x)).join('\n');}const text=raw([rec([2,'private-id','Heartbeat',{password:'private-token'}]),rec([3,'private-id',{}],'CSMSToStation')]);
function main(){if(process.argv.length!==3||process.argv[2]!=='controlled-offline-envelopes-v1'){console.log(JSON.stringify({status:'Denied',code:'EXPLICIT_OFFLINE_LEAF_REQUIRED',checks:0}));process.exitCode=64;return;}
check(()=>{const s=importTraceEnvelopes(text);need(s.events.length===2&&s.events[1].correlation==='Matched'&&replayTraceEnvelopes(s).completed===1);});
check(()=>{const s=canonicalTraceEnvelopes(importTraceEnvelopes(text));need(!s.includes('private-host')&&!s.includes('private-id')&&!s.includes('private-token'));});
check(()=>{const s=importTraceEnvelopes(raw([rec([2,'x','Heartbeat',{}]),rec([2,'x','Heartbeat',{}],'CSMSToStation'),rec([3,'x',{}],'StationToCSMS'),rec([3,'x',{}],'CSMSToStation')]));need(replayTraceEnvelopes(s).completed===2&&s.events[0].rpc!==s.events[1].rpc);});
check(()=>{const s=importTraceEnvelopes(raw([rec([2,'x','Heartbeat',{}]),rec([3,'x',{}],'CSMSToStation'),rec([2,'x','Heartbeat',{}])]));need(s.events[0].rpc!==s.events[2].rpc&&replayTraceEnvelopes(s).pending.length===1);});
check(()=>{const s=importTraceEnvelopes(raw([rec([2,'x','Heartbeat',{}]),rec([4,'x','InternalError','private-error',{}],'CSMSToStation')]));need(replayTraceEnvelopes(s).failed===1&&!canonicalTraceEnvelopes(s).includes('private-error'));});
check(()=>{const s=importTraceEnvelopes(raw([rec([3,'x',{}],'CSMSToStation',null)]));need(s.events[0].relativeMicros===null&&replayTraceEnvelopes(s).orphans===1);});
check(()=>{const s=importTraceEnvelopes(raw([rec([2,'x','Heartbeat',{}]),rec([3,'x',{}],'CSMSToStation','2026-12-27T00:00:00.000001Z')]));need(s.events[1].relativeMicros==='-1'&&s.timestampRegressions===1);});
check(()=>reject(()=>importTraceEnvelopes(raw([rec([2,'x','Heartbeat',{}]),rec([2,'x','Heartbeat',{}])])),'TRACE_DUPLICATE_PENDING_ID'));
check(()=>reject(()=>importTraceEnvelopes('secret bad json'),'TRACE_JSON_INVALID'));
check(()=>{const s=importTraceEnvelopes(text),t=canonicalTraceEnvelopes(s),d=decodeTraceEnvelopes(t);need(canonicalTraceEnvelopes(d)===t&&JSON.stringify(replayTraceEnvelopes(d))===JSON.stringify(replayTraceEnvelopes(s)));});
check(()=>{const b=JSON.parse(canonicalTraceEnvelopes(importTraceEnvelopes(text)));b.connections=5;reject(()=>decodeTraceEnvelopes(JSON.stringify(b)),'TRACE_BUNDLE_SUMMARY_INVALID');});
check(()=>{const b=JSON.parse(canonicalTraceEnvelopes(importTraceEnvelopes(text)));b.events[0].payload={secret:'bad'};reject(()=>decodeTraceEnvelopes(JSON.stringify(b)),'TRACE_BUNDLE_EVENT_INVALID');});
check(()=>{const b=JSON.parse(canonicalTraceEnvelopes(importTraceEnvelopes(text)));reject(()=>replayTraceEnvelopes(b),'TRACE_SANITIZED_INSTANCE_REQUIRED');});
check(()=>reject(()=>replayTraceEnvelopes(importTraceEnvelopes(text),3),'TRACE_CURSOR_INVALID'));
check(()=>reject(()=>importTraceEnvelopes(String.fromCharCode(0xd800)),'TRACE_UNICODE_INVALID'));
check(()=>reject(()=>importTraceEnvelopes(raw([rec([2,'x','FetchArbitraryURL',{}])])),'TRACE_ACTION_OUTSIDE_SELECTED_SUBSET'));
check(()=>{const s=importTraceEnvelopes(text),a=JSON.stringify(replayTraceEnvelopes(s));need(JSON.stringify(replayTraceEnvelopes(s,0)).includes('"consumed":0')&&a===JSON.stringify(replayTraceEnvelopes(s)));});
// Native hostile-input checks exercise the same canonical parser and decoder,
// including complete rejection at every technical ceiling (never truncation).
check(()=>reject(()=>importTraceEnvelopes('x'.repeat(TRACE_IMPORT_LIMITS.inputBytes+1)),'TRACE_SIZE_LIMIT'));
check(()=>reject(()=>importTraceEnvelopes(raw(Array.from({length:TRACE_IMPORT_LIMITS.records+1},(_,i)=>rec([2,String(i),'Heartbeat',{}])))),'TRACE_RECORD_LIMIT'));
check(()=>{let nested:unknown={};for(let i=0;i<30;i++)nested={next:nested};reject(()=>importTraceEnvelopes(raw([rec([2,'x','Heartbeat',nested])])),'TRACE_STRUCTURE_LIMIT');});
check(()=>reject(()=>importTraceEnvelopes(raw([rec([2,'x','Heartbeat',{secret:'x'.repeat(TRACE_IMPORT_LIMITS.lineBytes)}])])),'TRACE_SIZE_LIMIT'));
check(()=>reject(()=>importTraceEnvelopes(raw([rec([2,'x','Heartbeat',{secret:'é'.repeat(32768)}])])),'TRACE_SIZE_LIMIT'));
check(()=>{const payload={samples:Array(30000).fill(0)},input=raw(Array.from({length:67},(_,i)=>rec([2,String(i),'Heartbeat',payload])));console.log(JSON.stringify({case:23,stage:'InputPrepared'}));reject(()=>importTraceEnvelopes(input),'TRACE_STRUCTURE_LIMIT');});
check(()=>reject(()=>decodeTraceEnvelopes('x'.repeat(TRACE_IMPORT_LIMITS.inputBytes+1)),'TRACE_SIZE_LIMIT'));
check(()=>reject(()=>decodeTraceEnvelopes(String.fromCharCode(0xd800)),'TRACE_UNICODE_INVALID'));
check(()=>reject(()=>decodeTraceEnvelopes('private bad json'),'TRACE_JSON_INVALID'));
check(()=>reject(()=>importTraceEnvelopes(''),'TRACE_NO_RECORDS'));
check(()=>reject(()=>importTraceEnvelopes(JSON.stringify(h)),'TRACE_NO_RECORDS'));
check(()=>reject(()=>importTraceEnvelopes(raw([{...rec([2,'x','Heartbeat',{}]),endpoint:'private-endpoint'}])),'TRACE_FIELDS_INVALID'));
check(()=>reject(()=>importTraceEnvelopes(raw([rec([2,'x','Heartbeat',{}],'private-direction')])),'TRACE_DIRECTION_INVALID'));
check(()=>reject(()=>importTraceEnvelopes(raw([rec([2,'','Heartbeat',{}])])),'TRACE_ID_INVALID'));
check(()=>reject(()=>importTraceEnvelopes(raw([rec([2,'x'.repeat(129),'Heartbeat',{}])])),'TRACE_ID_INVALID'));
check(()=>reject(()=>importTraceEnvelopes(raw([rec([2,'x','Heartbeat',[]])])),'TRACE_PAYLOAD_OBJECT_REQUIRED'));
check(()=>reject(()=>importTraceEnvelopes(raw([rec([4,'x',{},'private',{}])])),'TRACE_ERROR_ENVELOPE_INVALID'));
check(()=>reject(()=>importTraceEnvelopes(raw([rec([7,'x',{}])])),'TRACE_ENVELOPE_INVALID'));
for(const time of ['2025-02-29T00:00:00Z','2026-01-01T24:00:00Z','2026-01-01T00:00:60Z','2026-01-01T00:00:00+01:00','2026-01-01T00:00:00.1234567Z'])check(()=>reject(()=>importTraceEnvelopes(raw([rec([2,'x','Heartbeat',{}],'StationToCSMS',time)])),'TRACE_TIME_INVALID'));
for(const time of ['2000-02-29T00:00:00Z','0000-01-01T00:00:00.000001Z','9999-12-31T23:59:59.999999Z'])check(()=>{const s=importTraceEnvelopes(raw([rec([2,'x','Heartbeat',{}],'StationToCSMS',time)]));need(s.events[0].relativeMicros==='0'&&canonicalTraceEnvelopes(decodeTraceEnvelopes(canonicalTraceEnvelopes(s)))===canonicalTraceEnvelopes(s));});
check(()=>{const s=importTraceEnvelopes('\ufeff'+raw([rec([2,'x','Heartbeat',{}])]).replaceAll('\n','\r\n'));need(s.events.length===1);});
for(const cursor of [-1,NaN,Infinity,.5])check(()=>reject(()=>replayTraceEnvelopes(importTraceEnvelopes(text),cursor),'TRACE_CURSOR_INVALID'));
check(()=>{const b=JSON.parse(canonicalTraceEnvelopes(importTraceEnvelopes(text)));b.events[1].direction='StationToCSMS';reject(()=>decodeTraceEnvelopes(JSON.stringify(b)),'TRACE_BUNDLE_CORRELATION_INVALID');});
check(()=>{const b=JSON.parse(canonicalTraceEnvelopes(importTraceEnvelopes(text)));b.events[0].rpc='private-rpc';reject(()=>decodeTraceEnvelopes(JSON.stringify(b)),'TRACE_BUNDLE_ALIAS_INVALID');});
check(()=>{const b=JSON.parse(canonicalTraceEnvelopes(importTraceEnvelopes(text)));b.events[0].relativeMicros='1';reject(()=>decodeTraceEnvelopes(JSON.stringify(b)),'TRACE_BUNDLE_CLOCK_INVALID');});
check(()=>{const b=JSON.parse(canonicalTraceEnvelopes(importTraceEnvelopes(text)));b.endpoint='private-endpoint';reject(()=>decodeTraceEnvelopes(JSON.stringify(b)),'TRACE_FIELDS_INVALID');});
check(()=>{const b=JSON.parse(canonicalTraceEnvelopes(importTraceEnvelopes(text)));b.events=[];reject(()=>decodeTraceEnvelopes(JSON.stringify(b)),'TRACE_BUNDLE_RECORD_LIMIT');});
console.log(JSON.stringify({status:'Passed',checks,scope:'ControlledOfflineEnvelopeLeaf',transport:'NoAdapter',protocolPayloadValidation:'NotEvaluated',deviceEffect:'NotEvaluated',testGate:'NotEvaluated'}));}
try{main();}catch{console.log(JSON.stringify({status:'Failed',code:'OFFLINE_LEAF_CHECK_FAILED',checks}));process.exitCode=2;}
