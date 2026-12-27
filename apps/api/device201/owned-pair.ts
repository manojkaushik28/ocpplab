import {RuntimeNewWorkSeal,requireRuntimeNewWorkSeal} from './runtime-new-work';
/** Only creates its own fresh loopback listener. No external endpoint input. */
import WebSocket,{WebSocketServer} from 'ws';
import {randomUUID} from 'node:crypto';
import {OCPP201_LOCAL_LIMITS,type Ocpp201Clock,type Ocpp201IdentityPort,type Ocpp201OwnedContext} from '../../../packages/contracts/ocpp201_runtime';
import {Ocpp201TransportFault,ownedOcpp201Context} from '../ocpp201_transport';
import {DEVICE_BASELINE,DEVICE_PROFILE,DEVICE_PROTOCOL,type Device201Validation} from './profile';
import {Device201Peer} from './transport';
import type {DevicePeerHooks} from './transport-types';
export type OpenDevicePair={newWorkSeal?:RuntimeNewWorkSeal;protocol:string;baselineId:string;profile:string;stationIdentity:string;context:Ocpp201OwnedContext;epoch:number;validation:Device201Validation;clock:Ocpp201Clock;identities:Ocpp201IdentityPort;stationHooks:DevicePeerHooks;csmsHooks:DevicePeerHooks;compression?:boolean;messageIds?:Set<string>};
export async function openDevicePair(input:OpenDevicePair):Promise<{station:Device201Peer;csms:Device201Peer;close:()=>Promise<void>}>{
 if(input.newWorkSeal!==undefined)requireRuntimeNewWorkSeal(input.newWorkSeal).assertOpen();
 const options={...input,context:ownedOcpp201Context(input.context)};
 if(options.protocol!==DEVICE_PROTOCOL||options.baselineId!==DEVICE_BASELINE||options.profile!==DEVICE_PROFILE||!/^[A-Za-z0-9_.-]{1,64}$/.test(options.stationIdentity)||!Number.isSafeInteger(options.epoch)||options.epoch<1||options.epoch>999999||!options.stationHooks||!options.csmsHooks||['observe','beforeDispatch','onReceive','onCall','onReplyWritten'].some(key=>typeof (options.stationHooks as any)[key]!=='function'||typeof (options.csmsHooks as any)[key]!=='function'))throw new Ocpp201TransportFault('EXPLICIT_DEVICE_CONTEXT_REQUIRED');
 options.validation.recheck();
 const route='/internal-device201/'+randomUUID()+'/'+options.stationIdentity;
 const deflate=options.compression===false?false:{threshold:0,serverNoContextTakeover:true,clientNoContextTakeover:true,concurrencyLimit:1};
 let admitted=false,csms:Device201Peer|null=null,client:WebSocket|null=null;
 let acceptResolve:(value:Device201Peer)=>void,acceptReject:(e:unknown)=>void;
 const connected=new Promise<Device201Peer>((resolve,reject)=>{acceptResolve=resolve;acceptReject=reject;});
 // Observe early rejection without replacing the original promise or its later failure.
 void connected.catch(()=>undefined);
 if(options.newWorkSeal!==undefined)options.newWorkSeal.assertOpen();
 const server=new WebSocketServer({host:'127.0.0.1',port:0,maxPayload:OCPP201_LOCAL_LIMITS.expandedTextBytes,maxFragments:64,maxBufferedChunks:64,skipUTF8Validation:false,perMessageDeflate:deflate,
  handleProtocols:p=>p.has('ocpp2.0.1')?'ocpp2.0.1':false,
  verifyClient:(info,done)=>{const protocols=String(info.req.headers['sec-websocket-protocol']||'').split(',').map(v=>v.trim());const valid=!admitted&&info.req.url===route&&protocols.length===1&&protocols[0]==='ocpp2.0.1'&&['127.0.0.1','::ffff:127.0.0.1'].includes(info.req.socket.remoteAddress||'');if(valid)admitted=true;done(valid,valid?101:404);}
 });
 server.on('connection',socket=>{try{csms=new Device201Peer(socket,{...options,role:'CSMS',hooks:options.csmsHooks});acceptResolve(csms);}catch(error){socket.terminate();acceptReject(error);}});
 try{
  await new Promise<void>((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  const address=server.address();if(!address||typeof address==='string')throw new Ocpp201TransportFault('OWNED_LISTENER_UNAVAILABLE');
  if(options.newWorkSeal!==undefined)options.newWorkSeal.assertOpen();
  client=new WebSocket('ws://127.0.0.1:'+address.port+route,'ocpp2.0.1',{maxPayload:OCPP201_LOCAL_LIMITS.expandedTextBytes,maxFragments:64,maxBufferedChunks:64,skipUTF8Validation:false,perMessageDeflate:deflate,handshakeTimeout:3000,followRedirects:false,maxRedirects:0});
  const socket=client;
  await new Promise<void>((resolve,reject)=>{socket.once('open',resolve);socket.once('error',()=>reject(new Ocpp201TransportFault('HANDSHAKE_REJECTED')));});
  if(options.newWorkSeal!==undefined)options.newWorkSeal.assertOpen();
  const station=new Device201Peer(socket,{...options,role:'Station',hooks:options.stationHooks});
  const peer=await connected;let closing:Promise<void>|null=null;
  const close=()=>closing??=(async()=>{const results=await Promise.allSettled([station.close(),peer.close()]);await new Promise<void>(resolve=>server.close(()=>resolve()));const drains=await Promise.allSettled([station.drain(),peer.drain()]);const failed=[...results,...drains].find(v=>v.status==='rejected');if(failed?.status==='rejected')throw failed.reason;})();
  return {station,csms:peer,close};
 }catch(error){client?.terminate();for(const socket of server.clients)socket.terminate();await new Promise<void>(resolve=>server.close(()=>resolve()));throw error;}
}
