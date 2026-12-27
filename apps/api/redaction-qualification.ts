// Native privacy fixture. It cannot address the application or shared test DB.
import {withDatabase} from './store';
import {fencedTransaction} from './run_fence';
import {reserveOnline,connected,releaseOnline} from './capacity';
import {EvidenceRedactor} from './evidence';
import {persistCapture,captureDiagnostic,diagnosticCode} from './evidence_capture';
import {OcppPeer,Schemas,openLocalOcppSocket,ProtocolFault} from './ocpp16';
import {ControlError} from '../../packages/contracts/local';
import WebSocket from 'ws';
if(process.env.LAB_MODE!=='local' || process.env.LAB_AUTH_MODE!=='development' || process.env.LAB_DB_NAME!=='ev_charging_lab_test' || process.env.LAB_DB_PORT==='55439')throw new Error('Owned privacy fixture required.');
const directory=process.env.LAB_TEST_DATA_DIRECTORY || '';
if(!directory.startsWith(process.cwd()+'/.local/qualification/dev007-') || !directory.endsWith('/workspace/.local/postgres'))throw new Error('Unexpected fixture directory.');
const args=[process.env.LAB_JOB_WORKSPACE || '',process.env.LAB_JOB_ENVIRONMENT || '',process.env.LAB_JOB_ID || '',process.env.LAB_JOB_FENCE || ''];
if(args.some(v=>!v || v.length>128 || !/^[A-Za-z0-9_.-]+$/.test(v)))throw new Error('Invalid owned fixture context.');
const port=Number(process.env.LAB_EVIDENCE_PEER_PORT),mode=process.env.LAB_EVIDENCE_MODE || 'roundtrip';
if(!Number.isInteger(port) || port<1024 || port>65535 || !['roundtrip','malformed','invalid','capacity','duplicate','binary','unknown'].includes(mode))throw new Error('Invalid owned peer configuration.');
async function main(){
 const policy=new EvidenceRedactor('owned-policy');
 const input={idTagInfo:{status:'Accepted',parentIdTag:'PARENT-PRIVATE'},nested:[{password:'OWNED-PRIVATE-PASSWORD'}],echo:'OWNED-PRIVATE-PASSWORD'};
 const beforeInput=JSON.stringify(input),safe=policy.clean(input),again=policy.clean({idTag:'PARENT-PRIVATE'});
 if(JSON.stringify(input)!==beforeInput || safe.idTagInfo.status!=='Accepted' || safe.idTagInfo.parentIdTag!==again.idTag || JSON.stringify(safe).includes('OWNED-PRIVATE-PASSWORD'))throw new Error('Native redaction policy failed.');
 const excessive:any={};for(let i=0;i<260;i++)excessive['password'+i]='private-'+i;
 let bounded=false;try{policy.clean(excessive);}catch(error){bounded=error instanceof ControlError && error.code==='REDACTION_CAPACITY_EXCEEDED';}
 if(!bounded || policy.clean({idTag:'CLEANUP-PRIVATE'},true).idTag==='CLEANUP-PRIVATE')throw new Error('Native redaction bound failed.');
 const redactor=new EvidenceRedactor(JSON.stringify(args.slice(0,3)));const schemas=new Schemas();
 let captured=0,checks=0,lastIncoming:string|number|null=null,code='OK',originalPreserved=true,captureFailure='';
 const diagnostics=new Map<string,number>();let socket:WebSocket|undefined,peer:OcppPeer|undefined;
 const diagnostic=(raw:string)=>{const key=diagnosticCode(raw);diagnostics.set(key,(diagnostics.get(key) || 0)+1);};
 try{
  await withDatabase(async client=>{
   if((await client.query("SELECT current_setting('data_directory') AS directory")).rows[0].directory!==directory)throw new Error('Foreign database.');
   await reserveOnline(client,args[0],args[1],args[2],args[3]);
  });
  socket=await openLocalOcppSocket('ws://127.0.0.1:'+port+'/owned-evidence',1500);
  peer=new OcppPeer(socket,schemas,async entry=>{
   try{
    const sequence=await withDatabase(client=>persistCapture(client,args,entry,redactor,false));
    captured++;if(entry.direction==='in')lastIncoming=sequence;
   }catch(error){captureFailure=error instanceof ControlError?error.code:'EVIDENCE_PERSISTENCE_FAILED';throw error;}
  },async()=>{throw new ProtocolFault('NotSupported','Control actions are not enabled in this fixture.');},diagnostic);
  await withDatabase(client=>connected(client,args));
  const payload={chargePointVendor:'Owned privacy',chargePointModel:'Fixture',chargePointSerialNumber:'SERIAL-OWNED-123'};
  const before=JSON.stringify(payload);const boot=await peer.call('BootNotification',payload,1500);
  originalPreserved=before===JSON.stringify(payload) && boot.status==='Accepted';
  await withDatabase(client=>fencedTransaction(client,args,async()=>{
   await client.query(`INSERT INTO evlab.run_checks(workspace_id,environment_id,run_id,ordinal,title,passed,expected,actual,frame_sequence)
    VALUES($1,$2,$3,1,'Observed fixture boot response',true,'"Accepted"'::jsonb,$4::jsonb,$5::bigint)`,[...args.slice(0,3),JSON.stringify(boot.status),lastIncoming]);
   checks++;
  }));
  if(mode==='roundtrip'){
   const input={idTag:'TAG-OWNED-123'},copy=JSON.stringify(input);const response=await peer.call('Authorize',input,1500);
   originalPreserved=originalPreserved && JSON.stringify(input)===copy && response.idTagInfo.parentIdTag==='PARENT-OWNED-123';
   try{await peer.call('Heartbeat',{},1500);}catch(error){code=error instanceof ProtocolFault?error.code:'FIXTURE_FAILURE';}
  }
  if(mode==='duplicate')await new Promise(resolve=>setTimeout(resolve,100));
 }catch(error){code=captureFailure || (error instanceof ProtocolFault || error instanceof ControlError?error.code:'FIXTURE_FAILURE');}
 finally{
  if(peer && socket){
   const selected=socket;
   const closed=new Promise<void>(resolve=>{if(selected.readyState===WebSocket.CLOSED){resolve();return;}const timer=setTimeout(()=>{selected.terminate();resolve();},2500);selected.once('close',()=>{clearTimeout(timer);resolve();});});
   peer.close();await closed;
  }
  for(const [name,count]of diagnostics)await withDatabase(client=>captureDiagnostic(client,args,peer?.epoch,name,count));
  await withDatabase(client=>releaseOnline(client,args));
 }
 console.log(JSON.stringify({code,captured,checks,originalPreserved,policyVerified:true,diagnostics:[...diagnostics.keys()]}));
}
main().catch(()=>{console.log(JSON.stringify({code:'FIXTURE_FAILURE'}));process.exitCode=1;});
