/** Original internal interfaces; no normative schema body or executable capability. */
export const OCPP201_INTERNAL_PROFILE='local-ocpp201-internal@1';
export const OCPP201_INTERNAL_BASELINE='ocpp201-ed4-errata-2026-11-app15';
export const OCPP201_INTERNAL_PROTOCOL='OCPP 2.0.1';
export const OCPP201_INTERNAL_ACTIONS=['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent'] as const;
export type Ocpp201InternalAction=typeof OCPP201_INTERNAL_ACTIONS[number];
export type Ocpp201Role='Station'|'CSMS';
export type Ocpp201OwnedContext={workspaceId:string;environmentId:string;runId:string;stationId:string};
export type Ocpp201Object=Record<string,unknown>;
export type Ocpp201RpcCode='NotImplemented'|'NotSupported'|'InternalError'|'ProtocolError'|'SecurityError'|'FormatViolation'|'PropertyConstraintViolation'|'OccurrenceConstraintViolation'|'TypeConstraintViolation'|'RpcFrameworkError'|'GenericError';
export type Ocpp201Frame=[2,string,string,Ocpp201Object]|[3,string,Ocpp201Object]|[4,string,Ocpp201RpcCode,string,Ocpp201Object];

export const OCPP201_LOCAL_LIMITS={expandedTextBytes:65536,outstandingRequests:8,sameDirectionCalls:1,queuedCalls:7,messageTimeoutMs:3000,eventAttempts:3,retryBaseMs:1000,maxIdentities:64,maxTransactionEvents:256,maxRegisterWh:1000000000,stepTimeoutMs:30000} as const;

/** Only logical time is mutable. Wall and monotonic clocks are observations. */
export interface Ocpp201Clock {
 wallNowMs():number;
 monotonicNowMs():number;
 logicalNowMs():number;
 logicalNowIso():string;
 advanceLogicalMs(milliseconds:number):void;
}
export type Ocpp201PayloadVerdict={valid:boolean;code:string|null;message:string;issues:readonly {keyword:string;path:string;pathAvailable:boolean;code:string;message:string}[];baselineId:string;buildId:string;schemaId:string;schemaSha256:string;phase:'validator-only';protocolActionsEnabled:false};
export interface Ocpp201ValidationPort {
 validateApprovedAction(context:{protocol:string;baselineId:string;action:string;direction:'Request'|'Response'},payload:unknown):Ocpp201PayloadVerdict;
}

/** Raw frame/ID fields are ephemeral. Recording callbacks must redact first. */
export type Ocpp201WireObservation={
 format:'local-ocpp201-wire-observation@1';role:Ocpp201Role;epoch:number;
 context:Ocpp201OwnedContext;
 direction:'Outbound'|'Inbound';stage:'Written'|'Received'|'Rejected'|'Ignored';
 wallTimestamp:string;monotonicMs:number;logicalTimestamp:string;
 action:string|null;messageId:string|null;frame:Ocpp201Frame|null;
 validation:Ocpp201PayloadVerdict|null;reason:string|null;
};
export type Ocpp201ReplyPlan=
 |{kind:'Result';payload:Ocpp201Object;delayMs?:number}
 |{kind:'Error';code:Ocpp201RpcCode;delayMs?:number}
 |{kind:'Drop'};
