import type {AuthorizationRuntime} from './authorization_runtime';
import { randomUUID } from 'node:crypto';
import WebSocket, { WebSocketServer, type VerifyClientCallbackAsync } from 'ws';
import { OcppPeer, OCPP_LIMITS, ProtocolFault, openLocalOcppSocket, type Payload, type CaptureSink, Schemas } from './ocpp16';

import {aggregateEnergy,wholeRegister,EnergyFault,ENERGY_REVISION} from '../../packages/contracts/energy';
import {referenceInput,type ReferenceProfile,type ReferenceFixture} from '../../packages/contracts/reference';
export type {ReferenceProfile} from '../../packages/contracts/reference';

export function referenceAdmission(route:string):VerifyClientCallbackAsync {
  let admitted=false;
  return (info,done)=>{
    const protocols=String(info.req.headers['sec-websocket-protocol'] || '').split(',').map(value=>value.trim());
    const valid=!admitted && info.req.url===route && protocols.includes('ocpp1.6') &&
      ['127.0.0.1','::ffff:127.0.0.1'].includes(info.req.socket.remoteAddress || '');
    if(valid)admitted=true;
    done(valid,valid?101:404,valid?'Accepted':'Not found');
  };
}

export class ReferenceState {
  registered = false;
  transactionId: number | null = null;
  meterWh = 0;
  connectorStatus = 'Available';
  private authorizedTag = '';
  private profile:ReferenceFixture;
  private counts=new Map<string,number>();
  private pendingDelays=new Set<()=>void>();
  private closed=false;
  private ordinal=0;
  private nextTransaction=1;
  private origin:number;
  constructor(profile:ReferenceProfile,seed=0,private authorization?:AuthorizationRuntime){
    if(!Number.isInteger(seed) || seed<0 || seed>2147483647)throw new Error('Invalid internal fixture seed.');
    this.profile=referenceInput(profile);this.origin=Date.parse(this.profile.clock.origin)+seed;
  }
  summary():any{return {revision:this.profile.revision,source:'Simulated',phase:this.closed?'Closed':'Active',registered:this.registered,
    meteringRevision:ENERGY_REVISION,connectorStatus:this.connectorStatus,transactionId:this.transactionId,meterWh:this.meterWh,eventOrdinal:this.ordinal,
    logicalTime:new Date(this.origin+this.ordinal*this.profile.clock.tickMs).toISOString(),clockMeaning:'Synthetic logical time; transport deadlines use wall time',...(this.authorization?{testIdentity:this.authorization.summary()}:{})};}
  cancelPending():void{for(const cancel of this.pendingDelays)cancel();this.pendingDelays.clear();}
  close():void{this.closed=true;this.cancelPending();}
  private async delay(ms:number):Promise<void>{
    if(!ms)return;
    await new Promise<void>((resolve,reject)=>{
      const cancel=()=>{clearTimeout(timer);this.pendingDelays.delete(cancel);reject(new ProtocolFault('InternalError','Owned reference closed before the delayed effect.'));};
      const timer=setTimeout(()=>{this.pendingDelays.delete(cancel);resolve();},ms);this.pendingDelays.add(cancel);
    });
  }
  async handle(action: string, payload: Payload): Promise<Payload> {
    if(this.closed)throw new ProtocolFault('InternalError','Owned reference is closed.');
    const count=(this.counts.get(action)||0)+1;this.counts.set(action,count);this.ordinal++;this.authorization?.advance();
    const rule=this.profile.rules.find(r=>r.action===action && r.onCall===count);
    if(rule?.delayMs)await this.delay(rule.delayMs);
    if(this.closed)throw new ProtocolFault('InternalError','Owned reference is closed.');
    if(rule?.errorCode)throw new ProtocolFault(rule.errorCode,'Configured owned reference error.');
    const currentTime=new Date(this.origin+this.ordinal*this.profile.clock.tickMs).toISOString();
    if (action === 'BootNotification') {
      this.registered = this.profile.bootStatus === 'Accepted';
      return { status: this.profile.bootStatus, currentTime, interval: 60 };
    }
    if (!this.registered) throw new ProtocolFault('SecurityError', 'Registration has not been accepted.');
    if (action === 'Heartbeat') return { currentTime };
    if (action === 'Authorize') {
      if(this.authorization){const info=this.authorization.info('Authorize',payload.idTag);this.authorizedTag=info.status==='Accepted'?payload.idTag:'';this.authorization.observe(action,info,payload.idTag);return {idTagInfo:info};}
      if (this.profile.authorizeStatus === 'Accepted') this.authorizedTag = payload.idTag;
      return { idTagInfo: { status: this.profile.authorizeStatus } };
    }
    if (action === 'StatusNotification') {
      if (![0, 1].includes(payload.connectorId)) throw new ProtocolFault('PropertyConstraintViolation', 'Unknown connector.');
      if (payload.connectorId === 1) this.connectorStatus = payload.status;
      return {};
    }
    if (action === 'StartTransaction') {
      if (this.transactionId !== null && !this.authorization) throw new ProtocolFault('OccurenceConstraintViolation', 'A transaction is already active.');
      if (payload.connectorId !== 1 || payload.meterStart < 0) throw new ProtocolFault('PropertyConstraintViolation', 'Invalid local connector or meter.');
      try{wholeRegister(payload.meterStart);}catch(error){if(error instanceof EnergyFault)throw new ProtocolFault(error.code,error.message);throw error;}
      if(this.authorization){
       const info=this.authorization.info('StartTransaction',payload.idTag,this.transactionId!==null);
       if(info.status==='Accepted' && (this.authorizedTag==='' || payload.idTag.toUpperCase()!==this.authorizedTag.toUpperCase()))info.status='Invalid';
       this.authorization.observe(action,info,payload.idTag);
       if(info.status!=='Accepted')return {transactionId:this.nextTransaction,idTagInfo:info};
       this.transactionId=this.nextTransaction++;this.meterWh=payload.meterStart;return {transactionId:this.transactionId,idTagInfo:info};
      }
      const accepted = this.authorizedTag !== '' && payload.idTag === this.authorizedTag;
      if (!accepted) return { transactionId: this.nextTransaction, idTagInfo: { status: 'Invalid' } };
      this.transactionId=this.nextTransaction++;this.meterWh=payload.meterStart;
      return { transactionId: this.transactionId, idTagInfo: { status: 'Accepted' } };
    }
    if (action === 'MeterValues') {
      if (this.transactionId === null || payload.transactionId !== this.transactionId || payload.connectorId !== 1) {
        throw new ProtocolFault('PropertyConstraintViolation', 'Meter values do not identify the active transaction.');
      }
      let meterWh=this.meterWh;
      for (const meter of payload.meterValue) for (const sample of meter.sampledValue) {
        let value:number|null;
        try{value=aggregateEnergy(sample);}catch(error){if(error instanceof EnergyFault)throw new ProtocolFault(error.code,error.message);throw error;}
        if(value!==null){if(value<meterWh)throw new ProtocolFault('PropertyConstraintViolation','Energy register cannot decrease.');meterWh=value;}
      }
      this.meterWh=meterWh;return {};
    }
    if (action === 'StopTransaction') {
      try{wholeRegister(payload.meterStop);}catch(error){if(error instanceof EnergyFault)throw new ProtocolFault(error.code,error.message);throw error;}
      if (this.transactionId === null || payload.transactionId !== this.transactionId || payload.meterStop < this.meterWh) {
        throw new ProtocolFault('PropertyConstraintViolation', 'Stop does not match the active transaction or meter.');
      }
      this.meterWh = payload.meterStop; this.transactionId = null;
      if(this.authorization){const info=this.authorization.info('StopTransaction',this.authorizedTag);this.authorization.observe(action,info);return {idTagInfo:info};}
      return { idTagInfo: { status: 'Accepted' } };
    }
    throw new ProtocolFault('NotSupported', 'Action is outside the internal reference subset.');
  }
}

