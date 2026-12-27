// Owned native adapter fixture. It never addresses an application database or
// external endpoint, and prints metadata/booleans rather than wire payloads.
import {randomUUID} from 'node:crypto';
import WebSocket,{WebSocketServer} from 'ws';
import {OcppPeer,Schemas,ProtocolFault,LOCAL_ACTIONS,BASELINE,TRANSPORT_REVISION,VALIDATION_REVISION,parseFrame,openLocalOcppSocket,type Capture} from './ocpp16';
import {ReferenceState,referenceAdmission} from './reference_csms';
if(process.env.LAB_MODE!=='local')throw new Error('Owned local fixture required.');
const action=process.env.LAB_ACTION_NAME || 'Heartbeat',mode=process.env.LAB_ACTION_CASE || 'inventory';
if(!LOCAL_ACTIONS.includes(action))throw new Error('Unknown owned action fixture.');
const schemas=new Schemas(),clock='2026-12-24T00:00:00Z',tag='owned-action-tag';
const payloads:Record<string,any>={
 BootNotification:{chargePointVendor:'Owned fixture',chargePointModel:'Native adapter',firmwareVersion:'qualification.1'},
 Heartbeat:{},StatusNotification:{connectorId:1,errorCode:'NoError',status:'Available',timestamp:clock},Authorize:{idTag:tag},
 StartTransaction:{connectorId:1,idTag:tag,meterStart:0,timestamp:clock},
 MeterValues:{connectorId:1,transactionId:1,meterValue:[{timestamp:clock,sampledValue:[{value:'123',measurand:'Energy.Active.Import.Register',unit:'Wh'}]}]},
 StopTransaction:{transactionId:1,meterStop:123,timestamp:clock,idTag:tag,reason:'Local'}
};
const records:any[]=[],diagnostics:string[]=[],ids=new Map<string,number>();
let handlerCalls=0,incoming=false;
const delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
async function capture(entry:Capture){
 if(entry.direction==='in')incoming=true;
 if(entry.direction==='in' && mode==='client-delayed-capture')await delay(180);
 if(entry.direction==='in' && mode==='client-drain-timeout')await delay(500);
 const key=entry.epoch+':'+entry.frame[1];if(!ids.has(key))ids.set(key,ids.size+1);
 records.push({epoch:entry.epoch,direction:entry.direction,action:entry.action,frameType:entry.frame[0],correlationGroup:ids.get(key),captureOrdinal:entry.captureOrdinal,
  schemaValid:entry.schemaValid,validationReference:entry.validationReference,schemaFaultCode:entry.schemaFaultCode,rpcErrorCode:entry.frame[0]===4?entry.frame[2]:null});
}
const fault=(error:unknown)=>error instanceof ProtocolFault?error.code:'FIXTURE_FAILURE';
function invalid(){
 const value=JSON.parse(JSON.stringify(payloads[action]));
 if(action==='Heartbeat')value.unexpected=true;
 else if(action==='BootNotification')value.chargePointVendor=12;
 else if(action==='Authorize')value.idTag=12;
 else if(action==='StopTransaction')value.meterStop='wrong-type';
 else value.connectorId='wrong-type';
 return value;
}
function validReply(value:any):boolean{
 if(action==='BootNotification')return value.status==='Accepted' && value.currentTime===clock && value.interval===60;
 if(action==='Heartbeat')return value.currentTime===clock;
 if(action==='StatusNotification' || action==='MeterValues')return Object.keys(value).length===0;
 if(action==='StartTransaction')return value.transactionId===1 && value.idTagInfo?.status==='Accepted';
 return value.idTagInfo?.status==='Accepted';
}
async function client(){
 const port=Number(process.env.LAB_ACTION_PORT);if(!Number.isInteger(port) || port<1024 || port>65535)throw new Error('Invalid owned peer.');
 const connect=async()=>{
  const socket=await openLocalOcppSocket('ws://127.0.0.1:'+port+'/owned-actions',1000);
  return new OcppPeer(socket,schemas,capture,async()=>{handlerCalls++;throw new ProtocolFault('NotSupported','Control actions are disabled in this fixture.');},code=>diagnostics.push(code));
 };
 let peer=await connect(),resultCode='OK',shape=false,firstCode:string|null=null,drainTimeout=false,settlements=0;
 const payload=mode==='client-invalid-request'?invalid():JSON.parse(JSON.stringify(payloads[action]));const before=JSON.stringify(payload);
 try{
  if(mode==='client-reconnect'){
   try{await peer.call(action,payload,1000);}catch(error){firstCode=fault(error);}
   peer.close();await peer.drainCaptures();peer=await connect();
  }
  if(mode==='client-delayed-capture' || mode==='client-drain-timeout'){
   const pending=peer.call(action,payload,1000).then(()=>{settlements++;return 'UNEXPECTED_SUCCESS';},error=>{settlements++;return fault(error);});
   for(let i=0;i<200 && !incoming;i++)await delay(5);
   if(!incoming)throw new Error('Expected owned capture was not observed.');
   peer.close();resultCode=await pending;
   try{await peer.drainCaptures(mode==='client-drain-timeout'?50:1000);}catch(error){if(fault(error)!=='CAPTURE_DRAIN_TIMEOUT')throw error;drainTimeout=true;}
   await peer.drainCaptures(1000);
  }else{
   try{shape=validReply(await peer.call(action,payload,1000));}catch(error){resultCode=fault(error);}
  }
 }finally{peer.close();await peer.drainCaptures();}
 console.log(JSON.stringify({action,mode,resultCode,firstCode,shape,originalPreserved:before===JSON.stringify(payload),settlements,drainTimeout,records,diagnostics,nativeRole:'charge-point'}));
}
async function server(){
 const rejected=mode==='server-business' && ['BootNotification','Heartbeat'].includes(action);
 const profile={bootStatus:mode==='server-pending'?'Pending':rejected?'Rejected':'Accepted',authorizeStatus:mode==='server-blocked'?'Blocked':mode==='server-business' && action==='Authorize'?'Invalid':'Accepted'} as const;
 const state=new ReferenceState(profile);const route='/owned-actions/'+randomUUID();let peer:OcppPeer|undefined;
 const listener=new WebSocketServer({host:'127.0.0.1',port:0,maxPayload:65536,handleProtocols:offered=>offered.has('ocpp1.6')?'ocpp1.6':false,verifyClient:referenceAdmission(route)});
 listener.on('connection',socket=>{
  peer=new OcppPeer(socket,schemas,capture,async(name,payload)=>{handlerCalls++;return state.handle(name,payload);},code=>diagnostics.push(code));
  socket.once('close',()=>void(async()=>{
   peer!.close();try{await peer!.drainCaptures();}catch{diagnostics.push('CAPTURE_DRAIN_TIMEOUT');}
   listener.close(()=>console.log(JSON.stringify({action,mode,records,diagnostics,handlerCalls,nativeRole:'central-system',closed:true,
    state:{registered:state.registered,transactionActive:state.transactionId!==null,meterWh:state.meterWh,connectorStatus:state.connectorStatus}})));
  })());
 });
 await new Promise<void>((resolve,reject)=>{listener.once('listening',resolve);listener.once('error',reject);});
 const address=listener.address();if(!address || typeof address==='string')throw new Error('Owned listener unavailable.');
 console.log(JSON.stringify({port:address.port,route}));
}
async function main(){
 if(mode==='inventory'){
  let correct=false,correctedRejected=false;
  try{parseFrame(JSON.stringify([4,'owned-code','OccurenceConstraintViolation','',{}]));correct=true;}catch{}
  try{parseFrame(JSON.stringify([4,'owned-code','OccurrenceConstraintViolation','',{}]));}catch{correctedRejected=true;}
  console.log(JSON.stringify({baseline:BASELINE,bundleSha256:schemas.bundleSha256,transportRevision:TRANSPORT_REVISION,validationRevision:VALIDATION_REVISION,localActions:LOCAL_ACTIONS,
   references:LOCAL_ACTIONS.map(name=>({action:name,request:schemas.reference(name,2),response:schemas.reference(name,3)})),correctSpellingAccepted:correct,alternativeSpellingRejected:correctedRejected}));return;
 }
 const clientModes=['client-positive','client-invalid-request','client-invalid-response','client-reconnect','client-delayed-capture','client-drain-timeout'];
 const serverModes=['server-positive','server-invalid-request','server-business','server-pending','server-blocked','server-required','server-property','server-empty-array','server-duplicate-start','server-known-unsupported','server-unknown-action'];
 if(clientModes.includes(mode))await client();else if(serverModes.includes(mode))await server();else throw new Error('Unknown owned fixture mode.');
}
main().catch(()=>{console.error('Owned native action qualification failed.');process.exitCode=1;});
