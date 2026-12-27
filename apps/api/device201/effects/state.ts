/** Candidate validation of observed local state, never proof of wire delivery or authority. */
import {freeze,type SourceRef} from '../types';
import {canonical,closed,digest,epoch,hash,requireSourceRef,setting} from '../source/policy';
import {SourceFault} from '../source/types';
import type {AppliedObservation,LocalStateObservation,ModelObservedState,AvailabilityObservedState,RebootObservedState} from '../runtime-ports';
export const aliases=['IndicatorEnabled','OutputLimit','StartupMode','ImmutableLabel','GetItemLimit','SetItemLimit','GetByteLimit','SetByteLimit'] as const;
function fail(code:string):never{throw new SourceFault(code);}
const copied=(value:unknown):any=>JSON.parse(canonical(value));
export function modelState(value:unknown):ModelObservedState{
 const p=copied(value);closed(p,['revision','values']);
 if(!Number.isSafeInteger(p.revision)||p.revision<1||p.revision>2147483646||!Array.isArray(p.values)||p.values.length!==aliases.length)fail('OBSERVED_MODEL_INVALID');
 for(let i=0;i<aliases.length;i++){
  const v=p.values[i];closed(v,['alias','configuredActual','effectiveRuntime','rebootPending']);
  if(v.alias!==aliases[i]||!setting(v.alias,v.configuredActual)||!setting(v.alias,v.effectiveRuntime)||typeof v.rebootPending!=='boolean'||v.rebootPending!==(v.configuredActual!==v.effectiveRuntime)||v.alias!=='StartupMode'&&v.rebootPending)fail('OBSERVED_MODEL_INVALID');
 }
 return freeze(p) as ModelObservedState;
}
export function availabilityState(value:unknown):AvailabilityObservedState{
 const p=copied(value);closed(p,['Station','Evse','Connector']);
 if(Object.values(p).some(v=>v!=='Operative'&&v!=='Inoperative'))fail('OBSERVED_AVAILABILITY_INVALID');return freeze(p) as AvailabilityObservedState;
}
export function rebootState(value:unknown):RebootObservedState{
 const p=copied(value);closed(p,['wireEpoch','registration','status']);epoch(p.wireEpoch);
 if(p.registration!=='Accepted'||!['Available','Occupied','Unavailable'].includes(p.status))fail('OBSERVED_REBOOT_INVALID');return freeze(p) as RebootObservedState;
}
function sources(value:unknown,classification:SourceRef['classification'],minimum:number):readonly SourceRef[]{
 if(!Array.isArray(value)||value.length<minimum||value.length>16)fail('OBSERVED_SOURCE_INVALID');
 const result:SourceRef[]=[],seen=new Set<string>();
 for(let i=0;i<value.length;i++){
  if(!Object.hasOwn(value,i))fail('OBSERVED_SOURCE_INVALID');const source=copied(value[i]);requireSourceRef(source,classification);
  if(source.kind!=='DeviceFrame')fail('OBSERVED_SOURCE_KIND_INVALID');const key=source.kind+':'+source.id;
  if(seen.has(key))fail('OBSERVED_SOURCE_DUPLICATE');seen.add(key);result.push(source);
 }return freeze(result);
}
function fingerprint(value:unknown,state:unknown){if(!digest(value)||value!==hash(state))fail('OBSERVED_STATE_FINGERPRINT_MISMATCH');}
export function localObservation(value:unknown,classification:SourceRef['classification']):LocalStateObservation{
 const p=copied(value);closed(p,['kind','actualState','actualStateFingerprint','sources']);
 if(p.kind!=='Model'&&p.kind!=='Availability')fail('OBSERVED_KIND_INVALID');
 const state=p.kind==='Model'?modelState(p.actualState):availabilityState(p.actualState);fingerprint(p.actualStateFingerprint,state);
 return freeze({...p,actualState:state,sources:sources(p.sources,classification,1)}) as LocalStateObservation;
}
export function appliedObservation(value:unknown,classification:SourceRef['classification']):AppliedObservation{
 const p=copied(value);closed(p,['kind','actualState','actualStateFingerprint','intent','sources','wireEpoch']);epoch(p.wireEpoch);
 const intentKinds:Record<string,string>={ModelApplied:'ModelCommit',RuntimeApplied:'RuntimeCommit',AvailabilityApplied:'AvailabilityCommit',RebootObserved:'ResetStarted'};
 if(!Object.hasOwn(intentKinds,p.kind))fail('OBSERVED_KIND_INVALID');requireSourceRef(p.intent,classification);
 if(p.intent.kind!==intentKinds[p.kind])fail('OBSERVED_INTENT_KIND_MISMATCH');
 const state=p.kind==='ModelApplied'||p.kind==='RuntimeApplied'?modelState(p.actualState):p.kind==='AvailabilityApplied'?availabilityState(p.actualState):rebootState(p.actualState);
 fingerprint(p.actualStateFingerprint,state);const refs=sources(p.sources,classification,p.kind==='RebootObserved'?2:0);
 if(p.kind==='RebootObserved'&&(state as RebootObservedState).wireEpoch!==p.wireEpoch)fail('OBSERVED_REBOOT_EPOCH_MISMATCH');
 if(p.kind==='RuntimeApplied'&&(state as ModelObservedState).values.some(v=>v.rebootPending))fail('OBSERVED_RUNTIME_NOT_APPLIED');
 return freeze({...p,actualState:state,sources:refs}) as AppliedObservation;
}
/** Only identical original retained payloads can support Unchanged; caller must load both originals. */
export function assertUnchanged(before:LocalStateObservation,after:LocalStateObservation):void{
 if(before.kind!==after.kind||hash(before.actualState)!==hash(after.actualState))fail('OBSERVED_STATE_CHANGED');
}
/** Verify loaded original intent against original before/actual after. Never constructs missing state. */
export function assertAppliedTransition(observed:AppliedObservation,intent:unknown,before:LocalStateObservation|null):void{
 const p=copied(intent);
 if(observed.kind==='RebootObserved'){
  closed(p,['beforeEpoch','nextEpoch']);epoch(p.beforeEpoch);epoch(p.nextEpoch);
  if(p.nextEpoch!==p.beforeEpoch+1||p.nextEpoch!==observed.wireEpoch)fail('OBSERVED_REBOOT_TRANSITION_INVALID');return;
 }
 if(!before)fail('OBSERVED_ORIGINAL_BEFORE_MISSING');
 if(observed.kind==='AvailabilityApplied'){
  closed(p,['before','after']);if(before.kind!=='Availability')fail('OBSERVED_BEFORE_KIND_INVALID');
  const original=availabilityState(p.before),next=availabilityState(p.after);
  if(hash(original)!==hash(before.actualState)||hash(next)!==hash(observed.actualState)||hash(original)===hash(next))fail('OBSERVED_AVAILABILITY_TRANSITION_INVALID');return;
 }
 if(before.kind!=='Model')fail('OBSERVED_BEFORE_KIND_INVALID');const actual=observed.actualState,prior=before.actualState;
 if(actual.revision!==prior.revision+1)fail('OBSERVED_MODEL_REVISION_INVALID');
 if(observed.kind==='RuntimeApplied'){
  closed(p,['revision','values']);if(p.revision!==actual.revision||!Array.isArray(p.values)||p.values.length!==aliases.length)fail('OBSERVED_RUNTIME_TRANSITION_INVALID');
  for(let i=0;i<aliases.length;i++){
   closed(p.values[i],['alias','effectiveRuntime']);const next=actual.values[i],old=prior.values[i],v=p.values[i];
   if(v.alias!==aliases[i]||v.effectiveRuntime!==next.effectiveRuntime||next.configuredActual!==old.configuredActual||next.effectiveRuntime!==old.configuredActual||next.rebootPending)fail('OBSERVED_RUNTIME_TRANSITION_INVALID');
  }return;
 }
 closed(p,['revision','changes']);if(p.revision!==actual.revision||!Array.isArray(p.changes)||!p.changes.length||p.changes.length>3)fail('OBSERVED_MODEL_TRANSITION_INVALID');
 const changes=new Map<string,{before:string;after:string}>();
 for(const change of p.changes){closed(change,['alias','before','after']);if(!['IndicatorEnabled','OutputLimit','StartupMode'].includes(change.alias)||changes.has(change.alias)||!setting(change.alias,change.before)||!setting(change.alias,change.after)||change.before===change.after)fail('OBSERVED_MODEL_TRANSITION_INVALID');changes.set(change.alias,{before:change.before,after:change.after});}
 for(let i=0;i<aliases.length;i++){
  const next=actual.values[i],old=prior.values[i],change=changes.get(aliases[i]);
  if(change&&(change.before!==old.configuredActual||change.after!==next.configuredActual))fail('OBSERVED_MODEL_TRANSITION_INVALID');
  if(!change&&next.configuredActual!==old.configuredActual)fail('OBSERVED_MODEL_TRANSITION_INVALID');
  if(next.effectiveRuntime!==(aliases[i]==='StartupMode'?old.effectiveRuntime:next.configuredActual))fail('OBSERVED_MODEL_TRANSITION_INVALID');
 }
}
export type Disposition='Scheduled'|'Applied'|'Rejected'|'Unchanged'|'Unconfirmed';
/** Append-only disposition sequence. Late callbacks may not upgrade terminal uncertainty. */
export function nextDisposition(previous:Disposition|null,next:Disposition):'Append'|'Idempotent'{
 if(!['Scheduled','Applied','Rejected','Unchanged','Unconfirmed'].includes(next))fail('EFFECT_DISPOSITION_INVALID');
 if(previous===next)return 'Idempotent';if(previous===null||previous==='Scheduled'&&['Applied','Unconfirmed'].includes(next))return 'Append';
 return fail('EFFECT_DISPOSITION_TERMINAL');
}
