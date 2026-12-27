/** Controlled current-policy/volatile recorder fixture over genuine loopback WS. */
import {createHash} from 'node:crypto';
import {Ocpp201Validation} from '../../../apps/api/ocpp201_validation';
import {NativeOcpp201Clock} from '../../../apps/api/ocpp201_clock';
import {Device201Validation,DEVICE_PROFILE,DEVICE_BASELINE,DEVICE_PROTOCOL} from '../../../apps/api/device201/profile';
import {openDevicePair} from '../../../apps/api/device201/owned-pair';
import {CommandReference} from '../../../apps/api/device201/reference';
import {DeviceFault,sameContext,type ControlPeer,type SourceRef} from '../../../apps/api/device201/types';
import type {DevicePeerHooks} from '../../../apps/api/device201/transport-types';
import {MemoryJournal,Authority,CONTEXT} from '../device201/fixture';
import {Ocpp201TransportFault} from '../../../apps/api/ocpp201_transport';
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export function check(value:unknown,message:string):asserts value{if(!value)throw new Error(message);}
export function recorder(){let sequence=0;const frames:any[]=[],sources=new Map<string,SourceRef>();let delayWritten=0,failWritten=false;
 const hooks:DevicePeerHooks={beforeDispatch:async()=>{},observe:async o=>{frames.push(o);if(o.stage==='Written'&&delayWritten)await pause(delayWritten);if(o.stage==='Written'&&failWritten)throw new DeviceFault('CAPTURE_UNAVAILABLE');const frameSequence=String(++sequence),source={kind:'WireFixture',id:'frame-'+frameSequence,fingerprint:hash(o),classification:'VolatileFixture' as const};sources.set(frameSequence,source);return {frameSequence,source};},onReceive:async()=>{},onCall:async action=>({kind:'Result',payload:action==='Heartbeat'?{currentTime:'2026-12-26T00:00:00.000Z'}:{status:'Accepted'}}),onReplyWritten:async()=>{}};
 return {hooks,frames,sources,setDelay:(ms:number)=>{delayWritten=ms;},setFailure:()=>{failWritten=true;}};
}
export async function setup(){
 const root=process.cwd(),clock=new NativeOcpp201Clock('2026-12-26T00:00:00.000Z');const old=new Ocpp201Validation(root+'/.local/ocpp201-runtime/artifacts'),validation=new Device201Validation(old,root,root+'/docs/standards/ocpp201-device-action-selection.json');
 const station=recorder(),csms=recorder();let id=0,handled=0,effects=0,allocated=0,applicationWritten=0;
 station.hooks.onCall=async action=>{if(action!=='Reset')throw new DeviceFault('FIXTURE_ACTION_UNSUPPORTED');handled++;return {kind:'Result',payload:{status:'Accepted'},afterWritten:async()=>{effects++;}};};
 const pair=await openDevicePair({protocol:DEVICE_PROTOCOL,baselineId:DEVICE_BASELINE,profile:DEVICE_PROFILE,stationIdentity:'transport-fixture',context:CONTEXT,epoch:1,validation,clock,identities:{nextMessageId:()=> 'rpc-'+(++id),wireToken:()=>({idToken:'local-synthetic',type:'Local'}),wireTransactionId:()=> 'synthetic-local-transaction'},stationHooks:station.hooks,csmsHooks:csms.hooks});
 const authority=new Authority(),journal=new MemoryJournal();let deadlineMs=1000;
 const peer:ControlPeer={context:CONTEXT,profile:DEVICE_PROFILE,get epoch(){return pair.csms.epoch;},get isOpen(){return pair.csms.isOpen;},call:async(action,payload,meta,options)=>{
  let message:string|null=null;
  try{const response=await pair.csms.call(action,payload,{deadlineMonotonicMs:Math.min(options.deadline,clock.monotonicNowMs()+deadlineMs),beforeDispatch:options.beforeWrite,onAllocated:async value=>{allocated++;message=value;check(journal.entries.some(e=>e.kind==='ControlCore'&&e.id===meta.coreId),'Missing actual logical core');},onWritten:async proof=>{applicationWritten++;check(message===proof.messageId&&proof.epoch===meta.epoch,'Written correlation mismatch');const source=csms.sources.get(proof.captureSequence!);check(source,'Missing actual Written source');await options.onWritten({context:meta.context,epoch:meta.epoch,coreId:meta.coreId,source});}});check(message===response.messageId&&sameContext(meta.context,CONTEXT),'Response mismatch');return {payload:response.payload,context:CONTEXT,epoch:1,coreId:meta.coreId,source:response.responseSource};}
  catch(e){if(e instanceof DeviceFault)throw e;if(e instanceof Ocpp201TransportFault)throw new DeviceFault(e.code==='MESSAGE_TIMEOUT'?'TIMEOUT':e.code,e.written);throw e;}
 }};
 const controller=new CommandReference(CONTEXT,{monotonicMs:()=>clock.monotonicNowMs(),logicalIso:()=>clock.logicalNowIso()},journal,authority,{classification:'QualifiedPort',assert:(action,direction,payload)=>validation.assert(action,direction,payload)},peer,clock.monotonicNowMs()+300000);
 return {pair,station,csms,clock,validation,old,authority,journal,controller,setDeadline:(ms:number)=>{deadlineMs=ms;},counts:()=>({handled,effects,allocated,applicationWritten}),reset:()=>controller.submit({kind:'Reset',mode:'Immediate',target:{kind:'Station'}})};
}
export type Fixture=Awaited<ReturnType<typeof setup>>;
export function callbackFault(f:Fixture,kind:'error'|'delay'|'hold'|'throw',delayMs=70,target:'CSMS'|'Station'='CSMS'){
 const socket=(target==='CSMS'?f.pair.csms:f.pair.station) as any;const actual=socket.socket,original=actual.send.bind(actual);let invoked=0;const held:(()=>void)[]=[];
 actual.send=(data:any,options:any,callback:(error?:Error)=>void)=>{invoked++;if(kind==='throw')throw new Error('Original controlled send ambiguity');original(data,options,(error?:Error)=>{if(error){callback(error);return;}const complete=()=>callback(kind==='error'?new Error('Original controlled callback error'):undefined);if(kind==='hold')held.push(complete);else setTimeout(complete,delayMs);});};
 return {invoked:()=>invoked,release:()=>{for(const done of held.splice(0))done();},restore:()=>{actual.send=original;}};
}
/** Safe negative-observation refs contain no original frame/body or raw identifier. */
export function diagnosticObserver(f:Fixture,select?:(o:any,role:'Station'|'CSMS')=>boolean){let next=0;const records:{role:string;stage:string;code:string}[]=[];
 for(const role of ['Station','CSMS'] as const){const recorder=role==='Station'?f.station:f.csms,original=recorder.hooks.observe;recorder.hooks.observe=async o=>{const negative=o.stage==='Rejected'||o.stage==='Ignored'||o.reason==='ACTION_NOT_SELECTED_FOR_ROLE'||o.reason==='SCHEMA_REJECTED'&&o.direction==='Outbound'&&o.frame?.[0]===4;if(select?select(o,role):negative){const safe={role,stage:o.stage,code:o.reason??'TRANSPORT_NEGATIVE'};records.push(safe);return {diagnostic:{kind:'DeviceDiagnostic',id:'diagnostic-'+(++next),fingerprint:hash(safe),classification:'VolatileFixture'}};}return original(o);};}
 return records;
}
