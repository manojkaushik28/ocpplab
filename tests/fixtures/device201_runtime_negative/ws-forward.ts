/** Test-only exact ws forwarding; records only this owned pair's client for injection. */
import RealWebSocket,{WebSocketServer} from 'ws';
const clients:RealWebSocket[]=[];
const ForwardWebSocket=new Proxy(RealWebSocket,{construct(target,args,newTarget){const socket=Reflect.construct(target,args,newTarget) as RealWebSocket;if(typeof args[0]==='string'&&/^ws:\/\/127\.0\.0\.1:[0-9]+\/internal-device201\//.test(args[0]))clients.push(socket);return socket;}});
export {WebSocketServer};export default ForwardWebSocket;
export function currentClient(){if(clients.length!==1)throw Error('EXACT_OWNED_CLIENT_REQUIRED');return clients[0];}
export function resetClients(){if(clients.some(c=>c.readyState!==RealWebSocket.CLOSED))throw Error('OWNED_CLIENT_STILL_ACTIVE');clients.length=0;}
