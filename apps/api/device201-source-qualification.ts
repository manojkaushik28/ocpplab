import type {SessionAuthorityHook} from './device201/authority/capture';
/** Native source qualification only; explicit owned PG, no API or protocol dispatch. */
import {readFileSync,realpathSync,lstatSync} from 'node:fs';import {Client} from 'pg';
import {PgDeviceRepository,type DatabaseFactory} from './device201/source/postgres';import {DeviceSourceStore} from './device201/source/store';
import {OriginalDeviceIdentityPort,loadLiveDeviceIdentities} from './device201/private_identity';
import {initializeDeviceProfile,createDeviceSession} from './device201/admission';
import {verifyScope} from './store';
import {SourceFault,PROFILE,BASELINE,RECEIPT,type CurrentGuard,type ValidatorPort,type PrivateIdentityPort,type SourceSeal} from './device201/source/types';
import {closed,canonical} from './device201/source/policy';import {parseOcpp201Frame} from './ocpp201_transport';
import {Ocpp201Validation} from './ocpp201_validation';import {Device201Validation} from './device201/profile';
function fail():never{throw new SourceFault('OWNED_FIXTURE_REQUIRED');}

const qualificationAuthority:SessionAuthorityHook=Object.freeze({capture:async()=>{throw new SourceFault('QUALIFICATION_AUTHORITY_UNAVAILABLE');},requireOriginal:async()=>{throw new SourceFault('QUALIFICATION_AUTHORITY_UNAVAILABLE');}});
async function main(){
 const argv=process.argv.slice(2);if(argv.length!==4)fail();const port=Number(argv[0]);if(!Number.isSafeInteger(port)||port<1024||port>65535||[55439,8792,8787,18881,8025,61010,61011,61012,61110,61111,61112,61113,61114,61115,61410,61411,61412,61413,61414,61415].includes(port))fail();
 const inputPath=realpathSync(argv[1]);if(lstatSync(argv[1]).isSymbolicLink()||lstatSync(inputPath).size>8388608||!inputPath.includes('/.local/dev046-canonical-source/')&&!inputPath.includes('/.local/qualification/dev046-source-'))fail();const input=JSON.parse(readFileSync(inputPath,'utf8'));closed(input,['context','fence','expectedPgdata','operations']);if(typeof input.expectedPgdata!=='string'||!input.expectedPgdata.includes('/.local/qualification/dev046-source-')||lstatSync(input.expectedPgdata).isSymbolicLink()||!lstatSync(input.expectedPgdata).isDirectory()||!Array.isArray(input.operations)||input.operations.length<1||input.operations.length>64)fail();const pgdata=realpathSync(input.expectedPgdata);
 const factory:DatabaseFactory=async body=>{const client=new Client({host:'127.0.0.1',port,user:'lab',database:'ev_charging_lab_test',connectionTimeoutMillis:3000,statement_timeout:3000,idle_in_transaction_session_timeout:5000});await client.connect();try{if((await client.query('SHOW data_directory')).rows[0].data_directory!==pgdata)fail();return await body(client);}finally{await client.end();}};
 const original=new Ocpp201Validation(argv[2]),profile=new Device201Validation(original,argv[3],argv[3]+'/docs/standards/ocpp201-device-action-selection.json');
 const validator:ValidatorPort={classification:'QualifiedPort',validate:async(raw,action,seal)=>{const frame=parseOcpp201Frame(canonical(raw));if(!frame)throw new SourceFault('FRAME_INVALID');if(frame[0]===4)return {valid:true,kind:'RpcErrorEnvelope',faultCode:null,schemaId:null,schemaPath:null,schemaSha256:null,buildId:original.provenance.buildId,manifestSha256:original.provenance.manifestSha256,profile:PROFILE,baseline:BASELINE,receiptSha256:RECEIPT};const direction=frame[0]===2?'Request':'Response',payload=frame[0]===2?frame[3]:frame[2],result=profile.validateAction({protocol:'OCPP 2.0.1',baselineId:BASELINE,profile:PROFILE,action,direction},payload);return {valid:result.valid,kind:'PayloadSchema',faultCode:result.valid?null:'PAYLOAD_SCHEMA_INVALID',schemaId:result.schemaId,schemaPath:'schemas/'+action+direction+'.json',schemaSha256:result.schemaSha256,buildId:result.buildId,manifestSha256:original.provenance.manifestSha256,profile:PROFILE,baseline:BASELINE,receiptSha256:RECEIPT};}};
 // This is an actual SQL membership guard fixture, NOT the final realaccount,
 // credential-generation/current-service-owner or released-operation guard.
 const guard:CurrentGuard=async(tx,seal,stage,subject)=>{if(tx.authority.kind!=='PostgreSQL')fail();const command=subject.controlAlias?await tx.command(subject.controlAlias):null;if(subject.controlAlias&&(!command||command.epoch!==subject.epoch))throw new SourceFault('ORIGINAL_COMMAND_AUTHORITY_MISSING');const owner=command?.ownerPrincipal??(await tx.authority.client.query('SELECT created_by FROM evlab.runs WHERE(workspace_id,environment_id,id)=($1,$2,$3)',[seal.context.workspaceId,seal.context.environmentId,seal.context.runId])).rows[0]?.created_by;if(typeof owner!=='string')throw new SourceFault('CURRENT_AUTHORITY_UNAVAILABLE');const rows=(await tx.authority.client.query('SELECT role FROM evlab.members WHERE workspace_id=$1 AND identity=$2 AND active=true FOR SHARE',[seal.context.workspaceId,owner])).rows;if(rows.length!==1||rows[0].role==='Viewer')throw new SourceFault('CURRENT_AUTHORITY_UNAVAILABLE');};
 // Original canonical private source adapter. No caller seed or reconstructed
 // defaults; all raw wire identities stay in memory or the private SQL mapping.
 const identities:PrivateIdentityPort=new OriginalDeviceIdentityPort(input.context);
 const repo=new PgDeviceRepository(factory),store=new DeviceSourceStore(input.context,input.fence,repo,guard,validator,identities,async()=>{throw new SourceFault('CURRENT_CONNECTION_PROOF_UNAVAILABLE');});const results:any[]=[];

 async function identityContext(action:string,variant:string){
  if(!['Authorize','TransactionEvent'].includes(action)||!['Selected','EmptyEvse','DuplicateEvse','ForeignEvse','InvalidCache','PersonalExtra'].includes(variant))throw new SourceFault('IDENTITY_SCENARIO_INVALID');
  const loaded=await repo.atomic(input.context,input.fence,async tx=>{const current=async()=>{const rows=await tx.loadAdmission();await guard(tx,rows.payload as SourceSeal,'Before',{kind:'IdentityLoad',id:'identity',controlAlias:null,epoch:null});};const live=await loadLiveDeviceIdentities(tx,input.context,input.fence,current),rows=await tx.loadAdmission();return {live,seal:rows.payload as SourceSeal};});
  const fixture=loaded.seal.sourceFixture,identity=fixture.identities[0];if(!identity||identity.decision!=='Accepted'||identity.validUntil!==null)throw new SourceFault('IDENTITY_SCENARIO_SOURCE');
  const timestamp=new Date(Date.parse(fixture.logicalEpoch)+1000).toISOString(),token=loaded.live.wireToken(identity.alias),rawId=loaded.live.nextMessageId();let request:any={idToken:token};
  if(action==='TransactionEvent'){
   const core={format:'local-device201-transaction-core@1',id:'device-event-1',transactionAlias:'tx-1',eventType:'Started',seqNo:0,timestamp,energyWh:fixture.initialEnergyWh,triggerReason:'Authorized',stoppedReason:null,begin:{timestamp,energyWh:fixture.initialEnergyWh}};
   await store.append('TransactionCore','device-event-1',core);
   request={eventType:'Started',timestamp,triggerReason:'Authorized',seqNo:0,offline:false,transactionInfo:{transactionId:loaded.live.wireTransactionId('tx-1'),chargingState:'Charging'},evse:{id:1,connectorId:1},idToken:token,meterValue:[{timestamp,sampledValue:[{value:fixture.initialEnergyWh,context:'Transaction.Begin',measurand:'Energy.Active.Import.Register',unitOfMeasure:{unit:'Wh'}}]}]};
  }
  await store.registerAllocatedWire(rawId,action,1,'Station',request);
  const observe=async(role:'Station'|'CSMS',direction:'Outbound'|'Inbound',type:2|3,payload:any)=>store.observe({context:input.context,role,direction,stage:direction==='Outbound'?'Written':'Received',epoch:1,action,wallTimestamp:timestamp,logicalTimestamp:timestamp,frame:type===2?[2,rawId,action,payload]:[3,rawId,payload]});
  const stationRequest=await observe('Station','Outbound',2,request);await observe('CSMS','Inbound',2,request);
  const response:any={idTokenInfo:{status:'Accepted',...(identity.evseIds===null?{}:{evseId:[...identity.evseIds]}),...(identity.cacheExpiry===null?{}:{cacheExpiryDateTime:identity.cacheExpiry})}};
  if(variant==='EmptyEvse')response.idTokenInfo.evseId=[];
  if(variant==='DuplicateEvse')response.idTokenInfo.evseId=[1,1];
  if(variant==='ForeignEvse')response.idTokenInfo.evseId=[2];
  if(variant==='InvalidCache')response.idTokenInfo.cacheExpiryDateTime='not-a-date';
  if(variant==='PersonalExtra')response.idTokenInfo.groupIdToken={idToken:'OMIT_PRIVATE_GROUP',type:'Local'};
  await observe('CSMS','Outbound',3,response);const received=await observe('Station','Inbound',3,response);
  const row=await repo.atomic(input.context,input.fence,tx=>tx.get('DeviceFrame',received.source.id));if(!row?.payload)throw new SourceFault('ORIGINAL_PAYLOAD_MISSING');const retained=row.payload as any;
  const requestProof=await store.requireFrame(stationRequest.source,{role:'Station',direction:'Outbound',stage:'Written',epoch:1,action,type:2,schemaValid:true});
  let proofAccepted=false,proofCode:string|null=null;
  try{await store.requireFrame(received.source,{role:'Station',direction:'Inbound',stage:'Received',epoch:1,action,type:3,schemaValid:true});proofAccepted=true;}catch(error){if(!(error instanceof SourceFault)||error.code!=='FRAME_SOURCE_MISMATCH')throw error;proofCode=error.code;}
  if(proofAccepted!==(variant==='Selected'))throw new SourceFault('IDENTITY_SCENARIO_PROOF_MISMATCH');
  return {action,variant,originalIdentityAlias:identity.alias,requestSource:requestProof.source,requestPayload:requestProof.frame.payload,responseSource:received.source,responsePayload:retained.payload,projection:retained.projection,omissions:retained.omissions,schemaValid:retained.validation.valid,proofAccepted,proofCode,classification:'ActualOriginalPrivateSeedMembershipOnly',protocolActionsDispatched:0};
 }
 for(const item of input.operations){closed(item,['kind'],['name','id','payload','action','rawId','epoch','sender','origin','ref','match','source','phase','expectedRevision','variant']);let value:unknown;
  if(item.kind==='admitOnly'){value=await factory(async client=>{const scope=await verifyScope(client,'engineer',input.context.workspaceId,input.context.environmentId);if(scope.role!=='Operator')throw new SourceFault('CURRENT_AUTHORITY_UNAVAILABLE');const gate=async(currentClient:Client,current:typeof scope,operation:string)=>{if(!['deviceProfile201.initialize','deviceRuns201.create'].includes(operation))fail();const actual=await verifyScope(currentClient,current.principal,current.workspaceId,current.environmentId);if(actual.role!=='Operator')throw new SourceFault('CURRENT_AUTHORITY_UNAVAILABLE');};await initializeDeviceProfile(client,scope,'source-fixture-profile', 'source-fixture-profile',profile,gate);return createDeviceSession(client,scope,item.payload,'source-fixture-'+input.context.stationId,'source-fixture-admission',profile,gate,qualificationAuthority);});}
  else if(item.kind==='identityContext')value=await identityContext(item.action,item.variant);
  else if(item.kind==='beginFirstExecution')value=await repo.beginFirstExecution(input.context,input.fence,guard);
  else if(item.kind==='transitionRuntime')value=await repo.transitionRuntime(input.context,input.fence,item.expectedRevision,item.phase,guard);
  else if(item.kind==='append')value=await store.append(item.name,item.id,item.payload);
  else if(item.kind==='allocate')value=await store.registerAllocatedWire(item.rawId,item.action,item.epoch,item.sender,item.payload,item.origin??null);
  else if(item.kind==='capture')value=await store.observe(item.payload);
  else if(item.kind==='requireEntry')value=await store.requireEntry(item.name,item.id);
  else if(item.kind==='bind')value=await store.bindAllocatedControl(item.ref,item.rawId,item.action,item.payload);
  else if(item.kind==='receivedControl')value=await store.requireReceivedControl(item.ref);
  else if(item.kind==='replyPlan')value=await store.recordReplyPlan(item.ref,item.payload);
  else if(item.kind==='written')value=await store.requireWrittenControl(item.ref,item.source);
  else if(item.kind==='replyWritten')value=await store.recordReplyWritten(item.ref,item.source);
  else if(item.kind==='response')value=await store.requireReceivedResponse(item.ref,item.source,item.payload);
  else if(item.kind==='requireFrame')value=await store.requireFrame(item.ref,item.match);
  else throw new SourceFault('FIXTURE_OPERATION_UNSUPPORTED');
  // The source proof contains safe aliases only. Never print SQL/private map,
  // raw observation, error text, original identity seed or wire identifiers.
  results.push({kind:item.kind,value});
 }
 console.log(JSON.stringify({ok:true,fixture:'SyntheticAdmissionMembershipOnly',protocolActionsDispatched:0,profile:PROFILE,baseline:BASELINE,receiptSha256:RECEIPT,results}));
}
void main().catch(error=>{console.log(JSON.stringify({ok:false,code:error instanceof SourceFault?error.code:'NATIVE_FIXTURE_UNAVAILABLE',protocolActionsDispatched:0}));process.exitCode=2;});
