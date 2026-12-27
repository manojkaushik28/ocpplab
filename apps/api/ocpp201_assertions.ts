/** Pure original evidence comparisons. No DB, transport or private validator imports. */
import {createHash} from 'node:crypto';
import {suite201Input,type Suite201Input,type Assertion201} from '../../packages/contracts/ocpp201_resources';
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE,OCPP201_INTERNAL_ACTIONS as ACTIONS} from '../../packages/contracts/ocpp201_runtime';
import type {Ocpp201EventCore,Ocpp201EventAttempt} from '../../packages/contracts/ocpp201_runtime';
import type {Step201Receipt} from './ocpp201_execution';
export type Assertion201Scope={workspaceId:string;environmentId:string;runId:string};
export type Assertion201SchemaIdentity={schemaId:string;schemaPath:string;schemaSha256:string};
export type Assertion201Validator={buildId:string;manifestSha256:string;schemas:Record<string,Assertion201SchemaIdentity>};
export type Assertion201ValidationReference={revision:string;baseline:string;kind:'payload-schema'|'rpc-error-envelope'|'unsupported-action';schemaId:string|null;schemaPath:string|null;schemaSha256:string|null;buildId:string;manifestSha256:string};
export type Assertion201Frame={scope:Assertion201Scope;sequence:string;epoch:string;captureOrdinal:string;direction:'out'|'in';captureRole:'Station';captureStage:'Written'|'Received';action:string;wire:unknown[];schemaValid:boolean;schemaFaultCode:string|null;validationReference:Assertion201ValidationReference;capturedAt:string};
export type Assertion201Core={scope:Assertion201Scope;coreId:string;fingerprint:string;payload:Ocpp201EventCore};
export type Assertion201Attempt={scope:Assertion201Scope;recordId:string;fingerprint:string;payload:Ocpp201EventAttempt};
export type Assertion201Checkpoint={scope:Assertion201Scope;id:string;fingerprint:string;receipt:Step201Receipt};
export type Assertion201Dataset={format:'local-ocpp201-assertion-input@1';scope:Assertion201Scope;protocol:typeof PROTOCOL;baselineId:typeof BASELINE;profile:typeof PROFILE;suite:Suite201Input;suiteFingerprint:string;validator:Assertion201Validator;checkpoint:Assertion201Checkpoint;source:{state:'Available'|'Expired'|'Unavailable';complete:boolean};frames:Assertion201Frame[];cores:Assertion201Core[];attempts:Assertion201Attempt[]};
export type Assertion201EvidenceRef={kind:'Checkpoint'|'Fixture'|'Frame'|'EventCore'|'EventAttempt';id:string;fingerprint:string};
export type Assertion201Result={format:'local-ocpp201-assertion-result@1';policy:'local-ocpp201-assertions@1';checkId:string;title:string;description:string;afterStep:number;subject:string;required:true;expected:string|boolean|number;actual:string|boolean|number|null;status:'Passed'|'Failed'|'Inconclusive';reason:string|null;refs:Assertion201EvidenceRef[];diagnostics:{queuedCount:number|null;disposedCount:number|null};protocolActionsEnabled:false};
const object=(value:unknown):value is Record<string,any>=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
function closed(value:unknown,keys:readonly string[]):value is Record<string,any>{return object(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));}
class Unproven201 extends Error{}
function need(value:unknown,reason='ASSERTION_SOURCE_INCONSISTENT'):asserts value{if(!value)throw new Unproven201(reason);}
const hash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const id=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(value);
const sequence=(value:unknown):value is string=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value)&&(value.length<19||value<='9223372036854775807');
const iso=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(Date.parse(value)).toISOString()===value;
const integer=(value:unknown,max:number):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=max;
function canonical(value:any,depth=0,budget={nodes:0}):string{
 need(depth<=32&&++budget.nodes<=300000,'ASSERTION_SOURCE_LIMIT');
 if(value===null||typeof value==='string'||typeof value==='boolean')return JSON.stringify(value);
 if(typeof value==='number'){need(Number.isFinite(value));return JSON.stringify(value);}
 if(Array.isArray(value))return '['+value.map(item=>canonical(item,depth+1,budget)).join(',')+']';
 need(object(value));return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key],depth+1,budget)).join(',')+'}';
}
export function fingerprintAssertion201(value:unknown):string{return createHash('sha256').update(canonical(value)).digest('hex');}
function same(left:unknown,right:unknown):boolean{return canonical(left)===canonical(right);}
function scope(value:unknown,expected?:Assertion201Scope):asserts value is Assertion201Scope{need(closed(value,['workspaceId','environmentId','runId'])&&Object.values(value).every(id));if(expected)need(same(value,expected),'ASSERTION_SCOPE_MISMATCH');}
function unique(values:unknown,max:number,check:(value:unknown)=>boolean):asserts values is string[]{need(Array.isArray(values)&&values.length<=max&&values.every(check)&&new Set(values).size===values.length,'ASSERTION_SOURCE_MEMBERSHIP');}
function setEqual(left:string[],right:string[]):boolean{return left.length===right.length&&left.every(value=>right.includes(value));}
function seqLess(left:string,right:string):boolean{return left.length<right.length||left.length===right.length&&left<right;}
function ref(kind:Assertion201EvidenceRef['kind'],id:string,value:unknown):Assertion201EvidenceRef{return {kind,id,fingerprint:fingerprintAssertion201(value)};}
type Pair={request:Assertion201Frame;response:Assertion201Frame};
function proof(input:unknown):{data:Assertion201Dataset;suite:Suite201Input;refs:Assertion201EvidenceRef[];pairs:Pair[];queued:number;disposed:number;acknowledged:number;energy:number;active:boolean;authorized:boolean;registration:string|null}{
 need(closed(input,['format','scope','protocol','baselineId','profile','suite','suiteFingerprint','validator','checkpoint','source','frames','cores','attempts']),'ASSERTION_INPUT_INVALID');
 need(input.format==='local-ocpp201-assertion-input@1'&&input.protocol===PROTOCOL&&input.baselineId===BASELINE&&input.profile===PROFILE,'ASSERTION_CONTEXT_MISMATCH');scope(input.scope);
 need(hash(input.suiteFingerprint));const suite=suite201Input(input.suite);need(same(suite,input.suite),'ASSERTION_SUITE_UNSEALED');
 need(closed(input.source,['state','complete'])&&input.source.state==='Available'&&input.source.complete===true,'ASSERTION_SOURCE_UNAVAILABLE');
 need(closed(input.validator,['buildId','manifestSha256','schemas'])&&hash(input.validator.buildId)&&hash(input.validator.manifestSha256)&&object(input.validator.schemas)&&Object.keys(input.validator.schemas).length===10,'ASSERTION_VALIDATOR_CONTEXT');
 for(const action of ACTIONS)for(const direction of ['Request','Response']){const name=action+direction+'.json',entry=input.validator.schemas[name];need(closed(entry,['schemaId','schemaPath','schemaSha256'])&&entry.schemaId==='urn:OCPP:Cp:2:2020:3:'+action+direction&&entry.schemaPath==='schemas/'+name&&hash(entry.schemaSha256),'ASSERTION_VALIDATOR_CONTEXT');}
 need(closed(input.checkpoint,['scope','id','fingerprint','receipt']));scope(input.checkpoint.scope,input.scope);
 const receipt=input.checkpoint.receipt;need(closed(receipt,['format','stepIndex','stepId','snapshot','frameSequences','coreIds','attemptRecordIds'])&&receipt.format==='local-ocpp201-step-receipt@1'&&integer(receipt.stepIndex,suite.steps.length-1)&&receipt.stepId===suite.steps[receipt.stepIndex].id&&input.checkpoint.id==='step-'+receipt.stepIndex&&hash(input.checkpoint.fingerprint)&&fingerprintAssertion201(receipt)===input.checkpoint.fingerprint,'ASSERTION_CHECKPOINT_INVALID');
 unique(receipt.frameSequences,4096,sequence);unique(receipt.coreIds,256,value=>typeof value==='string'&&/^event-[1-9][0-9]{0,5}$/.test(value));unique(receipt.attemptRecordIds,2304,value=>typeof value==='string'&&/^event-[1-9][0-9]{0,5}:[1-3]:(Prepared|Written|Acknowledged|RpcRejected|TimedOut|Unconfirmed)$/.test(value));
 need(Array.isArray(input.frames)&&input.frames.length<=4096&&Array.isArray(input.cores)&&input.cores.length<=256&&Array.isArray(input.attempts)&&input.attempts.length<=2304,'ASSERTION_SOURCE_LIMIT');
 need(Buffer.byteLength(canonical(input),'utf8')<=16777216,'ASSERTION_SOURCE_LIMIT');
 const data=input as unknown as Assertion201Dataset,frames=data.frames,cores=data.cores.slice().sort((a,b)=>Number(a.coreId.slice(6))-Number(b.coreId.slice(6))),attempts=data.attempts;
 need(setEqual(receipt.frameSequences,frames.map(row=>row.sequence))&&setEqual(receipt.coreIds,cores.map(row=>row.coreId))&&setEqual(receipt.attemptRecordIds,attempts.map(row=>row.recordId)),'ASSERTION_SOURCE_MEMBERSHIP');
 const refs:Assertion201EvidenceRef[]=[{kind:'Checkpoint',id:data.checkpoint.id,fingerprint:data.checkpoint.fingerprint},{kind:'Fixture',id:'admitted-suite',fingerprint:data.suiteFingerprint}];
 const ordinals=new Map<string,number>();let priorSequence:string|null=null;const requestIds=new Set<string>();
 for(const frame of frames){
  need(closed(frame,['scope','sequence','epoch','captureOrdinal','direction','captureRole','captureStage','action','wire','schemaValid','schemaFaultCode','validationReference','capturedAt']));scope(frame.scope,data.scope);
  need(sequence(frame.sequence)&&sequence(frame.captureOrdinal)&&(!priorSequence||seqLess(priorSequence,frame.sequence))&&/^ocpp201:[1-9][0-9]{0,5}$/.test(frame.epoch)&&frame.captureRole==='Station'&&iso(frame.capturedAt));priorSequence=frame.sequence;
  const ordinal=Number(frame.captureOrdinal);need(Number.isSafeInteger(ordinal)&&ordinal===(ordinals.get(frame.epoch)||0)+1,'ASSERTION_CAPTURE_GAP');ordinals.set(frame.epoch,ordinal);
  need(frame.schemaValid===true&&frame.schemaFaultCode===null&&ACTIONS.includes(frame.action as any),'ASSERTION_FRAME_UNSUPPORTED');
  need(Array.isArray(frame.wire)&&[2,3,4].includes(frame.wire[0] as number)&&typeof frame.wire[1]==='string'&&/^rpc-[1-9][0-9]{0,5}$/.test(frame.wire[1])&&Buffer.byteLength(canonical(frame.wire),'utf8')<=65536);
  const type=frame.wire[0],reference=frame.validationReference;if(type===2){need(!requestIds.has(String(frame.wire[1])),'ASSERTION_REQUEST_ID_REUSED');requestIds.add(String(frame.wire[1]));}
  need(type===2?frame.direction==='out'&&frame.captureStage==='Written'&&frame.wire.length===4&&frame.wire[2]===frame.action&&object(frame.wire[3]):frame.direction==='in'&&frame.captureStage==='Received'&&frame.wire.length===(type===3?3:5)&&object(frame.wire[type===3?2:4]));
  need(closed(reference,['revision','baseline','kind','schemaId','schemaPath','schemaSha256','buildId','manifestSha256'])&&reference.revision==='local-ocpp201-validation@1'&&reference.baseline===BASELINE&&reference.buildId===data.validator.buildId&&reference.manifestSha256===data.validator.manifestSha256,'ASSERTION_FRAME_PROVENANCE');
  if(type===4)need(['NotImplemented','NotSupported','InternalError','ProtocolError','SecurityError','FormatViolation','PropertyConstraintViolation','OccurrenceConstraintViolation','TypeConstraintViolation','RpcFrameworkError','GenericError'].includes(String(frame.wire[2]))&&typeof frame.wire[3]==='string'&&frame.wire[3].length<=512&&reference.kind==='rpc-error-envelope'&&reference.schemaId===null&&reference.schemaPath===null&&reference.schemaSha256===null,'ASSERTION_FRAME_PROVENANCE');
  else{const identity=data.validator.schemas[frame.action+(type===2?'Request':'Response')+'.json'];need(reference.kind==='payload-schema'&&reference.schemaId===identity.schemaId&&reference.schemaPath===identity.schemaPath&&reference.schemaSha256===identity.schemaSha256,'ASSERTION_FRAME_PROVENANCE');}
 }
 need(new Set(frames.map(row=>row.sequence)).size===frames.length);
 const pairs:Pair[]=[];
 for(const response of frames.filter(frame=>frame.wire[0]===3||frame.wire[0]===4)){
  const requests=frames.filter(frame=>frame.wire[0]===2&&frame.epoch===response.epoch&&frame.action===response.action&&frame.wire[1]===response.wire[1]&&seqLess(frame.sequence,response.sequence));
  need(requests.length===1,'ASSERTION_CORRELATION_UNPROVEN');
  const sameReplies=frames.filter(frame=>frame.wire[0]!==2&&frame.epoch===response.epoch&&frame.wire[1]===response.wire[1]);need(sameReplies.length===1,'ASSERTION_CORRELATION_AMBIGUOUS');pairs.push({request:requests[0],response});
 }
 let energy=suite.fixture.initialEnergyWh;const txs=new Map<string,Ocpp201EventCore[]>();
 for(let index=0;index<cores.length;index++){
  const row=cores[index];need(closed(row,['scope','coreId','fingerprint','payload']));scope(row.scope,data.scope);const core=row.payload;
  need(row.coreId==='event-'+(index+1)&&hash(row.fingerprint)&&fingerprintAssertion201(core)===row.fingerprint&&closed(core,['format','id','transactionAlias','eventType','seqNo','timestamp','triggerReason','chargingState','identityAlias','stoppedReason','samples']),'ASSERTION_CORE_INTEGRITY');
  need(core.format==='local-ocpp201-event-core@1'&&core.id===row.coreId&&/^tx-[1-9][0-9]{0,5}$/.test(core.transactionAlias)&&integer(core.seqNo,255)&&iso(core.timestamp)&&['Started','Updated','Ended'].includes(core.eventType)&&['EVConnected','Charging','SuspendedEV'].includes(core.chargingState)&&Array.isArray(core.samples)&&core.samples.length<=2);
  need(core.identityAlias===null||suite.fixture.identities.some(identity=>identity.alias===core.identityAlias));
  const history=txs.get(core.transactionAlias)||[];need(core.seqNo===history.length&&(!history.length?core.eventType==='Started':core.eventType!=='Started'&&history[history.length-1].eventType!=='Ended'),'ASSERTION_CORE_SEQUENCE');
  if(core.eventType==='Started')need(![...txs.values()].some(tx=>tx[tx.length-1].eventType!=='Ended')&&core.seqNo===0&&core.identityAlias!==null&&['Authorized','CablePluggedIn'].includes(core.triggerReason)&&core.stoppedReason===null&&core.chargingState==='EVConnected'&&core.samples.length===1&&core.samples[0].context==='Transaction.Begin');
  else if(core.eventType==='Updated')need(core.identityAlias===null&&core.stoppedReason===null&&(core.triggerReason==='ChargingStateChanged'&&core.samples.length===0||core.triggerReason==='MeterValuePeriodic'&&core.samples.length===1&&core.samples[0].context==='Sample.Periodic'));
  else need(core.identityAlias===history[0].identityAlias&&core.samples.length===2&&same(core.samples[0],history[0].samples[0])&&core.samples[1].context==='Transaction.End'&&(core.triggerReason==='StopAuthorized'&&core.stoppedReason==='Local'||core.triggerReason==='EVDeparted'&&core.stoppedReason==='EVDisconnected'||core.triggerReason==='Deauthorized'&&core.stoppedReason==='DeAuthorized'));
  for(const sample of core.samples){need(closed(sample,['timestamp','energyWh','context'])&&iso(sample.timestamp)&&Date.parse(sample.timestamp)<=Date.parse(core.timestamp)&&integer(sample.energyWh,1000000000)&&['Transaction.Begin','Sample.Periodic','Transaction.End'].includes(sample.context));if(sample.context!=='Transaction.Begin'){need(sample.energyWh>=energy,'ASSERTION_METER_SOURCE');energy=sample.energyWh;}else if(core.eventType==='Started')need(sample.energyWh===energy,'ASSERTION_METER_SOURCE');}
  if(core.eventType==='Started'||core.eventType==='Updated'&&core.samples.length)need(core.samples[0].timestamp===core.timestamp);if(core.eventType==='Ended')need(core.chargingState==='EVConnected'&&core.samples[1].timestamp===core.timestamp);
  if(history.length)need(Date.parse(core.timestamp)>=Date.parse(history[history.length-1].timestamp));history.push(core);txs.set(core.transactionAlias,history);refs.push({kind:'EventCore',id:row.coreId,fingerprint:row.fingerprint});
 }
 const frameMap=new Map(frames.map(frame=>[frame.sequence,frame]));let acknowledged=0,queued=0,disposed=0;
 for(const row of attempts){
  need(closed(row,['scope','recordId','fingerprint','payload']));scope(row.scope,data.scope);const attempt=row.payload;
  need(closed(attempt,['coreId','attemptAlias','ordinal','epoch','offline','wallTimestamp','logicalTimestamp','outcome','responsePermission','sourceFrameSequence'])&&hash(row.fingerprint)&&fingerprintAssertion201(attempt)===row.fingerprint&&cores.some(core=>core.coreId===attempt.coreId)&&/^attempt-[1-9][0-9]{0,5}$/.test(attempt.attemptAlias)&&integer(attempt.ordinal,3)&&attempt.ordinal>=1&&integer(attempt.epoch,1000000)&&attempt.epoch>=1&&typeof attempt.offline==='boolean'&&iso(attempt.wallTimestamp)&&iso(attempt.logicalTimestamp)&&['Prepared','Written','Acknowledged','RpcRejected','TimedOut','Unconfirmed'].includes(attempt.outcome)&&['Accepted','Rejected','Unknown'].includes(attempt.responsePermission)&&row.recordId===attempt.coreId+':'+attempt.ordinal+':'+attempt.outcome,'ASSERTION_ATTEMPT_INTEGRITY');
  need(attempt.outcome==='Acknowledged'||attempt.responsePermission==='Unknown');
  if(['Written','Acknowledged','RpcRejected'].includes(attempt.outcome)){
   need(sequence(attempt.sourceFrameSequence),'ASSERTION_ATTEMPT_SOURCE');const frame=frameMap.get(attempt.sourceFrameSequence);need(frame&&frame.action==='TransactionEvent'&&frame.epoch==='ocpp201:'+attempt.epoch&&frame.wire[0]===(attempt.outcome==='Written'?2:attempt.outcome==='Acknowledged'?3:4)&&frame.capturedAt===attempt.wallTimestamp,'ASSERTION_ATTEMPT_SOURCE');
  }else need(attempt.sourceFrameSequence===null,'ASSERTION_ATTEMPT_SOURCE');
  need(Date.parse(attempt.logicalTimestamp)>=Date.parse(cores.find(core=>core.coreId===attempt.coreId)!.payload.timestamp),'ASSERTION_ATTEMPT_TIME');
  refs.push({kind:'EventAttempt',id:row.recordId,fingerprint:row.fingerprint});
 }
 need(new Set(attempts.map(row=>row.recordId)).size===attempts.length);const aliases=new Map<string,string>();for(const row of attempts){const key=row.payload.coreId+':'+row.payload.ordinal,existing=aliases.get(row.payload.attemptAlias);need(!existing||existing===key,'ASSERTION_ATTEMPT_ALIAS_REUSED');aliases.set(row.payload.attemptAlias,key);}
 for(const row of cores){
  const history=attempts.filter(attempt=>attempt.payload.coreId===row.coreId).map(attempt=>attempt.payload),ordinals=[...new Set(history.map(attempt=>attempt.ordinal))].sort();
  need(ordinals.every((value,index)=>value===index+1),'ASSERTION_ATTEMPT_SEQUENCE');let ack=false;
  for(const ordinal of ordinals){const records=history.filter(attempt=>attempt.ordinal===ordinal),prepared=records.find(attempt=>attempt.outcome==='Prepared'),written=records.find(attempt=>attempt.outcome==='Written'),terminal=records.filter(attempt=>['Acknowledged','RpcRejected','TimedOut','Unconfirmed'].includes(attempt.outcome));need(prepared&&terminal.length<=1&&records.every(attempt=>attempt.attemptAlias===prepared.attemptAlias&&attempt.epoch===prepared.epoch&&attempt.offline===prepared.offline)&&(!ack),'ASSERTION_ATTEMPT_TRANSITION');
   if(ordinal<ordinals.length)need(terminal.length===1&&terminal[0].outcome!=='Acknowledged');
   if(terminal.some(attempt=>attempt.outcome!=='Unconfirmed'))need(written,'ASSERTION_WRITE_UNPROVEN');
   if(written){
    const frame=frameMap.get(written.sourceFrameSequence!)!,core=row.payload;
    if(core.eventType==='Started'){const candidate=pairs.filter(pair=>pair.request.action==='Authorize'&&pair.response.wire[0]===3&&seqLess(pair.response.sequence,frame.sequence)).pop();const expectedAlias='identity-'+(suite.fixture.identities.findIndex(identity=>identity.alias===core.identityAlias)+1);need(candidate&&(candidate.request.wire[3] as any).idToken?.idToken===expectedAlias&&(candidate.response.wire[2] as any).idTokenInfo?.status==='Accepted','ASSERTION_START_AUTHORIZATION_UNPROVEN');}
    const transactionInfo:Record<string,unknown>={transactionId:core.transactionAlias,chargingState:core.chargingState};if(core.stoppedReason!==null)transactionInfo.stoppedReason=core.stoppedReason;
    const expected:Record<string,unknown>={eventType:core.eventType,timestamp:core.timestamp,triggerReason:core.triggerReason,seqNo:core.seqNo,transactionInfo};
    if(written.offline)expected.offline=true;if(core.eventType==='Started')expected.evse={id:1,connectorId:1};
    if(core.identityAlias!==null)expected.idToken={idToken:'identity-'+(suite.fixture.identities.findIndex(identity=>identity.alias===core.identityAlias)+1),type:'Local'};
    if(core.samples.length)expected.meterValue=core.samples.map(sample=>({timestamp:sample.timestamp,sampledValue:[{value:suite.fixture.meterUnit==='Wh'?sample.energyWh:Number(Math.floor(sample.energyWh/1000)+'.'+String(sample.energyWh%1000).padStart(3,'0')),context:sample.context,measurand:'Energy.Active.Import.Register',unitOfMeasure:{unit:suite.fixture.meterUnit,multiplier:0}}]}));
    const actual={...(frame.wire[3] as Record<string,unknown>)};if(actual.offline===false)delete actual.offline;need(same(actual,expected),'ASSERTION_CORE_FRAME_MISMATCH');
   }
   for(const result of terminal.filter(attempt=>attempt.outcome==='Acknowledged'||attempt.outcome==='RpcRejected')){
    const pair=pairs.find(pair=>pair.request.sequence===written!.sourceFrameSequence&&pair.response.sequence===result.sourceFrameSequence);need(pair,'ASSERTION_ACK_CORRELATION');
    if(result.outcome==='Acknowledged'){
     const status=(pair.response.wire[2] as any)?.idTokenInfo?.status;need(row.payload.identityAlias===null?result.responsePermission==='Unknown':result.responsePermission!=='Unknown','ASSERTION_PERMISSION_SOURCE');
     need(result.responsePermission==='Unknown'||result.responsePermission==='Accepted'&&status==='Accepted'||result.responsePermission==='Rejected'&&['Blocked','Invalid','Expired','Unknown','NotAtThisLocation'].includes(status),'ASSERTION_PERMISSION_SOURCE');ack=true;
    }
   }
  }
  if(ack)acknowledged++;else{const last=history.filter(attempt=>attempt.ordinal===ordinals[ordinals.length-1]);if(ordinals.length===3&&last.some(attempt=>['RpcRejected','TimedOut','Unconfirmed'].includes(attempt.outcome)))disposed++;else queued++;}
 }
 const snapshot=receipt.snapshot;need(closed(snapshot,['profile','registration','connected','plugged','authorizedAlias','transaction','energyWh','eventCount','queued','acknowledged','disposed','interrupted','blocked','complete','epoch'])&&snapshot.profile===PROFILE&&snapshot.interrupted===false&&snapshot.blocked===null&&typeof snapshot.connected==='boolean'&&typeof snapshot.plugged==='boolean'&&typeof snapshot.complete==='boolean'&&integer(snapshot.epoch,1000000)&&snapshot.epoch>=1,'ASSERTION_CHECKPOINT_STATE');
 need(snapshot.eventCount===cores.length&&snapshot.queued===queued&&snapshot.disposed===disposed&&snapshot.acknowledged===acknowledged&&snapshot.energyWh===energy,'ASSERTION_CHECKPOINT_JOURNAL_MISMATCH');
 if(snapshot.transaction!==null)need(closed(snapshot.transaction,['alias','chargingState','ended','startAcknowledged','permission','nextSeqNo'])&&txs.has(snapshot.transaction.alias)&&['EVConnected','Charging','SuspendedEV'].includes(snapshot.transaction.chargingState)&&typeof snapshot.transaction.ended==='boolean'&&typeof snapshot.transaction.startAcknowledged==='boolean'&&typeof snapshot.transaction.permission==='boolean'&&integer(snapshot.transaction.nextSeqNo,256),'ASSERTION_CHECKPOINT_STATE');
 if(snapshot.transaction!==null){const tx=txs.get(snapshot.transaction.alias)!,last=tx[tx.length-1],startAck=attempts.find(row=>row.payload.coreId===tx[0].id&&row.payload.outcome==='Acknowledged')?.payload;need(snapshot.transaction.nextSeqNo===tx.length&&snapshot.transaction.ended===(last.eventType==='Ended')&&snapshot.transaction.chargingState===last.chargingState&&snapshot.transaction.startAcknowledged===!!startAck&&snapshot.transaction.permission===(!snapshot.transaction.ended&&startAck?.responsePermission==='Accepted'),'ASSERTION_CHECKPOINT_JOURNAL_MISMATCH');}
 const active=[...txs.values()].some(tx=>tx[tx.length-1].eventType!=='Ended');need((snapshot.transaction!==null&&!snapshot.transaction.ended)===active,'ASSERTION_CHECKPOINT_JOURNAL_MISMATCH');
 let registration:string|null=null,authorized=false,authorizedAlias:string|null=null;
 for(const pair of pairs){if(pair.response.wire[0]!==3)continue;const payload=pair.response.wire[2] as any;if(pair.request.action==='BootNotification'){need(['Accepted','Pending','Rejected'].includes(payload.status)&&integer(payload.interval,86400)&&iso(payload.currentTime),'ASSERTION_BOOT_SOURCE');need(payload.status!=='Accepted'||payload.interval>0,'ASSERTION_BOOT_PROFILE_UNSUPPORTED');registration=payload.status;}
  if(pair.request.action==='Authorize'){const request=pair.request.wire[3] as any;need(request.idToken?.type==='Local'&&/^identity-[1-9][0-9]{0,2}$/.test(request.idToken.idToken),'ASSERTION_IDENTITY_SOURCE');const index=Number(request.idToken.idToken.slice(9))-1;need(suite.fixture.identities[index]&&object(payload.idTokenInfo)&&['Accepted','Blocked','Invalid','Expired','Unknown','NotAtThisLocation'].includes(payload.idTokenInfo.status),'ASSERTION_AUTHORIZATION_SOURCE');authorized=payload.idTokenInfo.status==='Accepted';authorizedAlias=authorized?suite.fixture.identities[index].alias:null;}
  if(pair.request.action==='TransactionEvent'&&(pair.request.wire[3] as any).idToken&&(payload.idTokenInfo?.status!==undefined&&payload.idTokenInfo.status!=='Accepted')){authorized=false;authorizedAlias=null;}
 }
 if(cores.length&&cores[cores.length-1].payload.eventType==='Ended'){authorized=false;authorizedAlias=null;}
 need(snapshot.authorizedAlias===null||suite.fixture.identities.some(identity=>identity.alias===snapshot.authorizedAlias),'ASSERTION_CHECKPOINT_STATE');
 if(pairs.some(pair=>pair.request.action==='Authorize'&&pair.response.wire[0]===3))need(snapshot.authorizedAlias===authorizedAlias,'ASSERTION_CHECKPOINT_FRAME_MISMATCH');
 if(registration!==null)need(snapshot.registration===registration,'ASSERTION_CHECKPOINT_FRAME_MISMATCH');
 for(const frame of frames)refs.push(ref('Frame',frame.sequence,frame));
 need(refs.length<=8192,'ASSERTION_SOURCE_LIMIT');return {data,suite,refs,pairs,queued,disposed,acknowledged,energy,active,authorized,registration};
}
export type Evidence201Inspection={valid:true;refs:Assertion201EvidenceRef[];queued:number;disposed:number;acknowledged:number;energy:number;active:boolean;authorized:boolean;registration:string|null}|{valid:false;reason:string};
/** Inspect a real checkpoint without inventing an authored comparison. */
export function inspectOcpp201Evidence(input:unknown):Evidence201Inspection{
 try{const checked=proof(input);return {valid:true,refs:checked.refs,queued:checked.queued,disposed:checked.disposed,acknowledged:checked.acknowledged,energy:checked.energy,active:checked.active,authorized:checked.authorized,registration:checked.registration};}
 catch(error){return {valid:false,reason:error instanceof Unproven201?error.message:'ASSERTION_SOURCE_INVALID'};}
}
export function evaluateOcpp201Assertion(input:unknown,assertionId:string):Assertion201Result{
 let planned:Assertion201|undefined;
 try{if(object(input))planned=suite201Input(input.suite).assertions.find(assertion=>assertion.id===assertionId);}catch{/* Invalid input cannot supply authored metadata. */}
 const base:Assertion201Result={format:'local-ocpp201-assertion-result@1',policy:'local-ocpp201-assertions@1',checkId:planned?.id??(/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(assertionId)?assertionId:'unavailable'),title:planned?.title??'Assertion evidence unavailable',description:planned?.description??'',afterStep:planned?.afterStep??0,subject:planned?.subject??'Unavailable',required:true,expected:planned?.expected??'Unavailable',actual:null,status:'Inconclusive',reason:'ASSERTION_SOURCE_UNAVAILABLE',refs:[],diagnostics:{queuedCount:null,disposedCount:null},protocolActionsEnabled:false};
 try{
  need(planned,'ASSERTION_NOT_IN_SEALED_PLAN');const checked=proof(input),{data}=checked;need(planned.afterStep===data.checkpoint.receipt.stepIndex,'ASSERTION_CHECKPOINT_STEP_MISMATCH');
  let actual:string|number|boolean;
  if(planned.subject==='interrupted')throw new Unproven201('ASSERTION_INTERRUPTION_PROOF_UNAVAILABLE');
  if(planned.subject==='registration'){need(checked.registration!==null,'ASSERTION_BOOT_SOURCE_UNAVAILABLE');actual=checked.registration;}
  else if(planned.subject==='authorized'){need(checked.pairs.some(pair=>pair.request.action==='Authorize'&&pair.response.wire[0]===3),'ASSERTION_AUTHORIZATION_SOURCE_UNAVAILABLE');actual=checked.authorized;need((data.checkpoint.receipt.snapshot.authorizedAlias!==null)===actual,'ASSERTION_CHECKPOINT_FRAME_MISMATCH');}
  else if(planned.subject==='transaction-active')actual=checked.active;
  else if(planned.subject==='event-count')actual=data.cores.length;
  else if(planned.subject==='acknowledged-count')actual=checked.acknowledged;
  else if(planned.subject==='queued-count')actual=checked.queued;
  else if(planned.subject==='energy-wh')actual=checked.energy;
  else throw new Unproven201('ASSERTION_SUBJECT_UNSUPPORTED');
  return {...base,actual,status:actual===planned.expected?'Passed':'Failed',reason:actual===planned.expected?null:'ASSERTION_MISMATCH',refs:checked.refs,diagnostics:{queuedCount:checked.queued,disposedCount:checked.disposed}};
 }catch(error){return {...base,reason:error instanceof Unproven201?error.message:'ASSERTION_SOURCE_INVALID'};}
}
