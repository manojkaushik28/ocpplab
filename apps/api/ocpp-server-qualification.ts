// Standalone native fixture for the production reference admission boundary.
import {WebSocketServer} from 'ws';
import {OcppPeer,OCPP_LIMITS,Schemas} from './ocpp16';
import {referenceAdmission,ReferenceState} from './reference_csms';
if(process.env.LAB_MODE!=='local')throw new Error('Explicit local qualification mode required.');
const route='/dev002/native-boundary';
const schema=new Schemas(),state=new ReferenceState({bootStatus:'Accepted',authorizeStatus:'Accepted'});
let captured=0;const diagnostics:string[]=[];
const server=new WebSocketServer({host:'127.0.0.1',port:0,maxPayload:OCPP_LIMITS.frameBytes,
 handleProtocols:protocols=>protocols.has('ocpp1.6')?'ocpp1.6':false,verifyClient:referenceAdmission(route)});
server.on('error',()=>{console.error('Native server qualification failed.');process.exitCode=1;});
server.on('listening',()=>{const address=server.address();if(!address||typeof address==='string')throw new Error('No fixture address');console.log(JSON.stringify({port:address.port,route}));});
server.on('connection',socket=>{
 const peer=new OcppPeer(socket,schema,async()=>{captured++;},(action,payload)=>state.handle(action,payload),code=>diagnostics.push(code));
 socket.once('close',()=>{peer.close();server.close(()=>console.log(JSON.stringify({closed:true,captured,diagnostics})));});
});
