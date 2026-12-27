import type {RuntimeNewWorkSeal} from './runtime-new-work';
/** Original separate-profile interfaces. Wire fields remain ephemeral. */
import type {Ocpp201Clock,Ocpp201Frame,Ocpp201PayloadVerdict,Ocpp201Role,Ocpp201IdentityPort,Ocpp201OwnedContext,Ocpp201CallOptions,Ocpp201CallResult,Ocpp201RpcCode,Ocpp201WireObservation,Ocpp201Object} from '../../../packages/contracts/ocpp201_runtime';
import type {SourceRef} from './types';
import type {Device201Validation,DeviceAction} from './profile';
export type DeviceCaptureReceipt={frameSequence:string;source:SourceRef};
/** Diagnostic references never stand in for captured frames or Written proof. */
export type DeviceObservationReceipt=DeviceCaptureReceipt|{diagnostic:SourceRef};
export type DeviceIncoming={context:Ocpp201OwnedContext;epoch:number;messageId:string;wallTimestamp:string;logicalTimestamp:string;requestSource:SourceRef};
export type DeviceReplyPlan={kind:'Result';payload:Ocpp201Object;delayMs?:number;afterWritten?:(proof:{context:Ocpp201OwnedContext;epoch:number;messageId:string;writtenAt:string;source:SourceRef})=>Promise<void>}|{kind:'Error';code:Ocpp201RpcCode;delayMs?:number}|{kind:'Drop'};
export type DeviceCallOptions=Ocpp201CallOptions&{onAllocated?:(messageId:string)=>Promise<void>};
export type DeviceCallResult=Ocpp201CallResult&{requestSource:SourceRef;responseSource:SourceRef};
export interface DevicePeerHooks{
 beforeDispatch:()=>Promise<void>;
 observe:(observation:Ocpp201WireObservation)=>Promise<DeviceObservationReceipt>;
 onReceive:(action:DeviceAction,payload:Ocpp201Object,context:DeviceIncoming)=>Promise<void>;
 onCall:(action:DeviceAction,payload:Ocpp201Object,context:DeviceIncoming)=>Promise<DeviceReplyPlan>;
 onReplyWritten:(action:DeviceAction,context:DeviceIncoming,source:SourceRef)=>Promise<void>;
 onClosed?:(reason:string)=>void;
}
export type DevicePeerConfiguration={newWorkSeal?:RuntimeNewWorkSeal;protocol:string;baselineId:string;profile:string;role:Ocpp201Role;stationIdentity:string;epoch:number;context:Ocpp201OwnedContext;validation:Device201Validation;clock:Ocpp201Clock;identities:Ocpp201IdentityPort;hooks:DevicePeerHooks;messageIds?:Set<string>};
export interface DevicePeerPort{readonly role:Ocpp201Role;readonly epoch:number;readonly isOpen:boolean;readonly context:Ocpp201OwnedContext;call(action:DeviceAction,payload:Ocpp201Object,options?:DeviceCallOptions):Promise<DeviceCallResult>;close(reason?:string):Promise<void>}
