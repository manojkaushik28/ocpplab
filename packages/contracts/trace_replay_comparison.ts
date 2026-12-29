/** Local envelope fold comparison. No authority, transport, timer or persistence. */
import {canonicalTraceEnvelopes,replayTraceEnvelopes,TRACE_IMPORT_LIMITS,type SanitizedTrace,type OfflineTraceState} from './imported_trace.js';

export type TraceReplayComparison=Readonly<{
 format:'local-offline-trace-comparison@1';
 source:Readonly<{format:'local-offline-trace-envelope@1';sha256:string;byteLength:number;protocol:SanitizedTrace['protocol'];eventCount:number}>;
 mapping:Readonly<{revision:'envelope-alias-and-order@1';order:'RecordedInputOrder';clock:'DeclaredUnverifiedUTC';payloadPolicy:'AllBodiesOmitted'}>;
 replay:Readonly<{revision:'envelope-fold@1';passes:2;comparison:'CompleteFinalStatesOnly';first:OfflineTraceState;second:OfflineTraceState;equal:boolean}>;
 sourceAuthenticity:'NotAttested';payloadSchema:'NotEvaluated';deviceEffect:'NotEvaluated';testAcceptance:'NotEvaluated';network:'NoTransportAdapter';
}>;
export const TRACE_COMPARISON_MAX_BYTES=1024*1024;
const instances=new WeakSet<object>();
const invalid=()=>new Error('TRACE_REPLAY_COMPARISON_UNAVAILABLE');
/** SHA-256 covers only canonical sanitized text, never raw input or raw identities.
 * Standard WebCrypto is required; an unavailable digest fails closed. */
export async function traceEnvelopeIdentity(trace:SanitizedTrace):Promise<TraceReplayComparison['source']>{
 const bytes=new TextEncoder().encode(canonicalTraceEnvelopes(trace));
 if(bytes.length>TRACE_IMPORT_LIMITS.inputBytes)throw invalid();
 const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
 if(!(digest instanceof ArrayBuffer)||digest.byteLength!==32)throw invalid();
 const sha256=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 return Object.freeze({format:'local-offline-trace-envelope@1',sha256,byteLength:bytes.length,protocol:trace.protocol,eventCount:trace.events.length});
}
export async function compareTraceReplays(trace:SanitizedTrace):Promise<TraceReplayComparison>{
 const first=replayTraceEnvelopes(trace),second=replayTraceEnvelopes(trace);
 const source=await traceEnvelopeIdentity(trace);
 const result:TraceReplayComparison=Object.freeze({format:'local-offline-trace-comparison@1',
  source,
  mapping:Object.freeze({revision:'envelope-alias-and-order@1',order:'RecordedInputOrder',clock:'DeclaredUnverifiedUTC',payloadPolicy:'AllBodiesOmitted'}),
  replay:Object.freeze({revision:'envelope-fold@1',passes:2,comparison:'CompleteFinalStatesOnly',first,second,equal:JSON.stringify(first)===JSON.stringify(second)}),
  sourceAuthenticity:'NotAttested',payloadSchema:'NotEvaluated',deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated',network:'NoTransportAdapter'});
 instances.add(result);return result;
}
export function canonicalTraceReplayComparison(value:TraceReplayComparison):string{
 if(!value||typeof value!=='object'||!instances.has(value))throw invalid();
 const text=JSON.stringify(value);
 if(new TextEncoder().encode(text).length>TRACE_COMPARISON_MAX_BYTES)throw invalid();
 return text;
}
/** Only the canonical exported format is accepted. Recompute against a freshly
 * branded envelope; a digest or a claimed equality is never trusted as proof. */
export async function decodeTraceReplayComparison(input:unknown,trace:SanitizedTrace):Promise<TraceReplayComparison>{
 if(typeof input!=='string'||input.length>TRACE_COMPARISON_MAX_BYTES||new TextEncoder().encode(input).length>TRACE_COMPARISON_MAX_BYTES)throw invalid();
 const result=await compareTraceReplays(trace);
 // Compare exact canonical bytes, including key order, to reject ambiguous
 // duplicate fields without parsing or traversing unknown input.
 if(input!==canonicalTraceReplayComparison(result)||!result.replay.equal)throw invalid();
 return result;
}
