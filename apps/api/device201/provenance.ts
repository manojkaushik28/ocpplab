/** Inactive original proposal. No product defaults, SQL IO, dispatch or public DTO. */
import {createHash} from 'node:crypto';
import type {Context,TxCore} from './types';
export class ProvenanceFault extends Error { constructor(readonly code:string){super(code);} }
function fail(code:string):never{throw new ProvenanceFault(code);}
const object=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function closed(v:unknown,keys:string[]):asserts v is Record<string,any>{if(!object(v)||Object.keys(v).sort().join(',')!==keys.sort().join(','))fail('PROVENANCE_FIELDS');}
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_.:@-]{1,128}$/.test(v);
const fp=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const epoch=(v:unknown):v is number=>Number.isSafeInteger(v)&&(v as number)>=1&&(v as number)<=999999;
const integer=(v:unknown,min:number,max:number)=>Number.isSafeInteger(v)&&(v as number)>=min&&(v as number)<=max;
const iso=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function freeze<T>(v:T):Readonly<T>{if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
export function canonical(v:unknown):string{let n=0;const visit=(x:unknown,d:number):string=>{if(++n>2048||d>16)fail('PROVENANCE_LIMIT');if(x===null||typeof x==='boolean')return JSON.stringify(x);if(typeof x==='string'){if(x.length>1024)fail('PROVENANCE_LIMIT');return JSON.stringify(x);}if(typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);if(Array.isArray(x)){if(x.length>32)fail('PROVENANCE_LIMIT');for(let k=0;k<x.length;k++)if(!Object.hasOwn(x,k))fail('PROVENANCE_FIELDS');return '['+x.map(y=>visit(y,d+1)).join(',')+']';}if(object(x))return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+visit(x[k],d+1)).join(',')+'}';return fail('PROVENANCE_FIELDS');};const text=visit(v,0);if(Buffer.byteLength(text)>16384)fail('PROVENANCE_LIMIT');return text;}
export const fingerprint=(v:unknown)=>createHash('sha256').update(canonical(v)).digest('hex');
export type Ticket=Readonly<{context:Context;executionFence:string;sourceFingerprint:string}>;
export type ResourceRef=Readonly<{id:string;fingerprint:string}>;
export type ResourceSelector=Readonly<{kind:'Command'|'ManualStep';reference:ResourceRef}>;
export type Claim=Readonly<{kind:'Command'|'ManualStep';context:Context;resourceId:string;resourceFingerprint:string;authorityFingerprint:string;executionFence:string;originEpoch:number;alias:string;recordedAt:string}>;
export type ResolvedSession=Readonly<{context:Context;sourceFingerprint:string;executionFence:string;authorityFingerprint:string}>;
export type ResolvedOrigin=Readonly<{kind:'Command'|'ManualStep';context:Context;sourceFingerprint:string;reference:ResourceRef;requestFingerprint:string;authorityFingerprint:string;admissionOrdinal:number|null;operation:string;resourceKind:string;resetMode:'Immediate'|'OnIdle'|null;claim:Claim}>;
export type Origin=Readonly<{kind:'Command'|'ManualStep';resourceId:string;resourceFingerprint:string;authorityFingerprint:string;requestFingerprint:string;operation:string;resourceKind:string;resetMode:'Immediate'|'OnIdle'|null;claimAlias:string;claimFingerprint:string;originEpoch:number;fingerprint:string}>;
export type Intent=Readonly<{kind:'Automatic';reason:'PowerUpBoot'|'InitialStatus'|'Heartbeat'}|{kind:'Resource';resource:ResourceSelector}|{kind:'EventDelivery';core:ResourceRef;coordinator:ResourceSelector|null}>;
export type CoreDraft=Readonly<{kind:'TransactionCore';payload:TxCore}>;
export type RpcDraft=Readonly<{kind:'WireIdentity';action:string;sender:'Station'|'CSMS';requestFingerprint:string;purpose:'PowerUpBoot'|'ResetBoot'|'Heartbeat'|'Authorize'|'Status'|'Control'|'Event';event:null|Readonly<{core:ResourceRef;attemptOrdinal:number;offline:boolean}>}>;
export type Draft=CoreDraft|RpcDraft;
export type Subject=Readonly<{kind:'TransactionCore';id:string;fingerprint:string;creationEpoch:number}|{kind:'WireIdentity';id:string;fingerprint:string;wireEpoch:number;action:string;sender:'Station'|'CSMS';requestFingerprint:string;controlAlias:string|null;event:null|Readonly<{core:ResourceRef;creationEpoch:number;attemptOrdinal:number;offline:boolean}>}>;
export type Binding=Readonly<{format:'local-device201-producer-binding@1';context:Context;sourceFingerprint:string;executionFence:string;birthFingerprint:string;subject:Subject;sessionAuthorityFingerprint:string;origins:readonly Origin[];roles:Readonly<{producer:string|null;coordinator:string|null}>;automaticReason:'PowerUpBoot'|'InitialStatus'|'Heartbeat'|null;fingerprint:string}>;
/** Same opaque identity for source, authority, writer, resolver and commit hook. */
export type Transaction=Readonly<{identity:object;sourceIdentity:object;authorityIdentity:object;classification:'PostgreSQL'|'ControlledFixture'}>;
/** Actual factory resolves this from the exact owned actor ticket after waits.
 * This metadata alone cannot prove ownership; the mandatory guard supplies it. */
