import {ControlError} from '../../packages/contracts/local';
// Private owned-counterpart case: a legitimate empty optional Stop response.
import {randomUUID} from 'node:crypto';
import {WebSocketServer} from 'ws';
import {Schemas,OcppPeer,openLocalOcppSocket,OCPP_LIMITS,type Capture} from './ocpp16';
import {ReferenceState,referenceAdmission} from './reference_csms';
import {withDatabase} from './store';
import {persistCapture} from './evidence_capture';
import {EvidenceRedactor} from './evidence';
import {SuiteEvidence} from './suite_assertions';
import {persistComparison} from './comparison_store';
import {lockRunFence} from './run_fence';
if(process.env.LAB_MODE!=='local' || process.env.LAB_AUTH_MODE!=='development' || process.env.LAB_DB_NAME!=='ev_charging_lab_test' || process.env.LAB_DB_PORT==='55439')throw new Error('Owned classification fixture required.');
const directory=process.env.LAB_TEST_DATA_DIRECTORY || '';
if(!directory.startsWith(process.cwd()+'/.local/qualification/dev007-') || !directory.endsWith('/workspace/.local/postgres') || directory.includes('/../'))throw new Error('Unexpected owned fixture directory.');
const args=[process.env.LAB_JOB_WORKSPACE || '',process.env.LAB_JOB_ENVIRONMENT || '',process.env.LAB_JOB_ID || '',process.env.LAB_JOB_FENCE || ''];
if(args.some(v=>!v || v.length>128 || !/^[A-Za-z0-9_.-]+$/.test(v)))throw new Error('Invalid owned fixture context.');
const mode=process.env.LAB_CLASSIFICATION_CASE || 'inconclusive';
if(!['inconclusive','late','cleanup-late'].includes(mode))throw new Error('Unknown owned classification case.');
let phase='START';
async function main(){
 const snapshot=await withDatabase(async client=>{
  if((await client.query("SELECT current_setting('data_directory') AS directory")).rows[0].directory!==directory)throw new Error('Foreign fixture database.');
  if(mode==='inconclusive')await lockRunFence(client,args);return (await client.query('SELECT snapshot FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',args.slice(0,3))).rows[0].snapshot;
 });
 phase='DATABASE';
 if(mode==='late' || mode==='cleanup-late'){
  const plan=snapshot.suiteExecution.assertionManifest.checks[0],redactor=new EvidenceRedactor(JSON.stringify(args.slice(0,3)));
  const denied=async(action:()=>Promise<unknown>)=>{try{await action();return 'UNEXPECTED_ACCEPTANCE';}catch(error){return error instanceof ControlError?error.code:'FIXTURE_FAILURE';}};
  const comparison=await denied(()=>withDatabase(client=>persistComparison(client,args,99,plan,plan.expected,plan.expected,null,true,true,redactor)));
  const row=await withDatabase(async client=>(await client.query('SELECT epoch,direction,action,wire,captured_at::text AS captured_at,schema_valid,capture_ordinal,validation_reference,schema_fault_code FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY sequence LIMIT 1',args.slice(0,3))).rows[0]);
  if(!row)throw new Error('Missing owned historical capture.');
  const entry:Capture={epoch:row.epoch,direction:row.direction,action:row.action,frame:row.wire,capturedAt:row.captured_at,schemaValid:row.schema_valid,captureOrdinal:Number(row.capture_ordinal),validationReference:row.validation_reference,schemaFaultCode:row.schema_fault_code};
  const capture=await denied(()=>withDatabase(client=>persistCapture(client,args,entry,redactor,mode==='cleanup-late')));
  if(comparison!=='LEASE_LOST' || capture!==(mode==='cleanup-late'?'CLEANUP_TIMEOUT':'LEASE_LOST'))throw new Error('Late fixture guard failed.');
  console.log(JSON.stringify({passed:true,lateComparison:comparison,lateCapture:capture,acceptedWrites:0}));return;
 }
 const plan=snapshot.suiteExecution.assertionManifest.checks.find((p:any)=>p.stepIndex===5);
 if(!plan || plan.expected!==null || plan.evidenceStep!==4)throw new Error('Unexpected admitted fixture.');
 const schemas=new Schemas(),redactor=new EvidenceRedactor(JSON.stringify(args.slice(0,3))),evidence=new SuiteEvidence(),state=new ReferenceState({bootStatus:'Accepted',authorizeStatus:'Accepted'},snapshot.seed);
 let step=0,captured=0,peer:OcppPeer|null=null,station:OcppPeer|null=null;
 const route='/owned-classification/'+randomUUID();
 const server=new WebSocketServer({host:'127.0.0.1',port:0,maxPayload:OCPP_LIMITS.frameBytes,handleProtocols:p=>p.has('ocpp1.6')?'ocpp1.6':false,verifyClient:referenceAdmission(route)});
 server.on('connection',socket=>{peer=new OcppPeer(socket,schemas,async()=>{},async(action,payload)=>{
  const reply=await state.handle(action,payload);
  // Optional idTagInfo is omitted on the actual wire; state still stops once.
  return action==='StopTransaction'?{}:reply;
 });});
 await new Promise<void>((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
 const address=server.address();if(!address || typeof address==='string')throw new Error('Owned listener unavailable.');
 phase='LISTENING';
 const socket=await openLocalOcppSocket('ws://127.0.0.1:'+address.port+route);
 try{
  station=new OcppPeer(socket,schemas,async entry=>{
   const sequence=await withDatabase(client=>persistCapture(client,args,entry,redactor,false,async sequence=>{await client.query('UPDATE evlab.frames SET authored_step=$4 WHERE workspace_id=$1 AND environment_id=$2 AND sequence=$3',[args[0],args[1],sequence,step]);}));
   evidence.accept(entry,String(sequence));captured++;
  },async()=>{throw new Error('No inbound action in owned classification fixture.');});
  phase='CONNECTED';
  step=1;evidence.begin(1,'connect');await station.call('BootNotification',{chargePointVendor:'Owned lab',chargePointModel:'Classification peer'});
  phase='BOOT';step=2;evidence.begin(2,'authorize');await station.call('Authorize',{idTag:'owned-class-tag'});
  phase='AUTHORIZED';step=3;evidence.begin(3,'local-start');const start=await station.call('StartTransaction',{connectorId:1,idTag:'owned-class-tag',meterStart:0,timestamp:'2026-12-25T00:00:00Z'});
  phase='STARTED';step=4;evidence.begin(4,'local-stop');await station.call('StopTransaction',{transactionId:start.transactionId,meterStop:0,timestamp:'2026-12-25T00:00:00Z'});
  phase='STOPPED';
  const result=evidence.evaluate({type:'payload',step:4,field:'idTagInfo.status',equals:null},state.summary());
  if(result.available || result.passed || result.actual.unavailable!==true)throw new Error('Absent original field was misclassified.');
  phase='EVALUATED';
  const stored=await withDatabase(client=>persistComparison(client,args,1,plan,result.expected,result.actual,result.evidence,result.available,result.passed,redactor));
  if(stored.passed || stored.resultStatus!=='Inconclusive')throw new Error('Inconclusive classification was not retained.');
  phase='STORED';
  const closed=new Promise<void>(resolve=>socket.once('close',resolve));station.close();(peer as OcppPeer|null)?.close();await closed;await station.drainCaptures();state.close();
  phase='CLOSED';
  await withDatabase(async client=>{
   await client.query('BEGIN');try{
    await lockRunFence(client,args,true);const lease=(await client.query('SELECT lease_until::text AS deadline FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',args.slice(0,3))).rows[0].deadline;
    await client.query("UPDATE evlab.runs SET state='InfrastructureError',reason='ASSERTION_EVIDENCE_UNAVAILABLE',cleanup='Complete',gate='Blocked',finished_at=clock_timestamp(),lease_until=NULL,expected_frame_count=$5,expected_check_count=$6 WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4 AND state='Running'",[...args,captured,snapshot.suiteExecution.assertionManifest.checks.length]);
    if(!(await client.query('SELECT $1::timestamptz>clock_timestamp() AS valid',[lease])).rows[0].valid)throw new Error('Owned terminal fixture lease expired.');
    await client.query('COMMIT');
   }catch(error){await client.query('ROLLBACK');throw error;}
  });
  console.log(JSON.stringify({passed:true,originalEmptyStopResponse:true,inconclusive:true,frames:captured,productRunState:'InfrastructureError',productGate:'Blocked'}));
 }finally{
  station?.close();(peer as OcppPeer|null)?.close();for(const client of server.clients)client.terminate();
  await new Promise<void>(resolve=>server.close(()=>resolve()));
 }
}
main().catch(()=>{console.error('Owned native classification qualification failed at '+phase+'.');process.exitCode=1;});
