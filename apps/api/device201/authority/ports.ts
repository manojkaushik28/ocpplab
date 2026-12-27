/** Original proposal only; no released routes, catalog or default auth service. */
import type {Context,CommandAuthorityBinding,SourceRef} from '../types';
import type {Device201CommandInput,Device201StepInput,Device201SessionInput,Device201SessionRequest} from '../../../../packages/contracts/ocpp201_device';
export type Kind='Session'|'Command'|'ManualStep';
export type Operation='deviceTests201.create'|'deviceRuns201.create'|'deviceRuns201.step'|'deviceControls201.reset'|'deviceControls201.availability'|'deviceControls201.getVariables'|'deviceControls201.setVariables';
export type AuthoritySnapshot=Readonly<{
 format:'local-device201-original-authority@1';kind:Kind;context:Context;
 resourceId:string;principal:string;membershipRevision:number;acr:string;
 authorityRef:string;authorityKind:'HumanSession'|'DeveloperCredential';referenceFingerprint:string;
 accountSecurityRevision:number|null;operation:Operation;capability:'write';
 sourceFingerprint:string;requestFingerprint:string;
}>;
export type AuthorityAnchor=Readonly<Pick<AuthoritySnapshot,'kind'|'context'|'resourceId'|'principal'|'membershipRevision'|'operation'|'sourceFingerprint'|'requestFingerprint'|'authorityKind'|'referenceFingerprint'|'accountSecurityRevision'>>;
export type AuthorityRecord=Readonly<{snapshot:AuthoritySnapshot;anchor:AuthorityAnchor;fingerprint:string;recordedAt:string}>;
/** Internal resource refs; never authority/private identity fields in a public DTO. */
export type ResourceRef=Readonly<{id:string;fingerprint:string}>;
export type CommandResourceRef=ResourceRef;
export type OriginalStepRef=ResourceRef;
export type RequestBody=Device201SessionRequest|Device201CommandInput|Device201StepInput;
export type OriginalResource=Readonly<{
 kind:Kind;context:Context;reference:ResourceRef;request:RequestBody;
 requestFingerprint:string;sourceFingerprint:string;authorityFingerprint:string;
 admissionOrdinal:number|null;
}>;
export type OriginalClaim=Readonly<{
 kind:'Command'|'ManualStep';context:Context;resourceId:string;
 resourceFingerprint:string;authorityFingerprint:string;executionFence:string;
 originEpoch:number;alias:string;recordedAt:string;
}>;
export type Ticket=Readonly<{context:Context;executionFence:string;sourceFingerprint:string}>;
export type Stage='Admit'|'Prewrite'|'Receive'|'ReplyWritten'|'AfterAwait'|'Effect'|'Deferred'|'BeforeCommit';
export type LiveScope=Readonly<{principal:string;workspaceId:string;environmentId:string;role:'Administrator'|'Operator'|'Viewer';membershipRevision:number;acr:string;authorityRef:string}>;
export type HumanLease=Readonly<{kind:'HumanSession';principal:string;referenceFingerprint:string;acr:string;expiresAt:number;securityRevision:number}>;
export type CredentialLease=Readonly<{principal:string;authorityRef:string;id:string;generation:number;expiresAtMs:number;roleCeiling:'Operator';scopes:readonly string[];operations:readonly string[]}>;
export type CatalogEntry=Readonly<{id:string;method:string;path:string;capability:string}>;
export interface CatalogPort{readonly classification:'CompiledCatalog'|'ControlledFixture';find(operation:Operation):CatalogEntry|null;}
/** These are trusted internal adapters, not caller-supplied request DTO fields. */
export interface LiveAuthorityPort{
 readonly classification:'EstablishedAuth'|'ControlledFixture';
 scope(original:AuthoritySnapshot):Promise<LiveScope>;
 /** Reuse existing checkAuthority; this is not replaced by the proof reader. */
 checkHuman(original:AuthoritySnapshot,admin:boolean):Promise<void>;
 /** Synchronous fresh registry proof AFTER awaited checks; no raw ref/token. */
 humanProof(original:AuthoritySnapshot):HumanLease|null;
 credential(original:AuthoritySnapshot):Promise<CredentialLease>;
 serviceOwner(principal:string):Promise<void>;
 nowMs():number;
}
export interface AuthorityTransaction{
 readonly classification:'PostgreSQL'|'ControlledFixture';
 session(context:Context):Promise<AuthorityRecord|null>;
 authority(context:Context,kind:Kind,resourceId:string):Promise<AuthorityRecord|null>;
 resource(context:Context,kind:'Command'|'ManualStep',reference:ResourceRef):Promise<OriginalResource|null>;
 commandOrigin(ticket:Ticket,binding:CommandAuthorityBinding):Promise<OriginalClaim|null>;
 stepOrigin(ticket:Ticket,reference:OriginalStepRef):Promise<OriginalClaim|null>;
 /** Must load actual scoped run/source/fence/reservation/deadline/cancel rows. */
 assertRun(ticket:Ticket,session:AuthorityRecord,stage:Stage,wireEpoch:number|null):Promise<void>;
 /** Independent stored resource/command/fixture anchors; no body-only proof. */
 assertResource(ticket:Ticket,resource:OriginalResource,authority:AuthorityRecord,stage:Stage):Promise<void>;
}
export interface OriginalAuthorityPort{
 assertSession(tx:AuthorityTransaction,ticket:Ticket,stage:Stage,wireEpoch?:number|null):Promise<void>;
 assertCommand(tx:AuthorityTransaction,ticket:Ticket,binding:CommandAuthorityBinding,stage:Stage,wireEpoch:number):Promise<void>;
 assertStep(tx:AuthorityTransaction,ticket:Ticket,reference:OriginalStepRef,stage:Stage,wireEpoch:number):Promise<void>;
}
/** Future admission ports own transaction+final check; not implemented by this spec. */
export interface AuthorityAdmissionPort{
 sealSession(request:Device201SessionRequest,server:LiveScope,source:Readonly<{context:Context;sourceFingerprint:string}>):Promise<AuthorityRecord>;
 admitCommand(ticket:Ticket,input:Device201CommandInput,server:LiveScope):Promise<CommandResourceRef>;
 admitStep(ticket:Ticket,input:Device201StepInput,server:LiveScope):Promise<OriginalStepRef>;
 claimStep(ticket:Ticket,reference:OriginalStepRef,wireEpoch:number):Promise<Readonly<{step:Device201StepInput['step'];source:SourceRef;claim:OriginalClaim}>>;
}
