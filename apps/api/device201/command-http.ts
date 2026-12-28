/** Original same-process owner. No Running adoption, actor injection or worker. */
import type {Scope} from '../store';
import {ControlError} from '../../../packages/contracts/local';
import type {Operation} from '../../../packages/contracts/catalog';
import type {DeviceControlOperation} from '../../../packages/contracts/ocpp201_device_command_http';
import {Device201Validation} from './profile';
import {LiveClock} from './runtime-primitives';
import type {DatabaseFactory} from './source/postgres';
import {SourceFault} from './source/types';
import {originalStartDiagnostic,notifyOriginalStartDenied,type OriginalStartPhase,type OriginalStartDiagnostic,type OriginalStartObserver} from './original-start-diagnostics';
import {admissionSealRows,hash} from './source/policy';
import {PgHistoricalSource} from './results/historical-source';
import {requireCurrentDeviceResourceAccess,type DeviceResourceOperation} from './results/resource-access';
import {queueHeader,queueOriginal,queuedShape} from './worker/maintenance-source';
import {queueKey} from './worker/maintenance-types';
import {PgOriginalWorkerLeases,createOriginalFactoryLifetime,OriginalFactorySupervisor,assertOriginalFactory,assertOriginalFactoryFinishCaller,admitOriginalFactoryCommand,originalFactoryView,type OriginalFactoryLifetime} from './worker/ownership';
import type {OwnershipHandle} from './worker/lease-types';
const routes={reset:'deviceControls201.reset',availability:'deviceControls201.availability','get-variables':'deviceControls201.getVariables','set-variables':'deviceControls201.setVariables'} as const;
type Owner={handle:OwnershipHandle;original:OriginalFactoryLifetime;supervisor:OriginalFactorySupervisor};
type Start={promise:Promise<void>;owner:Owner|null;failed:boolean;diagnostic:OriginalStartDiagnostic|null};
/** No worker/recovery loop: exactly one supervisor belongs to each freshly
 * claimed original actor. Sticky process entries are not production retirement. */
