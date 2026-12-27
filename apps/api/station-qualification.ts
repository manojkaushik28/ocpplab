// Actual owned native sockets exercise the production safe-boot retry helper.
import {connectAndBoot} from './station_connection';
import {openReference} from './reference_csms';
import {Schemas,ProtocolFault} from './ocpp16';
import {ControlError} from '../../packages/contracts/local';
if(process.env.LAB_MODE!=='local')throw new Error('Owned local fixture required.');
const mode=process.env.LAB_STATION_CASE || '',schemas=new Schemas(),connections:Awaited<ReturnType<typeof openReference>>[]=[],epochs:string[]=[];
const payload={chargePointVendor:'Owned station lab',chargePointModel:'Native boot retry'};
let checks=0;
const assert=(value:unknown)=>{if(!value)throw new Error('Owned native station qualification failed.');};
const failure=(error:unknown)=>error instanceof ProtocolFault || error instanceof ControlError?error.code:'FIXTURE_FAILURE';
async function main(){
 const started=Date.now();let code='OK',attempts=0,status:string|null=null;
 try{
  const result=await connectAndBoot(async timeout=>{
   const c=await openReference('OWNED-STATION',schemas,{bootStatus:mode==='pending'?'Pending':mode==='rejected'?'Rejected':'Accepted',authorizeStatus:'Accepted'},async()=>{},()=>{},17,timeout);
   connections.push(c);
   if(['retry','failure','cancel','deny-after-open','deadline'].includes(mode) && (mode==='failure' || mode==='deadline' || connections.length===1 || mode==='retry' && connections.length===2))c.station.close();
   return c;
  },payload,async()=>{
   checks++;if(mode==='cancel' && connections.length===1 && checks>=3)throw new ControlError(409,'RUN_CANCELLED','Owned cancellation.');
  },async c=>{epochs.push(c.station.epoch);if(mode==='deny-after-open' && connections.length===2)throw new ControlError(403,'DISPATCH_REVOKED','Owned revocation.');},mode==='deadline'?300:3000);
  attempts=result.attempts;status=result.reply.status;
  if(mode==='closed-idle'){
   assert(result.connection.station.available());result.connection.station.close();assert(!result.connection.station.available());
   try{await result.connection.station.call('Heartbeat',{},100);}catch(error){code=failure(error);}
   assert(code==='CONNECTION_CLOSED');
  }else if(mode==='retry'){assert(attempts===3);assert(Date.now()-started>=550);}
  else if(mode==='pending' || mode==='rejected'){assert(attempts===1);assert(status===(mode==='pending'?'Pending':'Rejected'));assert(!result.connection.state.registered);}
  else throw new Error('Expected a native connection failure.');
 }catch(error){
  code=failure(error);
  if(mode==='failure'){assert(code==='CONNECTION_CLOSED');assert(connections.length===3);}
  else if(mode==='cancel'){assert(code==='RUN_CANCELLED');assert(connections.length===1);}
  else if(mode==='deny-after-open'){assert(code==='DISPATCH_REVOKED');assert(connections.length===2);}
  else if(mode==='deadline'){assert(['CONNECTION_CLOSED','STEP_TIMEOUT'].includes(code));assert(connections.length<=2);assert(Date.now()-started<900);}
  else throw error;
 }finally{
  for(const c of connections){const a=c.close(),b=c.close();assert(a===b);await a;assert(c.state.summary().phase==='Closed');}
 }
 assert(new Set(epochs).size===epochs.length);assert(connections.every(c=>c.state.transactionId===null));
 console.log(JSON.stringify({mode,passed:true,code,attempts,connections:connections.length,freshEpochs:epochs.length,status,checks,elapsedMs:Date.now()-started,closed:true,noTransactionReplay:true}));
}
main().catch(()=>{console.error('Native owned station case failed: '+mode);process.exitCode=1;});
