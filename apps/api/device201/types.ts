/** Original isolated device core, not an advertised capability. */
export const PROFILE='local-ocpp201-device-controls@1';
export const BASELINE='ocpp201-ed4-errata-2026-11-app15';
export const ACTIONS=['Reset','ChangeAvailability','GetVariables','SetVariables'] as const;
export type Action=typeof ACTIONS[number];
export function assertAction(value:unknown):asserts value is Action{if(!ACTIONS.includes(value as Action))throw new DeviceFault('ACTION_UNSUPPORTED');}
export const LIMITS={rpcMs:3000,stepMs:30000,runMs:300000,batch:16,controls:32,events:256,attempts:3,requestBytes:16384,maxWh:1000000000,maxEpoch:999999} as const;
/** written is an uncertain-send observation from a trusted transport port only;
 * it is never request input or a replacement for a validated capture receipt. */
export class DeviceFault extends Error{constructor(public code:string,public readonly written=false){super(code);this.name='DeviceFault';}}
export type Context={workspaceId:string;environmentId:string;runId:string;stationId:string};
export type JsonObject=Record<string,any>;
export type SourceRef={kind:string;id:string;fingerprint:string;classification:'VolatileFixture'|'RetainedPort'};
export interface JournalPort{append(kind:string,id:string,payload:unknown):Promise<SourceRef>}
export interface ClockPort{monotonicMs():number;logicalIso():string}
export type GuardStage='Admit'|'Prewrite'|'Receive'|'ReplyWritten'|'Effect'|'Deferred';
/** Immutable logical command origin, never an RPC ID or a caller authority claim. */
export type CommandAuthorityBinding=Readonly<{coreId:string;epoch:number}>;
export function commandAuthorityBinding(value:CommandAuthorityBinding):CommandAuthorityBinding{if(!value||Object.keys(value).sort().join(',')!=='coreId,epoch'||!/^control-[1-9][0-9]{0,2}$/.test(value.coreId))throw new DeviceFault('AUTHORITY_BINDING_INVALID');epoch(value.epoch);return Object.freeze({coreId:value.coreId,epoch:value.epoch});}
export interface AuthorityPort{assert(operation:string,capability:'write',stage:GuardStage,context:Context,binding:CommandAuthorityBinding):Promise<void>}
export interface SchemaPort{assert(action:Action,direction:'Request'|'Response',payload:unknown):void;readonly classification:'ControlledBoundary'|'QualifiedPort'}
export type Target={kind:'Station'}|{kind:'Evse';evse:1}|{kind:'Connector';evse:1;connector:1};
export type SettingAlias='IndicatorEnabled'|'OutputLimit'|'StartupMode'|'ImmutableLabel'|'GetItemLimit'|'SetItemLimit'|'GetByteLimit'|'SetByteLimit';
export type Attr='Actual'|'Target'|'MinSet'|'MaxSet';
export type Item={setting:SettingAlias;attribute?:Attr};
export type WriteItem=Item&{value:boolean|number|'Eco'|'Normal'};
export type Command={kind:'Reset';mode:'Immediate'|'OnIdle';target:{kind:'Station'}}|{kind:'Availability';state:'Operative'|'Inoperative';target:Target}|{kind:'ReadSettings';items:Item[]}|{kind:'WriteSettings';items:WriteItem[]};
export const OPERATIONS={Reset:'deviceControls201.reset',ChangeAvailability:'deviceControls201.availability',GetVariables:'deviceControls201.getVariables',SetVariables:'deviceControls201.setVariables'} as const;
export type CallMeta=Readonly<{context:Context;profile:typeof PROFILE;epoch:number;coreId:string}>;
export type ReplyPlan={payload:JsonObject;afterWritten?:(source:SourceRef)=>Promise<void>};
export type WrittenProof={context:Context;epoch:number;coreId:string;source:SourceRef};
export interface ControlPeer{readonly context:Context;readonly profile:string;readonly epoch:number;readonly isOpen:boolean;call(action:Action,payload:JsonObject,meta:CallMeta,options:{deadline:number;beforeWrite:()=>Promise<void>;onWritten:(proof:WrittenProof)=>Promise<void>}):Promise<{payload:JsonObject;context:Context;epoch:number;coreId:string;source:SourceRef}>}
export type TxCore={format:'local-device201-transaction-core@1';id:string;transactionAlias:string;eventType:'Started'|'Updated'|'Ended';seqNo:number;timestamp:string;energyWh:number;triggerReason:string;stoppedReason:string|null;begin:{timestamp:string;energyWh:number}};
export type TxAttempt={coreId:string;ordinal:number;attemptAlias:string;epoch:number;offline:boolean;outcome:'Prepared'|'Written'|'Acknowledged'|'TimedOut'|'Unconfirmed';source:SourceRef|null};
export interface EventPeer{send(core:TxCore,context:Context,epoch:number,offline:boolean,deadline:number,onWritten:(source:SourceRef)=>Promise<void>):Promise<{accepted:boolean;source:SourceRef}>}
export interface BaseStatePort{assertReady(context:Context,epoch:number):void}
export interface PlatformPort{sendStatus(status:'Available'|'Occupied'|'Unavailable',meta:CallMeta):Promise<SourceRef>;reboot(meta:CallMeta,nextEpoch:number):Promise<{context:Context;epoch:number;registration:'Accepted'|'Pending'|'Rejected';source:SourceRef}>}
export function sameContext(a:Context,b:Context):boolean{return !!a&&!!b&&Object.keys(a).sort().join(',')==='environmentId,runId,stationId,workspaceId'&&Object.keys(b).sort().join(',')==='environmentId,runId,stationId,workspaceId'&&(['workspaceId','environmentId','runId','stationId'] as const).every(k=>a[k]===b[k]);}
export function contextCopy(value:Context):Context{if(!value||!sameContext(value,value)||Object.values(value).some(v=>typeof v!=='string'||!/^[A-Za-z0-9_.-]{1,128}$/.test(v)))throw new DeviceFault('CONTEXT_INVALID');return Object.freeze({...value});}
export function object(value:unknown):value is JsonObject{return value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);}
export function closed(value:unknown,keys:string[]):asserts value is JsonObject{if(!object(value)||Object.keys(value).some(k=>!keys.includes(k)))throw new DeviceFault('PROFILE_FIELDS_UNSUPPORTED');}
export function freeze<T>(value:T):T{if(value&&typeof value==='object'){for(const item of Object.values(value as any))freeze(item);Object.freeze(value);}return value;}
export function wholeWh(value:number):number{if(!Number.isSafeInteger(value)||value<0||value>LIMITS.maxWh)throw new DeviceFault('METER_UNSUPPORTED');return value;}
export function epoch(value:number):void{if(!Number.isSafeInteger(value)||value<1||value>LIMITS.maxEpoch)throw new DeviceFault('EPOCH_INVALID');}