export type Ocpp201IncomingContext={epoch:number;messageId:string;wallTimestamp:string;logicalTimestamp:string};
export type Ocpp201CaptureReceipt={frameSequence:string};
export type Ocpp201WrittenProof={messageId:string;epoch:number;writtenAt:string;requestValidation:Ocpp201PayloadVerdict;captureSequence:string|null};
export type Ocpp201CallResult={payload:Ocpp201Object;messageId:string;epoch:number;writtenAt:string;receivedAt:string;requestValidation:Ocpp201PayloadVerdict;responseValidation:Ocpp201PayloadVerdict;requestCaptureSequence?:string|null;responseCaptureSequence?:string|null};
export type Ocpp201CallOptions={deadlineMonotonicMs?:number;beforeDispatch?:()=>Promise<void>;onWritten?:(proof:Ocpp201WrittenProof)=>Promise<void>};
export interface Ocpp201PeerPort {
 readonly role:Ocpp201Role;
 readonly epoch:number;
 readonly isOpen:boolean;
 readonly context:Ocpp201OwnedContext;
 call(action:Ocpp201InternalAction,payload:Ocpp201Object,options?:Ocpp201CallOptions):Promise<Ocpp201CallResult>;
 close(reason?:string):Promise<void>;
}
export interface Ocpp201PeerHooks {
 beforeDispatch?:()=>Promise<void>;
 observe?:(observation:Ocpp201WireObservation)=>Promise<void|Ocpp201CaptureReceipt>;
 onCall?:(action:Ocpp201InternalAction,payload:Ocpp201Object,context:Ocpp201IncomingContext)=>Promise<Ocpp201ReplyPlan>;
 onClosed?:(reason:string)=>void;
}

export type Ocpp201BootChoice={status:'Accepted'|'Pending'|'Rejected';intervalSeconds:number};
export type Ocpp201LocalIdentity={alias:string;decision:'Accepted'|'Blocked'|'Invalid'|'Expired'|'Unknown';validUntil:string|null;cacheExpiry:string|null;evseIds:readonly number[]|null};
export type Ocpp201Fixture={
 format:'local-ocpp201-reference@1';profile:typeof OCPP201_INTERNAL_PROFILE;
 bootResponses:readonly Ocpp201BootChoice[];identities:readonly Ocpp201LocalIdentity[];
 logicalEpoch:string;meterUnit:'Wh'|'kWh';initialEnergyWh:number;
};

/** Safe logical core; raw wire token/message/transaction IDs are excluded. */
export type Ocpp201MeterSample={timestamp:string;energyWh:number;context:'Transaction.Begin'|'Sample.Periodic'|'Transaction.End'};
export type Ocpp201EventCore={
 format:'local-ocpp201-event-core@1';id:string;transactionAlias:string;
 eventType:'Started'|'Updated'|'Ended';seqNo:number;timestamp:string;triggerReason:string;
 chargingState:string;identityAlias:string|null;stoppedReason:string|null;
 samples:readonly Ocpp201MeterSample[];
};
export type Ocpp201EventAttempt={coreId:string;attemptAlias:string;ordinal:number;epoch:number;offline:boolean;wallTimestamp:string;logicalTimestamp:string;outcome:'Prepared'|'Written'|'Acknowledged'|'RpcRejected'|'TimedOut'|'Unconfirmed';responsePermission:'Accepted'|'Rejected'|'Unknown';sourceFrameSequence?:string|null};
export interface Ocpp201EventJournal {
 /** Must commit before delivery. Production provides durable storage explicitly. */
 appendCore(core:Ocpp201EventCore):Promise<void>;
 appendAttempt(attempt:Ocpp201EventAttempt):Promise<void>;
}
/** The integration owns private reconstruction material, never public DTOs. */
export interface Ocpp201IdentityPort {
 nextMessageId():string;
 wireToken(alias:string):{idToken:string;type:'Local'};
 wireTransactionId(transactionAlias:string):string;
}
export type Ocpp201LifecycleObservation={kind:string;logicalTimestamp:string;wallTimestamp:string;registration:'Unknown'|'Accepted'|'Pending'|'Rejected';transactionAlias:string|null;seqNo:number|null;delivery:'None'|'Queued'|'Written'|'Acknowledged'|'Unconfirmed';meaning:string};
export interface Ocpp201LifecycleHooks {
 beforeDispatch?:()=>Promise<void>;
 observe?:(observation:Ocpp201LifecycleObservation)=>Promise<void>;
}
