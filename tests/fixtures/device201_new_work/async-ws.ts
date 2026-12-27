/** TEST ONLY asynchronous in-memory server event mechanics. No network or handshake proof. */
import {EventEmitter} from 'node:events';
export const state={listeners:0,servers:0,clients:0,serverCloses:0,terminations:0,connections:0,closeIncomingBeforeConnection:false,beforeConnection:null as null|(()=>void)};
let current:WebSocketServer|null=null;
export function reset(){if(state.listeners||state.servers||state.clients)throw Error('ASYNC_WS_FIXTURE_NOT_CLOSED');state.serverCloses=state.terminations=state.connections=0;state.beforeConnection=null;state.closeIncomingBeforeConnection=false;}
class MemorySocket extends EventEmitter{
 readyState=1;protocol='ocpp2.0.1';extensions='';_socket={remoteAddress:'127.0.0.1'};
 constructor(private client=false){super();if(client)state.clients++;}
 send(){throw Error('NO_CONTROLLED_SEND_ALLOWED');}
 close(){if(this.readyState!==3){this.readyState=3;if(this.client)state.clients--;this.emit('close');}}
 terminate(){state.terminations++;this.close();}
}
export class WebSocketServer extends EventEmitter{
 clients=new Set<MemorySocket>();private closed=false;
 constructor(_options:unknown){super();if(current)throw Error('MULTIPLE_SYNTHETIC_SERVERS_REFUSED');current=this;state.servers++;state.listeners++;queueMicrotask(()=>this.emit('listening'));}
 address(){return {address:'127.0.0.1',family:'IPv4',port:32123};}
 close(done:()=>void){if(!this.closed){this.closed=true;state.serverCloses++;state.servers--;state.listeners--;if(current===this)current=null;}queueMicrotask(done);}
}
export default class WebSocket extends MemorySocket{
 static OPEN=1;static CLOSED=3;
 constructor(_url:string,_protocol:string,_options:unknown){super(true);const server=current;if(!server)throw Error('SYNTHETIC_SERVER_REQUIRED');queueMicrotask(()=>{
  const socket=new MemorySocket();server.clients.add(socket);socket.once('close',()=>server.clients.delete(socket));state.beforeConnection?.();if(state.closeIncomingBeforeConnection)socket.close();state.connections++;server.emit('connection',socket);this.emit('open');
 });}
}