export type Birth=Readonly<{transactionIdentity:object;context:Context;sourceFingerprint:string;executionFence:string;epoch:number;fingerprint:string;cause:Intent}>;
export type FinalCheck=()=>void;
export type CommitChecks=Readonly<{afterFenceWait:()=>Promise<void>;checkFresh:()=>void}>;
export interface Ports {
 readonly classification:'RetainedPort'|'ControlledFixture';
 /** Validate actual actor/source/epoch. Never infer from latest frame or RAM origins. */
 birth(tx:Transaction,ticket:Ticket,draft:Draft):Promise<Birth>;
 session(tx:Transaction,ticket:Ticket):Promise<ResolvedSession>;
 /** Load exact immutable admitted request+authority+claim and compare all FPs. */
 origin(tx:Transaction,ticket:Ticket,selector:ResourceSelector):Promise<ResolvedOrigin|null>;
 coreBinding(tx:Transaction,ticket:Ticket,reference:ResourceRef):Promise<Binding|null>;
 /** Inserts original subject in this same transaction, never a previously committed row. */
 writeSubject(tx:Transaction,ticket:Ticket,draft:Draft,birth:Birth):Promise<Subject>;
 requireBornHere(tx:Transaction,ticket:Ticket,subject:Subject,birth:Birth):Promise<void>;
 insertBinding(tx:Transaction,binding:Binding):Promise<void>;
 /** MUST independently load retained payload + metadata, recompute subject/binding fingerprints and exact source/fence. Never compare only caller copies. Missing/expired originals cannot regenerate. */
 requireBinding(tx:Transaction,ticket:Ticket,binding:Binding):Promise<void>;
 /** MUST use independent OriginalAuthority instance/tail per call/origin. */
 guard(tx:Transaction,ticket:Ticket,birth:Birth,session:ResolvedSession,origin:ResolvedOrigin|null,stage:'BeforeWrite'|'AfterWrite'|'BeforeCommit'):Promise<FinalCheck>;
 /** Caller invokes afterFenceWait after its last outer fence wait, then checkFresh directly before COMMIT. Must append, not replace other hooks. */
 registerCommitChecks(tx:Transaction,checks:CommitChecks):void;
}
function scope(v:unknown):asserts v is Context{closed(v,['workspaceId','environmentId','runId','stationId']);if(!Object.values(v).every(id))fail('PROVENANCE_CONTEXT');}
function same(a:Context,b:Context){return canonical(a)===canonical(b);}
function ticket(t:Ticket){closed(t,['context','executionFence','sourceFingerprint']);scope(t.context);if(!id(t.executionFence)||!fp(t.sourceFingerprint))fail('PROVENANCE_TICKET');}
function reference(r:unknown):asserts r is ResourceRef{closed(r,['id','fingerprint']);if(!id(r.id)||!fp(r.fingerprint))fail('PROVENANCE_REFERENCE');}
function selector(s:unknown):asserts s is ResourceSelector{closed(s,['kind','reference']);if(!['Command','ManualStep'].includes(s.kind))fail('PROVENANCE_KIND');reference(s.reference);}
function txCheck(tx:Transaction,ports:Ports){if(!tx||!tx.identity||typeof tx.identity!=='object'||tx.sourceIdentity!==tx.identity||tx.authorityIdentity!==tx.identity||!['PostgreSQL','ControlledFixture'].includes(tx.classification)||ports.classification!==(tx.classification==='PostgreSQL'?'RetainedPort':'ControlledFixture'))fail('SAME_TRANSACTION_REQUIRED');}
function sessionCheck(s:ResolvedSession,t:Ticket){closed(s,['context','sourceFingerprint','executionFence','authorityFingerprint']);scope(s.context);if(!same(s.context,t.context)||s.sourceFingerprint!==t.sourceFingerprint||s.executionFence!==t.executionFence||!fp(s.authorityFingerprint))fail('ORIGINAL_SESSION_UNAVAILABLE');}
const commandOps:Record<string,string>={Reset:'deviceControls201.reset',Availability:'deviceControls201.availability',ReadSettings:'deviceControls201.getVariables',WriteSettings:'deviceControls201.setVariables'};
const steps=['Plug','Unplug','Authorize','BeginCharging','Meter','Stop','Disconnect','Reconnect'];
function originCheck(r:ResolvedOrigin|null,t:Ticket,chosen:ResourceSelector):Origin{
 if(!r)fail('ORIGINAL_CLAIM_MISSING');closed(r,['kind','context','sourceFingerprint','reference','requestFingerprint','authorityFingerprint','admissionOrdinal','operation','resourceKind','resetMode','claim']);scope(r.context);reference(r.reference);
 if(r.kind!==chosen.kind||canonical(r.reference)!==canonical(chosen.reference)||!same(r.context,t.context)||r.sourceFingerprint!==t.sourceFingerprint||!fp(r.requestFingerprint)||!fp(r.authorityFingerprint))fail('ORIGINAL_ORIGIN_MISMATCH');
 if(r.kind==='Command'?r.operation!==commandOps[r.resourceKind]||r.admissionOrdinal!==null||(!['Immediate','OnIdle'].includes(r.resetMode as string)&&r.resourceKind==='Reset')||r.resourceKind!=='Reset'&&r.resetMode!==null:r.operation!=='deviceRuns201.step'||!steps.includes(r.resourceKind)||!integer(r.admissionOrdinal,1,32)||r.resetMode!==null)fail('ORIGINAL_RESOURCE_KIND');
 const expected=fingerprint({format:'local-device201-original-resource@1',kind:r.kind,context:r.context,id:r.reference.id,requestFingerprint:r.requestFingerprint,sourceFingerprint:r.sourceFingerprint,authorityFingerprint:r.authorityFingerprint,admissionOrdinal:r.admissionOrdinal});if(expected!==r.reference.fingerprint)fail('ORIGINAL_RESOURCE_FINGERPRINT');
 const c=r.claim;closed(c,['kind','context','resourceId','resourceFingerprint','authorityFingerprint','executionFence','originEpoch','alias','recordedAt']);scope(c.context);
 if(c.kind!==r.kind||!same(c.context,t.context)||c.resourceId!==r.reference.id||c.resourceFingerprint!==r.reference.fingerprint||c.authorityFingerprint!==r.authorityFingerprint||c.executionFence!==t.executionFence||!epoch(c.originEpoch)||!iso(c.recordedAt)||(r.kind==='ManualStep'?c.alias!=='step-'+r.admissionOrdinal:!/^control-([1-9]|[12][0-9]|3[0-2])$/.test(c.alias)))fail('ORIGINAL_CLAIM_MISMATCH');
 const body={kind:r.kind,resourceId:r.reference.id,resourceFingerprint:r.reference.fingerprint,authorityFingerprint:r.authorityFingerprint,requestFingerprint:r.requestFingerprint,operation:r.operation,resourceKind:r.resourceKind,resetMode:r.resetMode,claimAlias:c.alias,claimFingerprint:fingerprint(c),originEpoch:c.originEpoch};return freeze({...body,fingerprint:fingerprint(body)});
}
function originProjection(v:unknown):asserts v is Origin{closed(v,['kind','resourceId','resourceFingerprint','authorityFingerprint','requestFingerprint','operation','resourceKind','resetMode','claimAlias','claimFingerprint','originEpoch','fingerprint']);const {fingerprint:stored,...body}=v;if(!['Command','ManualStep'].includes(v.kind)||!id(v.resourceId)||![v.resourceFingerprint,v.authorityFingerprint,v.requestFingerprint,v.claimFingerprint,stored].every(fp)||!epoch(v.originEpoch)||fingerprint(body)!==stored)fail('PROVENANCE_ORIGIN_CORRUPT');if(v.kind==='Command'?v.operation!==commandOps[v.resourceKind]||!/^control-([1-9]|[12][0-9]|3[0-2])$/.test(v.claimAlias)||v.resourceKind==='Reset'&&!['Immediate','OnIdle'].includes(v.resetMode)||v.resourceKind!=='Reset'&&v.resetMode!==null:v.operation!=='deviceRuns201.step'||!steps.includes(v.resourceKind)||!/^step-([1-9]|[12][0-9]|3[0-2])$/.test(v.claimAlias)||v.resetMode!==null)fail('PROVENANCE_ORIGIN_CORRUPT');}
function subjectEpoch(s:Subject){return s.kind==='TransactionCore'?s.creationEpoch:s.wireEpoch;}
function subjectCheck(s:Subject){
 if(s.kind==='TransactionCore'){closed(s,['kind','id','fingerprint','creationEpoch']);if(!/^device-event-([1-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9]|25[0-6])$/.test(s.id)||!fp(s.fingerprint)||!epoch(s.creationEpoch))fail('PROVENANCE_SUBJECT');}
 else{closed(s,['kind','id','fingerprint','wireEpoch','action','sender','requestFingerprint','controlAlias','event']);if(s.kind!=='WireIdentity'||!/^rpc-[1-9][0-9]{0,4}$/.test(s.id)||!fp(s.fingerprint)||!epoch(s.wireEpoch)||!fp(s.requestFingerprint)||!['Station','CSMS'].includes(s.sender))fail('PROVENANCE_SUBJECT');if(s.event!==null){closed(s.event,['core','creationEpoch','attemptOrdinal','offline']);reference(s.event.core);if(!epoch(s.event.creationEpoch)||!integer(s.event.attemptOrdinal,1,3)||typeof s.event.offline!=='boolean')fail('PROVENANCE_SUBJECT');}}
}
export function checkedBinding(value:unknown,t:Ticket):Binding{
 ticket(t);closed(value,['format','context','sourceFingerprint','executionFence','birthFingerprint','subject','sessionAuthorityFingerprint','origins','roles','automaticReason','fingerprint']);const b=value as Binding;scope(b.context);subjectCheck(b.subject);
 if(b.format!=='local-device201-producer-binding@1'||!same(b.context,t.context)||b.sourceFingerprint!==t.sourceFingerprint||b.executionFence!==t.executionFence||![b.birthFingerprint,b.sessionAuthorityFingerprint,b.fingerprint].every(fp)||!Array.isArray(b.origins)||b.origins.length>3)fail('PROVENANCE_BINDING');closed(b.roles,['producer','coordinator']);const seen=new Set<string>();for(const o of b.origins){originProjection(o);const key=o.kind+':'+o.resourceId;if(seen.has(key)||o.originEpoch>subjectEpoch(b.subject))fail('PROVENANCE_DUPLICATE_OR_FUTURE');seen.add(key);}
 const names=b.origins.map(o=>o.fingerprint);if(names.join(',')!==names.slice().sort().join(',')||new Set(names).size!==names.length)fail('PROVENANCE_ORDER');
 for(const r of Object.values(b.roles))if(r!==null&&(typeof r!=='string'||!names.includes(r)))fail('PROVENANCE_ROLE');if(names.some(n=>!Object.values(b.roles).includes(n)))fail('PROVENANCE_UNUSED_ORIGIN');
 if(b.automaticReason===null?!b.roles.producer:b.origins.length!==0||b.roles.producer!==null||b.roles.coordinator!==null||!['PowerUpBoot','InitialStatus','Heartbeat'].includes(b.automaticReason)||b.subject.kind!=='WireIdentity')fail('PROVENANCE_NO_PRODUCER');
 if(b.subject.kind==='TransactionCore'&&(b.roles.coordinator!==null||b.automaticReason!==null))fail('CORE_OWNER_REWRITE');const {fingerprint:stored,...body}=b;if(fingerprint(body)!==stored)fail('PROVENANCE_BINDING_FINGERPRINT');return freeze(JSON.parse(canonical(b))) as Binding;
}
function coreDraft(c:TxCore){closed(c,['format','id','transactionAlias','eventType','seqNo','timestamp','energyWh','triggerReason','stoppedReason','begin']);closed(c.begin,['timestamp','energyWh']);if(c.format!=='local-device201-transaction-core@1'||!id(c.id)||!id(c.transactionAlias)||!integer(c.seqNo,0,255)||!iso(c.timestamp)||!iso(c.begin.timestamp)||!integer(c.energyWh,0,1000000000)||!integer(c.begin.energyWh,0,c.energyWh)||!['Started','Updated','Ended'].includes(c.eventType)||!['Authorized','MeterValuePeriodic','StopAuthorized','EVDeparted','ResetCommand'].includes(c.triggerReason)||!([null,'Local','EVDisconnected','ImmediateReset'] as unknown[]).includes(c.stoppedReason))fail('CORE_UNSUPPORTED');}
function draftCheck(d:Draft){if(d.kind==='TransactionCore'){closed(d,['kind','payload']);coreDraft(d.payload);}else{closed(d,['kind','action','sender','requestFingerprint','purpose','event']);if(d.kind!=='WireIdentity'||!fp(d.requestFingerprint)||!['Station','CSMS'].includes(d.sender)||!['PowerUpBoot','ResetBoot','Heartbeat','Authorize','Status','Control','Event'].includes(d.purpose))fail('RPC_UNSUPPORTED');if(d.event!==null){closed(d.event,['core','attemptOrdinal','offline']);reference(d.event.core);if(!integer(d.event.attemptOrdinal,1,3)||typeof d.event.offline!=='boolean')fail('EVENT_DELIVERY_UNSUPPORTED');}}}
function intentCheck(i:Intent){if(i.kind==='Automatic'){closed(i,['kind','reason']);if(!['PowerUpBoot','InitialStatus','Heartbeat'].includes(i.reason))fail('AUTOMATIC_CAUSE_UNSUPPORTED');}else if(i.kind==='Resource'){closed(i,['kind','resource']);selector(i.resource);}else{closed(i,['kind','core','coordinator']);if(i.kind!=='EventDelivery')fail('ORIGIN_INTENT_UNSUPPORTED');reference(i.core);if(i.coordinator!==null)selector(i.coordinator);}}
function coreProducer(d:CoreDraft,p:Origin){const c=d.payload;const required=c.eventType==='Started'&&c.triggerReason==='Authorized'&&c.stoppedReason===null?'BeginCharging':c.eventType==='Updated'&&c.triggerReason==='MeterValuePeriodic'&&c.stoppedReason===null?'Meter':c.eventType==='Ended'&&c.triggerReason==='StopAuthorized'&&c.stoppedReason==='Local'?'Stop':c.eventType==='Ended'&&c.triggerReason==='EVDeparted'&&c.stoppedReason==='EVDisconnected'?'Unplug':c.eventType==='Ended'&&c.triggerReason==='ResetCommand'&&c.stoppedReason==='ImmediateReset'?'Reset':null;if(!required||p.resourceKind!==required||(required==='Reset'?p.kind!=='Command'||p.resetMode!=='Immediate':p.kind!=='ManualStep'))fail('EVENT_PRODUCER_MISMATCH');}
function rpcProducer(d:RpcDraft,p:Origin|null,automatic:Binding['automaticReason']){
 const controls:Record<string,string>={Reset:'Reset',ChangeAvailability:'Availability',GetVariables:'ReadSettings',SetVariables:'WriteSettings'};
 if(d.purpose==='Control'){if(d.sender!=='CSMS'||!p||p.kind!=='Command'||controls[d.action]!==p.resourceKind||automatic!==null||d.event!==null)fail('RPC_PRODUCER_MISMATCH');return;}
 if(d.sender!=='Station')fail('RPC_PRODUCER_MISMATCH');
 if(d.purpose==='Event'){if(d.action!=='TransactionEvent'||d.event===null||!p||automatic!==null)fail('RPC_PRODUCER_MISMATCH');return;}
 if(d.event!==null)fail('RPC_PRODUCER_MISMATCH');
 const allowed=d.purpose==='PowerUpBoot'?d.action==='BootNotification'&&automatic==='PowerUpBoot'&&p===null:d.purpose==='ResetBoot'?d.action==='BootNotification'&&p?.kind==='Command'&&p.resourceKind==='Reset'&&automatic===null:d.purpose==='Heartbeat'?d.action==='Heartbeat'&&automatic==='Heartbeat'&&p===null:d.purpose==='Authorize'?d.action==='Authorize'&&p?.kind==='ManualStep'&&p.resourceKind==='Authorize'&&automatic===null:d.purpose==='Status'?d.action==='StatusNotification'&&(automatic==='InitialStatus'&&p===null||automatic===null&&!!p&&(p.kind==='Command'&&['Reset','Availability'].includes(p.resourceKind)||p.kind==='ManualStep'&&['Plug','Unplug','BeginCharging','Reconnect'].includes(p.resourceKind))):false;
 if(!allowed)fail('RPC_PRODUCER_MISMATCH');
}
/** Adapter only stages same-TX writes. It never emits a dispatch/durability grant. */
export class ProducerProvenance {
 constructor(private ports:Ports){for(const name of ['birth','session','origin','coreBinding','writeSubject','requireBornHere','insertBinding','requireBinding','guard','registerCommitChecks'] as const)if(typeof ports?.[name]!=='function')fail('MANDATORY_PROVENANCE_PORT');if(!['RetainedPort','ControlledFixture'].includes(ports.classification))fail('MANDATORY_PROVENANCE_PORT');}
 async stage(tx:Transaction,t:Ticket,d:Draft,intent:Intent):Promise<Readonly<{classification:'TransactionLocal';binding:Binding}>>{
  txCheck(tx,this.ports);ticket(t);draftCheck(d);intentCheck(intent);
  const session=await this.ports.session(tx,t);sessionCheck(session,t);const sessionFp=fingerprint(session);
  const birth=await this.ports.birth(tx,t,d);closed(birth,['transactionIdentity','context','sourceFingerprint','executionFence','epoch','fingerprint','cause']);scope(birth.context);intentCheck(birth.cause);if(canonical(birth.cause)!==canonical(intent))fail('ORIGINAL_BIRTH_CAUSE_MISMATCH');if(birth.transactionIdentity!==tx.identity||!same(birth.context,t.context)||birth.sourceFingerprint!==t.sourceFingerprint||birth.executionFence!==t.executionFence||!epoch(birth.epoch)||!fp(birth.fingerprint))fail('ORIGINAL_BIRTH_UNAVAILABLE');
  let producer:Origin|null=null,coordinator:Origin|null=null,automatic:Binding['automaticReason']=null;const resolved=new Map<string,ResolvedOrigin>();let oldCore:Binding|null=null;
  const resolve=async(s:ResourceSelector)=>{const raw=await this.ports.origin(tx,t,s),origin=originCheck(raw,t,s);if(origin.originEpoch>birth.epoch)fail('ORIGINAL_FUTURE_CLAIM');const existing=resolved.get(origin.fingerprint);if(existing&&canonical(existing)!==canonical(raw))fail('ORIGINAL_ORIGIN_CHANGED');resolved.set(origin.fingerprint,raw!);return origin;};
  if(intent.kind==='Automatic'){automatic=intent.reason;if(d.kind!=='WireIdentity')fail('EVENT_PRODUCER_REQUIRED');}
  else if(intent.kind==='Resource')producer=await resolve(intent.resource);
  else{
   if(d.kind!=='WireIdentity'||d.purpose!=='Event'||!d.event||canonical(d.event.core)!==canonical(intent.core))fail('EVENT_REFERENCE_MISMATCH');
   const found=await this.ports.coreBinding(tx,t,intent.core);if(!found)fail('ORIGINAL_EVENT_BINDING_MISSING');oldCore=checkedBinding(found,t);await this.ports.requireBinding(tx,t,oldCore);if(oldCore.subject.kind!=='TransactionCore'||oldCore.subject.id!==intent.core.id||oldCore.subject.fingerprint!==intent.core.fingerprint||oldCore.sessionAuthorityFingerprint!==session.authorityFingerprint||oldCore.roles.coordinator!==null||oldCore.origins.length!==1)fail('ORIGINAL_EVENT_BINDING_MISMATCH');
   const original=oldCore.origins.find(o=>o.fingerprint===oldCore!.roles.producer);if(!original)fail('ORIGINAL_EVENT_BINDING_MISSING');producer=await resolve({kind:original.kind,reference:{id:original.resourceId,fingerprint:original.resourceFingerprint}});if(canonical(producer)!==canonical(original))fail('ORIGINAL_EVENT_OWNER_CHANGED');
   const creationEpoch=oldCore.subject.creationEpoch;
   if(d.event.offline){if(!intent.coordinator||birth.epoch<=creationEpoch)fail('REPLAY_COORDINATOR_REQUIRED');coordinator=await resolve(intent.coordinator);if(coordinator.kind==='ManualStep'?coordinator.resourceKind!=='Reconnect':coordinator.resourceKind!=='Reset')fail('REPLAY_COORDINATOR_MISMATCH');}
   else if(intent.coordinator!==null||birth.epoch!==creationEpoch||d.event.attemptOrdinal!==1)fail('INITIAL_EVENT_DELIVERY_MISMATCH');
  }
  if(d.kind==='TransactionCore'){if(!producer||intent.kind!=='Resource')fail('EVENT_PRODUCER_REQUIRED');coreProducer(d,producer);}else rpcProducer(d,producer,automatic);
  const origins=[...new Map([producer,coordinator].filter((v):v is Origin=>!!v).map(o=>[o.fingerprint,o])).values()].sort((a,b)=>a.fingerprint.localeCompare(b.fingerprint));if(origins.length>3)fail('ORIGIN_LIMIT');
  // No historicalPlug/Authorize authority is added from earlier observations.
  const check=async(stage:'BeforeWrite'|'AfterWrite'|'BeforeCommit')=>{
   txCheck(tx,this.ports);const currentBirth=await this.ports.birth(tx,t,d);if(currentBirth.transactionIdentity!==tx.identity||fingerprint({...currentBirth,transactionIdentity:null})!==fingerprint({...birth,transactionIdentity:null}))fail('ORIGINAL_BIRTH_CHANGED');const currentSession=await this.ports.session(tx,t);sessionCheck(currentSession,t);if(fingerprint(currentSession)!==sessionFp)fail('ORIGINAL_SESSION_CHANGED');
   const tails:FinalCheck[]=[await this.ports.guard(tx,t,birth,currentSession,null,stage)];
   for(const o of origins){const current=await this.ports.origin(tx,t,{kind:o.kind,reference:{id:o.resourceId,fingerprint:o.resourceFingerprint}});if(canonical(originCheck(current,t,{kind:o.kind,reference:{id:o.resourceId,fingerprint:o.resourceFingerprint}}))!==canonical(o))fail('ORIGINAL_ORIGIN_CHANGED');tails.push(await this.ports.guard(tx,t,birth,currentSession,current!,stage));}
   if(tails.some(tail=>typeof tail!=='function'))fail('MANDATORY_CURRENT_GUARD');for(const tail of tails)if((tail as ()=>unknown)()!==undefined)fail('FINAL_GUARD_NOT_SYNCHRONOUS');return tails;
  };
  await check('BeforeWrite');const subject=await this.ports.writeSubject(tx,t,d,birth);subjectCheck(subject);if(subject.kind!==d.kind||subjectEpoch(subject)!==birth.epoch)fail('SUBJECT_BIRTH_MISMATCH');
  if(d.kind==='TransactionCore'){if(subject.kind!=='TransactionCore'||subject.id!==d.payload.id||subject.fingerprint!==fingerprint(d.payload))fail('SUBJECT_FINGERPRINT_MISMATCH');}
  else{if(subject.kind!=='WireIdentity'||subject.action!==d.action||subject.sender!==d.sender||subject.requestFingerprint!==d.requestFingerprint||subject.controlAlias!==(d.purpose==='Control'?producer!.claimAlias:null)||d.purpose==='Control'&&producer!.originEpoch!==subject.wireEpoch)fail('SUBJECT_ALLOCATION_MISMATCH');const expectedEvent=d.event&&oldCore?.subject.kind==='TransactionCore'?{...d.event,creationEpoch:oldCore.subject.creationEpoch}:null;if(canonical(subject.event)!==canonical(expectedEvent))fail('SUBJECT_EVENT_MISMATCH');if(subject.fingerprint!==fingerprint({action:subject.action,epoch:subject.wireEpoch,sender:subject.sender,requestFingerprint:subject.requestFingerprint,controlAlias:subject.controlAlias}))fail('SUBJECT_FINGERPRINT_MISMATCH');}
  await this.ports.requireBornHere(tx,t,subject,birth);
  const body={format:'local-device201-producer-binding@1' as const,context:t.context,sourceFingerprint:t.sourceFingerprint,executionFence:t.executionFence,birthFingerprint:birth.fingerprint,subject,sessionAuthorityFingerprint:session.authorityFingerprint,origins,roles:{producer:producer?.fingerprint??null,coordinator:coordinator?.fingerprint??null},automaticReason:automatic};const binding=checkedBinding({...body,fingerprint:fingerprint(body)},t);await this.ports.insertBinding(tx,binding);await this.ports.requireBinding(tx,t,binding);await check('AfterWrite');
  let finalTails:FinalCheck[]|null=null;
  this.ports.registerCommitChecks(tx,{afterFenceWait:async()=>{finalTails=null;await this.ports.requireBornHere(tx,t,subject,birth);await this.ports.requireBinding(tx,t,binding);if(oldCore){const current=await this.ports.coreBinding(tx,t,{id:oldCore.subject.id,fingerprint:oldCore.subject.fingerprint});if(!current||canonical(checkedBinding(current,t))!==canonical(oldCore))fail('ORIGINAL_EVENT_BINDING_CHANGED');await this.ports.requireBinding(tx,t,oldCore);}finalTails=await check('BeforeCommit');},checkFresh:()=>{if(!finalTails)fail('FINAL_GUARD_NOT_PREPARED');for(const tail of finalTails)if((tail as ()=>unknown)()!==undefined)fail('FINAL_GUARD_NOT_SYNCHRONOUS');}});
  return freeze({classification:'TransactionLocal' as const,binding});
 }
}