export async function openReference(stationIdentity: string, schemas: Schemas, profile: ReferenceProfile,
                                    sink: CaptureSink,diagnostic:(code:string)=>void=()=>{},seed=0,handshakeTimeoutMs=30000,authorization?:AuthorizationRuntime): Promise<{
  station: OcppPeer; state: ReferenceState; interrupt:(code:string)=>void; close: (deadline?:number) => Promise<void>;
}> {
  const route = '/internal/' + randomUUID() + '/ocpp/' + encodeURIComponent(stationIdentity);
  const state = new ReferenceState(profile,seed,authorization);
  let counterpart: OcppPeer | null = null;
  let closing:Promise<void>|null=null;
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0, maxPayload: OCPP_LIMITS.frameBytes,
    handleProtocols: protocols => protocols.has('ocpp1.6') ? 'ocpp1.6' : false,
    verifyClient: referenceAdmission(route) });
  server.on('connection', socket => {
    if (socket.protocol !== 'ocpp1.6') { socket.close(1002, 'OCPP subprotocol required'); return; }
    counterpart = new OcppPeer(socket, schemas, async () => {}, (action, payload) => state.handle(action, payload));
  });
  await new Promise<void>((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Reference listener address unavailable.');
  let socket:WebSocket;
  try {
    socket=await openLocalOcppSocket(`ws://127.0.0.1:${address.port}${route}`,handshakeTimeoutMs);
  } catch (error) { for(const peer of server.clients)peer.terminate();server.close();throw error; }
  const station = new OcppPeer(socket, schemas, sink, async () => {
    throw new ProtocolFault('NotSupported', 'Inbound control actions are not enabled in the local subset.');
  },diagnostic);
  return { station, state, interrupt:(code:string)=>{station.cancelPending(code);state.cancelPending();},close: (deadline=Date.now()+6000) => {
    if(closing)return closing;
    closing=(async()=>{
    const remaining=()=>Math.max(0,deadline-Date.now());
    const force=()=>{state.close();socket.terminate();for(const peer of server.clients)peer.terminate();};
    const budgetTimer=setTimeout(force,remaining());
    try{
    const closed = new Promise<boolean>(resolve => {
      const timer = setTimeout(() => resolve(false), Math.min(2000,remaining()));
      if (socket.readyState === WebSocket.CLOSED) { clearTimeout(timer); resolve(true); return; }
      socket.once('close', () => { clearTimeout(timer); resolve(true); });
    });
    state.close();
    if(counterpart)counterpart.close();
    station.close();
    // Let the RFC 6455 closing handshake complete before closing the listener.
    // Destroying both sides immediately discards already buffered close frames.
    const graceful = await closed;
    // Always release this run's listener and sockets, even if the graceful
    // handshake failed. Forced closure cannot turn uncertain cleanup into a pass.
    if (!graceful) {
      socket.terminate();
      for (const peer of server.clients) peer.terminate();
    }
    let captureDrained=true;
    try{await station.drainCaptures(Math.max(1,Math.min(2000,remaining())));}catch{captureDrained=false;}
    if (counterpart) {counterpart.close();try{await counterpart.drainCaptures(Math.max(1,Math.min(2000,remaining())));}catch{captureDrained=false;}}
    await new Promise<void>((resolve,reject) => {
      const timer=setTimeout(()=>{
        for(const peer of server.clients)peer.terminate();
        reject(new ProtocolFault('CLEANUP_TIMEOUT','Internal listener did not finish closing.'));
      },Math.max(1,Math.min(2000,remaining())));
      server.close(()=>{clearTimeout(timer);resolve();});
    });
    if (!graceful) throw new ProtocolFault('CLEANUP_FORCED','Internal connection required forced closure.');
    if(!captureDrained)throw new ProtocolFault('CAPTURE_DRAIN_TIMEOUT','Internal captures did not finish before bounded closure.');
    if(Date.now()>deadline)throw new ProtocolFault('CLEANUP_TIMEOUT','Internal transport cleanup deadline expired.');
    }finally{clearTimeout(budgetTimer);}
    })();return closing;
  } };
}
