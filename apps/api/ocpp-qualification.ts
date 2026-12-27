// The implementation under test is native Perry; Node supplies a loopback peer.
import { OcppPeer, ProtocolFault, Schemas, openLocalOcppSocket } from './ocpp16';
if(process.env.LAB_MODE!=='local')throw new Error('Local test mode required.');
const port=Number(process.env.LAB_PROTOCOL_TEST_PORT);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Invalid loopback test port.');
const scenario=process.env.LAB_PROTOCOL_TEST_CASE || '';
const schemas=new Schemas();
const diagnostics:string[]=[],frames:any[]=[];
let handlerCalls=0,incomingCapture=false;
const clock={currentTime:'2026-12-23T10:00:00Z'};
const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function connect():Promise<OcppPeer>{
 const socket=await openLocalOcppSocket(`ws://127.0.0.1:${port}/native-qualification`,1000);
 return new OcppPeer(socket,schemas,async frame=>{
  if(scenario==='sink-revoked'&&frame.direction==='out')throw new ProtocolFault('RUN_CANCELLED','Controlled cancellation');
  if(scenario==='incoming-sink-failure'&&frame.direction==='in')throw new Error('Controlled persistence fault');
  if(frame.direction==='in')incomingCapture=true;
  if(['receive-burst','receive-byte-burst','cancel-response','closed-handler','timeout-response'].includes(scenario)&&frame.direction==='in')await delay(180);
  if(['cancel-before-send','outgoing-snapshot','timeout-before-send'].includes(scenario)&&frame.direction==='out')await delay(180);
  frames.push(frame);
 },async action=>{handlerCalls++;return action==='Heartbeat'?clock:{};},code=>diagnostics.push(code));
}
async function code(action:()=>Promise<any>):Promise<string>{
 try{await action();return 'UNEXPECTED_SUCCESS';}catch(error){return error instanceof ProtocolFault?error.code:'OTHER_ERROR';}
}
async function run():Promise<void>{
 if(scenario==='nonlocal-endpoint'){
  console.log(JSON.stringify({code:await code(()=>openLocalOcppSocket(`ws://192.0.2.1:${port}/denied`,1000))}));return;
 }
 if(['no-subprotocol','wrong-subprotocol','upgrade-rejected','handshake-timeout'].includes(scenario)){
  console.log(JSON.stringify({code:await code(()=>connect())}));return;
 }
 let peer=await connect();
 let result:any;
 try{
  if(scenario==='correlation'){
   const one=await peer.call('Heartbeat',{}),two=await peer.call('Heartbeat',{});
   result={valid:one.currentTime===clock.currentTime&&two.currentTime===one.currentTime,
    unmatched:diagnostics.filter(d=>d==='UNMATCHED_OR_DUPLICATE_RESPONSE').length,
    epochs:frames.map(f=>f.epoch)};
  }else if(['callerror','oversize','disconnect','abrupt-disconnect','sink-revoked','receive-burst','receive-byte-burst','invalid-response','binary','incoming-sink-failure'].includes(scenario)){
   result={code:await code(()=>peer.call('Heartbeat',{})),diagnostics};
  }else if(['timeout-reconnect','abrupt-reconnect'].includes(scenario)){
   const epoch=peer.epoch;
   const first=await code(()=>peer.call('Heartbeat',{},100));peer.close();peer=await connect();
   const reply=await peer.call('Heartbeat',{},1000);
   result={first,valid:reply.currentTime===clock.currentTime,newEpoch:epoch!==peer.epoch,
    unmatched:diagnostics.includes('UNMATCHED_OR_DUPLICATE_RESPONSE')};
  }else if(scenario==='capacity'){
   const pending:Promise<string>[]=[];
   for(let i=0;i<8;i++)pending.push(code(()=>peer.call('Heartbeat',{},100)));
   const ninth=await code(()=>peer.call('Heartbeat',{},100));result={ninth,pending:await Promise.all(pending)};
  }else if(scenario==='cancel-before-send'){
   const pending=code(()=>peer.call('Heartbeat',{},1000));peer.close();
   result={code:await pending};await delay(220);
  }else if(scenario==='cancel-inflight'){
   const pending:Promise<string>[]=[];
   for(let i=0;i<8;i++)pending.push(code(()=>peer.call('Heartbeat',{},1000)));
   await delay(80);peer.close();result={pending:await Promise.all(pending)};
  }else if(['cancel-response','closed-handler'].includes(scenario)){
   let settlements=0;
   const pending=code(()=>peer.call('Heartbeat',{},1000)).then(value=>{settlements++;return value;});
   for(let i=0;i<100&&!incomingCapture;i++)await delay(5);
   if(!incomingCapture)throw new Error('Controlled incoming capture was not reached.');
   peer.close();const outcome=await pending;await delay(220);
   result={code:outcome,settlements,handlerCalls,diagnostics};
  }else if(scenario==='late-same-connection'){
   const first=await code(()=>peer.call('Heartbeat',{},50));
   const reply=await peer.call('Heartbeat',{},1000);
   result={first,valid:reply.currentTime===clock.currentTime,unmatched:diagnostics.includes('UNMATCHED_OR_DUPLICATE_RESPONSE')};
  }else if(scenario==='out-of-order'){
   const pending:Promise<any>[]=[];
   for(let i=0;i<8;i++)pending.push(peer.call('Heartbeat',{},1000));
   result={clocks:(await Promise.all(pending)).map(reply=>reply.currentTime),ids:frames.filter(f=>f.direction==='out').map(f=>f.frame[1])};
  }else if(['duplicate-call','malformed-valid'].includes(scenario)){
   const reply=await peer.call('Heartbeat',{},1000);await delay(20);
   result={valid:reply.currentTime===clock.currentTime,handlerCalls,diagnostics};
  }else if(scenario==='close-unresponsive'){
   await peer.call('Heartbeat',{},1000);peer.close();await delay(2250);
   result={forced:diagnostics.includes('CLOSE_TIMEOUT')};
  }else if(scenario==='after-close'){
   peer.close();result={code:await code(()=>peer.call('Heartbeat',{},1000)),frames:frames.length};
  }else if(scenario==='outgoing-oversize'||scenario==='utf8-oversize'){
   result={code:await code(()=>peer.call('MeterValues',{connectorId:1,meterValue:[{timestamp:clock.currentTime,
    sampledValue:[{value:scenario==='utf8-oversize'?'é'.repeat(32768):'1'.repeat(65536)}]}]},1000)),frames:frames.length};
  }else if(scenario==='outgoing-snapshot'){
   const payload:Record<string,any>={chargePointVendor:'Initial vendor',chargePointModel:'Fixture'};
   const pending=peer.call('BootNotification',payload,1000);
   payload.chargePointVendor='Changed';payload.unrecognized='Not part of the validated snapshot';
   const reply=await pending;
   result={status:reply.status,vendor:frames.find(f=>f.direction==='out').frame[3].chargePointVendor};
  }else if(['timeout-before-send','timeout-response'].includes(scenario)){
   const first=await code(()=>peer.call('Heartbeat',{},50));await delay(220);
   const reply=await peer.call('Heartbeat',{},1000);
   result={first,valid:reply.currentTime===clock.currentTime,diagnostics};
  }else if(scenario==='reconnect-cycles'){
   const epochs:string[]=[];let valid=true;
   for(let i=0;i<20;i++){
    epochs.push(peer.epoch);const reply=await peer.call('Heartbeat',{},1000);valid=valid&&reply.currentTime===clock.currentTime;
    peer.close();if(i<19){await delay(5);peer=await connect();}
   }
   result={valid,epochs};
  }else throw new Error('Unknown qualification scenario.');
 }finally{peer.close();}
 console.log(JSON.stringify(result));
}
run().catch(error=>{console.error(error instanceof ProtocolFault?error.code:'Qualification failed: '+error.message);process.exitCode=1;});