export class OriginalDeviceCommandHost{
 private sessions=new Map<string,Start>();private leases:PgOriginalWorkerLeases;
 constructor(private options:Readonly<{database:DatabaseFactory;validation:Device201Validation;onStartupDenied?:OriginalStartObserver}>){
  if(!options||Reflect.ownKeys(options).some(k=>!['database','validation','onStartupDenied'].includes(String(k)))||typeof options.database!=='function'||!(options.validation instanceof Device201Validation)||options.onStartupDenied!==undefined&&typeof options.onStartupDenied!=='function')throw new SourceFault('ORIGINAL_DEVICE_HOST_COMPOSITION_REQUIRED');
  this.options=Object.freeze({database:options.database,validation:options.validation,onStartupDenied:options.onStartupDenied});this.leases=new PgOriginalWorkerLeases({database:this.options.database});
 }
 private key(workspaceId:string,environmentId:string,runId:string){return JSON.stringify([workspaceId,environmentId,runId]);}
 private async current(scope:Scope,operation:DeviceResourceOperation){return this.options.database(async client=>{let committing=false,acknowledged=false;await client.query('BEGIN');try{
  const access=await requireCurrentDeviceResourceAccess(client,scope,operation);access.checkFresh();committing=true;await client.query('COMMIT');acknowledged=true;access.checkFresh();return access.scope;
 }catch(error){if(!committing&&!acknowledged)await client.query('ROLLBACK').catch(()=>{});if(committing&&!acknowledged)throw new SourceFault('DEVICE_HOST_ACCESS_COMMIT_UNCONFIRMED',true);throw error;}});}
 async startAdmitted(scope:Scope,runId:string,requestId:string):Promise<void>{
  const key=queueKey({workspaceId:scope.workspaceId,environmentId:scope.environmentId,runId}),current=await this.current(scope,'deviceTests201.create'),id=this.key(key.workspaceId,key.environmentId,key.runId),prior=this.sessions.get(id);
  if(prior)return prior.promise;
  if(this.sessions.size>=64)throw new ControlError(409,'ORIGINAL_DEVICE_HOST_CAPACITY','Original local session capacity is exhausted.');
  const entry:Start={promise:null!,owner:null,failed:false,diagnostic:null};let phase:OriginalStartPhase='OriginalTransaction';
  // The entry exists before the first awaited source/claim, and failed/uncertain
  // starts remain sticky. A fresh host cannot adopt an existing Running claim.
  entry.promise=Promise.resolve().then(async()=>{
   const epoch=await this.options.database(async client=>{let committing=false,acknowledged=false;await client.query('BEGIN');try{
    phase='CurrentAdmissionCheck';const first=await requireCurrentDeviceResourceAccess(client,current,'deviceTests201.create'),check=()=>first.checkFresh();
    phase='QueuedHeaderRead';const header=await queueHeader(client,key);phase='QueuedShapeCheck';queuedShape(header);check();
    phase='OriginalAdmissionOwnerCheck';
    if(header.created_by!==first.scope.principal||header.snapshot.authority!==first.scope.authority||header.snapshot.admittedAcr!==(first.scope.acr??null)||header.snapshot.membershipRevision!==first.scope.membershipRevision)throw new ControlError(403,'ACCESS_DENIED','Startup must belong to the original current admission.');
    phase='OriginalSourceRead';const original=await queueOriginal(client,key,header,check);check();
    if(original.operation!=='deviceTests201.create')throw new SourceFault('ORIGINAL_ASSESSED_SESSION_REQUIRED');
    const rows=await new PgHistoricalSource(client,original.context,check).loadAdmission(),seal=admissionSealRows(rows,original.context);check();
    if(hash(seal)!==original.sourceFingerprint)throw new SourceFault('QUEUE_ORIGINAL_SOURCE_CHANGED');
    phase='FinalCurrentAdmissionCheck';const last=await requireCurrentDeviceResourceAccess(client,current,'deviceTests201.create');first.checkFresh();last.checkFresh();committing=true;phase='OriginalPreflightCommit';await client.query('COMMIT');acknowledged=true;phase='OriginalPreflightTail';first.checkFresh();last.checkFresh();return seal.sourceFixture.logicalEpoch;
   }catch(error){if(!committing&&!acknowledged)await client.query('ROLLBACK').catch(()=>{});if(committing&&!acknowledged)throw new SourceFault('DEVICE_HOST_PREFLIGHT_COMMIT_UNCONFIRMED',true);throw error;}});
   phase='AtomicQueuedClaim';const handle=await this.leases.claimQueued(key);phase='OriginalFactoryConstruction';const original=createOriginalFactoryLifetime(this.leases,handle,{database:this.options.database,validation:this.options.validation,clock:new LiveClock(epoch)}),supervisor=new OriginalFactorySupervisor(this.leases,handle,original);
   entry.owner={handle,original,supervisor};
   // start() synchronously arms the original deadline and ownership lanes before
   // startup awaits; the factory independently rechecks original Session authority.
   phase='OriginalSupervisorStartCall';const startup=supervisor.start();phase='OriginalSupervisorStartAwait';await startup;
  }).catch(error=>{entry.failed=true;entry.diagnostic=originalStartDiagnostic(phase,error);notifyOriginalStartDenied(this.options.onStartupDenied,entry.diagnostic);throw error;});
  this.sessions.set(id,entry);return entry.promise;
 }
 view(workspaceId:string,environmentId:string,runId:string){const entry=this.sessions.get(this.key(workspaceId,environmentId,runId));if(!entry)return null;if(!entry.owner)return Object.freeze({phase:entry.failed?'Unavailable' as const:'Claiming' as const,startupDiagnostic:entry.diagnostic});return Object.freeze({phase:originalFactoryView(entry.owner.original).phase,startupDiagnostic:entry.diagnostic});}
 async dispatch(scope:Scope,operation:Operation,suffix:string,input:unknown,key:string,requestId:string){
  const route=/^ocpp201-device\/runs\/([A-Za-z0-9_.-]{1,128})\/controls\/(reset|availability|get-variables|set-variables)$/.exec(suffix);
  if(!route||route[0]!==suffix||operation.method!=='POST'||operation.capability!=='write'||routes[route[2] as keyof typeof routes]!==operation.id)throw new ControlError(404,'NOT_FOUND','Device command not found.');
  const owner=this.sessions.get(this.key(scope.workspaceId,scope.environmentId,route[1]))?.owner;
  if(!owner){await this.current(scope,operation.id as DeviceResourceOperation);throw new ControlError(503,'ORIGINAL_DEVICE_OWNER_UNAVAILABLE','No original local device owner is available. No command was dispatched.');}
  assertOriginalFactory(owner.original,this.leases,owner.handle);
  const value=await admitOriginalFactoryCommand(owner.original,this.leases,owner.handle,scope,operation.id as DeviceControlOperation,input,key,requestId);return {status:202,value};
 }
 async finish(scope:Scope,runId:string,requestId:string):Promise<void>{
  queueKey({workspaceId:scope.workspaceId,environmentId:scope.environmentId,runId});const current=await this.current(scope,'deviceRuns201.finish');
  const owner=this.sessions.get(this.key(current.workspaceId,current.environmentId,runId))?.owner;
  if(!owner)throw new ControlError(503,'ORIGINAL_DEVICE_OWNER_UNAVAILABLE','No original local device owner is available.');
  const check=await assertOriginalFactoryFinishCaller(owner.original,this.leases,owner.handle,current);check();
  // finish synchronously consumes the actual private idle seal before it changes
  // supervisor state. RUNTIME_FINISH_BUSY leaves the existing owner watching.
  await owner.supervisor.finish(requestId);
 }
}
