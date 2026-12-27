import assert from 'node:assert/strict';
import {importTraceEnvelopes,replayTraceEnvelopes,canonicalTraceEnvelopes,decodeTraceEnvelopes,TraceImportFault,TRACE_IMPORT_LIMITS} from '../../../packages/contracts/imported_trace';
let checks=0;function check(body:()=>void){body();checks++;}
const header={format:'evlab-ocpp-trace@1',protocol:'OCPP1.6J',clock:'DeclaredUnverifiedUTC'};
const record=(frame:unknown,direction='StationToCSMS',observedAt:string|null='2026-12-27T00:00:00.123456Z',connection='https://secret-host.invalid/private')=>({connection,direction,observedAt,frame});
const trace=(rows:unknown[],h:unknown=header)=>[h,...rows].map(v=>JSON.stringify(v)).join('\n')+'\n';
function denied(input:unknown,code:string){assert.throws(()=>importTraceEnvelopes(input),(e:unknown)=>e instanceof TraceImportFault&&e.code===code);}
const secrets={idTag:'synthetic-private-token',password:'synthetic-private-password',endpoint:'https://example.invalid/never-connect',instruction:'fetch(endpoint); reset every charger'};
check(()=>{const s=importTraceEnvelopes(trace([record([2,'private-rpc','Authorize',secrets]),record([3,'private-rpc',{idTagInfo:{status:'Accepted'},...secrets}],'CSMSToStation')]));const output=canonicalTraceEnvelopes(s);for(const forbidden of ['private-rpc','secret-host','synthetic-private','example.invalid','fetch('])assert(!output.includes(forbidden));assert.equal(s.events[0].rpc,s.events[1].rpc);assert.equal(s.events[1].correlation,'Matched');assert.equal(replayTraceEnvelopes(s).completed,1);});
check(()=>{const s=importTraceEnvelopes(trace([record([2,'same','Heartbeat',{}]),record([2,'same','Heartbeat',{}],'CSMSToStation'),record([3,'same',{}],'StationToCSMS'),record([3,'same',{}],'CSMSToStation')]));assert.notEqual(s.events[0].rpc,s.events[1].rpc);assert.equal(s.events[1].rpc,s.events[2].rpc);assert.equal(s.events[0].rpc,s.events[3].rpc);assert.equal(replayTraceEnvelopes(s).completed,2);});
check(()=>{const s=importTraceEnvelopes(trace([record([2,'1','Heartbeat',{}]),record([3,'1',{}],'CSMSToStation'),record([2,'1','Heartbeat',{}]),record([3,'1',{}],'CSMSToStation')]));assert.notEqual(s.events[0].rpc,s.events[2].rpc);assert.equal(replayTraceEnvelopes(s).completed,2);});
check(()=>{const s=importTraceEnvelopes(trace([record([3,'missing',{}],'CSMSToStation'),record([2,'1','Heartbeat',{}]),record([3,'1',{}],'CSMSToStation'),record([4,'1','VendorSecret','secret error description',secrets],'CSMSToStation')]));const end=replayTraceEnvelopes(s);assert.equal(end.orphans,1);assert.equal(end.duplicates,1);assert(!canonicalTraceEnvelopes(s).includes('secret error'));assert.equal(s.events[0].action,null);});
check(()=>{const s=importTraceEnvelopes(trace([record([2,'1','Heartbeat',{}]),record([4,'1','InternalError','secret',secrets],'CSMSToStation')]));assert.equal(replayTraceEnvelopes(s).failed,1);assert.equal(replayTraceEnvelopes(s).pending.length,0);});
check(()=>denied(trace([record([2,'1','Heartbeat',{}]),record([2,'1','Heartbeat',{}])]),'TRACE_DUPLICATE_PENDING_ID'));
check(()=>{const s=importTraceEnvelopes(trace([record([2,'1','Heartbeat',{}]),record([2,'1','Heartbeat',{}],'StationToCSMS',null,'another-private-connection')]));assert.notEqual(s.events[0].rpc,s.events[1].rpc);assert.equal(replayTraceEnvelopes(s).pending.length,2);});
check(()=>{const s=importTraceEnvelopes(trace([record([2,'1','Heartbeat',{}],'StationToCSMS','2026-12-27T00:00:00.123456Z'),record([3,'1',{}],'CSMSToStation','2026-12-27T00:00:00.123455Z')]));assert.equal(s.events[1].relativeMicros,'-1');assert.equal(s.timestampRegressions,1);assert.equal(s.events[1].observedAt,'2026-12-27T00:00:00.123455Z');});
check(()=>{const s=importTraceEnvelopes(trace([record([2,'1','Heartbeat',{}],'StationToCSMS',null)]));assert.equal(s.events[0].observedAt,null);assert.equal(s.events[0].relativeMicros,null);});
for(const time of ['2025-02-29T00:00:00Z','2026-01-01T24:00:00Z','2026-01-01T00:00:60Z','2026-01-01T00:00:00+01:00','2026-01-01T00:00:00.1234567Z','https://example.invalid'])check(()=>denied(trace([record([2,'1','Heartbeat',{}],'StationToCSMS',time)]),'TRACE_TIME_INVALID'));
for(const time of ['2000-02-29T00:00:00Z','0000-01-01T00:00:00.000001Z','9999-12-31T23:59:59.999999Z'])check(()=>assert.equal(importTraceEnvelopes(trace([record([2,'1','Heartbeat',{}],'StationToCSMS',time)])).events[0].relativeMicros,'0'));
check(()=>{const s=importTraceEnvelopes(trace([record([2,'a','Heartbeat',{}]),record([3,'a',{}],'CSMSToStation')]));const first=JSON.stringify(replayTraceEnvelopes(s));assert.equal(JSON.stringify(replayTraceEnvelopes(s)),first);assert.equal(JSON.stringify(replayTraceEnvelopes(s)),first);assert.equal(replayTraceEnvelopes(s,0).consumed,0);assert.equal(replayTraceEnvelopes(s,1).pending.length,1);assert.equal(replayTraceEnvelopes(s,2).completed,1);assert.equal(canonicalTraceEnvelopes(s),canonicalTraceEnvelopes(s));assert(Object.isFrozen(s)&&Object.isFrozen(s.events)&&Object.isFrozen(s.events[0]));});
check(()=>{let reads=0;const hostile=Object.defineProperty({},'events',{get(){reads++;throw Error('secret');}});assert.throws(()=>replayTraceEnvelopes(hostile as never),(e:unknown)=>e instanceof TraceImportFault&&e.code==='TRACE_SANITIZED_INSTANCE_REQUIRED');assert.equal(reads,0);assert.throws(()=>canonicalTraceEnvelopes(hostile as never));assert.equal(reads,0);});
check(()=>{const s=importTraceEnvelopes(trace([record([2,'a','Heartbeat',{}])]));for(const cursor of [-1,2,NaN,Infinity,.5])assert.throws(()=>replayTraceEnvelopes(s,cursor),(e:unknown)=>e instanceof TraceImportFault&&e.code==='TRACE_CURSOR_INVALID');});
check(()=>{const s=importTraceEnvelopes(trace([record([2,'id','TransactionEvent',secrets])],{...header,protocol:'OCPP2.0.1'}));assert.equal(s.protocol,'OCPP2.0.1');assert.equal(s.events[0].action,'TransactionEvent');});
check(()=>denied(trace([record([2,'id','TransactionEvent',{}])]),'TRACE_ACTION_OUTSIDE_SELECTED_SUBSET'));
check(()=>denied(trace([record([2,'id','FetchArbitraryURL',{}])]),'TRACE_ACTION_OUTSIDE_SELECTED_SUBSET'));
check(()=>denied(trace([record([2,'id','Heartbeat',{}])],{...header,protocol:'OCPP2.1'}),'TRACE_HEADER_INVALID'));
check(()=>denied(trace([record([2,'id','Heartbeat',{}])],{...header,endpoint:'https://example.invalid'}),'TRACE_FIELDS_INVALID'));
for(const frame of [[2,'id','Heartbeat',[]],[3,'id',null],[4,'id',{},'description',{}],[2,'id','Heartbeat'],[7,'id',{}]])check(()=>denied(trace([record(frame)]),frame[0]===4?'TRACE_ERROR_ENVELOPE_INVALID':frame.length===4||frame.length===3&&frame[0]===3?'TRACE_PAYLOAD_OBJECT_REQUIRED':'TRACE_ENVELOPE_INVALID'));
check(()=>denied(trace([{...record([2,'1','Heartbeat',{}]),direction:'https://example.invalid'}]),'TRACE_DIRECTION_INVALID'));
check(()=>denied(trace([{...record([2,'1','Heartbeat',{}]),instruction:'execute this'}]),'TRACE_FIELDS_INVALID'));
check(()=>denied(trace([record([2,'','Heartbeat',{}])]),'TRACE_ID_INVALID'));
check(()=>denied(trace([record([2,'x'.repeat(129),'Heartbeat',{}])]),'TRACE_ID_INVALID'));
check(()=>denied('{}\n','TRACE_FIELDS_INVALID'));
check(()=>denied(JSON.stringify(header)+'\n','TRACE_NO_RECORDS'));
check(()=>denied('secret malformed input','TRACE_JSON_INVALID'));
check(()=>denied('','TRACE_NO_RECORDS'));
check(()=>denied({toString(){throw Error('secret');}},'TRACE_TEXT_REQUIRED'));
check(()=>denied(String.fromCharCode(0xd800),'TRACE_UNICODE_INVALID'));
check(()=>denied('x'.repeat(TRACE_IMPORT_LIMITS.inputBytes+1),'TRACE_SIZE_LIMIT'));
check(()=>denied(trace(Array.from({length:TRACE_IMPORT_LIMITS.records+1},(_,i)=>record([2,String(i),'Heartbeat',{}]))),'TRACE_RECORD_LIMIT'));
check(()=>{let nested:unknown={};for(let i=0;i<30;i++)nested={next:nested};denied(trace([record([2,'id','Heartbeat',nested])]),'TRACE_STRUCTURE_LIMIT');});
check(()=>denied(trace([record([2,'id','Heartbeat',{secret:'x'.repeat(TRACE_IMPORT_LIMITS.lineBytes)}])]),'TRACE_SIZE_LIMIT'));
check(()=>{const s=importTraceEnvelopes('\ufeff'+trace([record([2,'id','Heartbeat',{}])]).replaceAll('\n','\r\n'));assert.equal(s.events.length,1);});
check(()=>{const prior=Date.now;Date.now=()=>{throw Error('Wall clock must not be consulted');};try{assert.equal(replayTraceEnvelopes(importTraceEnvelopes(trace([record([2,'id','Heartbeat',{}])]))).calls,1);}finally{Date.now=prior;}});
check(()=>{const a=importTraceEnvelopes(trace([record([2,'first-private-id','Authorize',secrets])])),b=importTraceEnvelopes(trace([record([2,'different-private-id','Authorize',{idTag:'different-private-token'}])]));assert.equal(canonicalTraceEnvelopes(a),canonicalTraceEnvelopes(b));});
const original=importTraceEnvelopes(trace([
 record([3,'orphan',{}],'CSMSToStation',null),record([4,'orphan','InternalError','secret',{}],'CSMSToStation',null),
 record([2,'same','Heartbeat',{}]),record([2,'same','Authorize',secrets],'CSMSToStation'),
 record([3,'same',{}],'CSMSToStation'),record([4,'same','InternalError','secret',{}],'StationToCSMS'),
 record([3,'same',{}],'StationToCSMS'),record([2,'same','Heartbeat',{}],'StationToCSMS','2026-12-27T00:00:00.123455Z'),
 record([2,'pending','Heartbeat',{}],'StationToCSMS',null,'another-raw-connection')
]));
check(()=>{const a=canonicalTraceEnvelopes(original),b=decodeTraceEnvelopes(a);assert.notEqual(b,original);assert.equal(canonicalTraceEnvelopes(b),a);assert(Object.isFrozen(b)&&Object.isFrozen(b.events)&&b.events.every(Object.isFrozen));for(let i=0;i<=original.events.length;i++)assert.deepEqual(replayTraceEnvelopes(b,i),replayTraceEnvelopes(original,i));});
const mutant=(change:(b:any)=>void,code:string)=>check(()=>{const b=JSON.parse(canonicalTraceEnvelopes(original));change(b);assert.throws(()=>decodeTraceEnvelopes(JSON.stringify(b)),(e:unknown)=>e instanceof TraceImportFault&&e.code===code);});
for(const field of ['format','coverage','payloadPolicy','validation','clock'])mutant(b=>b[field]='unsafe','TRACE_BUNDLE_HEADER_INVALID');
mutant(b=>b.protocol='OCPP2.1','TRACE_BUNDLE_HEADER_INVALID');
mutant(b=>b.endpoint='https://example.invalid','TRACE_FIELDS_INVALID');
mutant(b=>b.events[0].payload={token:'secret'},'TRACE_BUNDLE_EVENT_INVALID');
mutant(b=>b.events[0].errorDescription='secret','TRACE_BUNDLE_EVENT_INVALID');
mutant(b=>b.events[0].line=3,'TRACE_BUNDLE_EVENT_INVALID');
mutant(b=>b.events[0].ordinal=2,'TRACE_BUNDLE_EVENT_INVALID');
mutant(b=>b.events[0].connection='secret-host','TRACE_BUNDLE_ALIAS_INVALID');
mutant(b=>b.events[0].rpc='raw-id','TRACE_BUNDLE_ALIAS_INVALID');
mutant(b=>b.events[0].connection='connection-2','TRACE_BUNDLE_ALIAS_ORDER');
mutant(b=>b.events[0].rpc='rpc-2','TRACE_BUNDLE_ALIAS_ORDER');
mutant(b=>b.events[0].action='Heartbeat','TRACE_BUNDLE_CORRELATION_INVALID');
mutant(b=>b.events[0].correlation='Matched','TRACE_BUNDLE_CORRELATION_INVALID');
mutant(b=>b.events[1].direction='StationToCSMS','TRACE_BUNDLE_CORRELATION_INVALID');
mutant(b=>b.events[2].action=null,'TRACE_BUNDLE_CORRELATION_INVALID');
mutant(b=>b.events[2].action='ExecuteArbitraryURL','TRACE_ACTION_OUTSIDE_SELECTED_SUBSET');
mutant(b=>b.events[3].rpc='rpc-2','TRACE_BUNDLE_CORRELATION_INVALID');
mutant(b=>b.events[4].action='Authorize','TRACE_BUNDLE_CORRELATION_INVALID');
mutant(b=>b.events[4].correlation='Duplicate','TRACE_BUNDLE_CORRELATION_INVALID');
mutant(b=>b.events[6].correlation='Matched','TRACE_BUNDLE_CORRELATION_INVALID');
mutant(b=>b.events[7].relativeMicros='0','TRACE_BUNDLE_CLOCK_INVALID');
mutant(b=>b.events[0].relativeMicros='0','TRACE_BUNDLE_CLOCK_INVALID');
mutant(b=>b.timestampRegressions=0,'TRACE_BUNDLE_SUMMARY_INVALID');
mutant(b=>b.connections=9,'TRACE_BUNDLE_SUMMARY_INVALID');
mutant(b=>b.rpcAliases=99,'TRACE_BUNDLE_SUMMARY_INVALID');
mutant(b=>b.events=[],'TRACE_BUNDLE_RECORD_LIMIT');
mutant(b=>b.events[0].kind='Execute','TRACE_BUNDLE_EVENT_INVALID');
mutant(b=>b.events[0].direction='Somewhere','TRACE_DIRECTION_INVALID');
check(()=>assert.throws(()=>decodeTraceEnvelopes('secret malformed'),(e:unknown)=>e instanceof TraceImportFault&&e.code==='TRACE_JSON_INVALID'&&!e.message.includes('secret')));
check(()=>{let reads=0;assert.throws(()=>decodeTraceEnvelopes({toString(){reads++;return'secret';}}));assert.equal(reads,0);});
check(()=>{for(const protocol of ['OCPP1.6J','OCPP2.0.1'])for(const t of ['0000-01-01T00:00:00.000001Z','9999-12-31T23:59:59.999999Z']){const a=importTraceEnvelopes(trace([record([2,'1','Heartbeat',{}],'StationToCSMS',t)],{...header,protocol}));assert.equal(canonicalTraceEnvelopes(decodeTraceEnvelopes(canonicalTraceEnvelopes(a))),canonicalTraceEnvelopes(a));}});
check(()=>{const raw=JSON.parse(canonicalTraceEnvelopes(original));assert.throws(()=>replayTraceEnvelopes(raw),(e:unknown)=>e instanceof TraceImportFault&&e.code==='TRACE_SANITIZED_INSTANCE_REQUIRED');});
check(()=>{const payload={samples:Array(30000).fill(0)};denied(trace(Array.from({length:67},(_,i)=>record([2,String(i),'Heartbeat',payload]))),'TRACE_STRUCTURE_LIMIT');});
check(()=>denied(trace([record([2,'utf8-frame','Heartbeat',{value:'é'.repeat(32768)}])]),'TRACE_SIZE_LIMIT'));
console.log(JSON.stringify({format:'offline-import-envelope-controlled@1',checks,transportModules:0,coverage:'EnvelopeAndCorrelationOnly',payloads:'AllBodiesOmitted',wireSchemaValidation:'NotRun'}));
