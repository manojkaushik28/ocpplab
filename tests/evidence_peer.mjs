// Owned loopback peer; never logs or persists wire values, even on failure.
import {WebSocketServer} from 'ws';
const mode=process.env.LAB_EVIDENCE_MODE || 'roundtrip';
const server=new WebSocketServer({host:'127.0.0.1',port:0,path:'/owned-evidence',perMessageDeflate:false,maxPayload:65536,
 handleProtocols:protocols=>protocols.has('ocpp1.6')?'ocpp1.6':false});
let wireUnchanged=true,calls=0;
const token='sk-owned_fixture_0123456789',opaque='OWNED_OPAQUE_PRIVATE_VALUE';
server.on('connection',socket=>socket.on('message',bytes=>{
 let frame;try{frame=JSON.parse(bytes.toString());}catch{wireUnchanged=false;return;}
 if(frame[0]!==2){if(mode==='unknown' && frame[0]===4)wireUnchanged=wireUnchanged && frame[1]==='unknown-method-call';return;}
 calls++;const id=frame[1],action=frame[2],payload=frame[3];
 if(action==='BootNotification'){
  wireUnchanged=wireUnchanged && payload.chargePointSerialNumber==='SERIAL-OWNED-123';
  if(mode==='binary'){socket.send(Buffer.from('Bearer '+token));return;}
  if(mode==='capacity'){
   const details={};for(let i=0;i<260;i++)details['password'+i]=opaque+'-'+i;
   socket.send(JSON.stringify([4,id,'InternalError','Bearer '+token,details]));return;
  }
  if(mode==='invalid'){socket.send(JSON.stringify([3,id,{status:'Accepted',currentTime:'2026-12-24T00:00:00Z',interval:'Bearer '+token}]));return;}
  if(mode==='malformed')socket.send('{"authorization":"Bearer '+token+'"');
  const response=[3,id,{status:'Accepted',currentTime:'2026-12-24T00:00:00Z',interval:60}];
  if(mode==='unknown'){
   socket.send(JSON.stringify([2,'unknown-method-call','OwnedPrivateActionToken',{password:opaque}]));
   setTimeout(()=>{if(socket.readyState===1)socket.send(JSON.stringify(response));},60);return;
  }
  socket.send(JSON.stringify(response));
  if(mode==='duplicate')setTimeout(()=>{if(socket.readyState===1)socket.send(JSON.stringify(response));},30);
 }else if(action==='Authorize'){
  wireUnchanged=wireUnchanged && payload.idTag==='TAG-OWNED-123';
  socket.send(JSON.stringify([3,id,{idTagInfo:{status:'Accepted',parentIdTag:'PARENT-OWNED-123'}}]));
 }else if(action==='Heartbeat'){
  socket.send(JSON.stringify([4,id,'InternalError','Echo TAG-OWNED-123; Bearer '+token+'; '+opaque,
   {nested:[{authorization:'Bearer '+token,password:opaque,serialNumber:'SERIAL-OWNED-123'}]}]));
 }
}));
server.once('listening',()=>console.log(JSON.stringify({port:server.address().port})));
process.on('SIGTERM',()=>{for(const socket of server.clients)socket.terminate();server.close(()=>{console.log(JSON.stringify({wireUnchanged,calls}));process.exit(0);});});
