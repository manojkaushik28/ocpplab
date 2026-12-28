import {requestForm,diagnosticMessages} from './offline_forms';
// Original local implementation. Normative schemas stay in the verified, ignored artifact cache.
import {schemaField} from './evidence';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { Validator } from 'jsonschema';
import {assertOcpp16ContextSchema,validateOcpp16Context} from './ocpp16-schema-context';
import WebSocket from 'ws';

export const OCPP_LIMITS = { frameBytes: 65536, outstanding: 8, timeoutMs: 30000, history: 4096,
  queuedFrames: 64, queuedBytes: 524288 };
export const LOCAL_ACTIONS = ['BootNotification', 'Heartbeat', 'StatusNotification', 'Authorize',
  'StartTransaction', 'MeterValues', 'StopTransaction'];
export const BASELINE = 'ocpp16-ed2-errata-2025-04';
export const TRANSPORT_REVISION = 'local-ocpp16-transport@3';
export const VALIDATION_REVISION='local-ocpp16-validation@2';
export type ValidationReference={revision:string;baseline:string;kind:'payload-schema'|'rpc-error-envelope'|'unsupported-action';schemaId:string|null;schemaPath:string|null;schemaSha256:string|null};
export type Payload = Record<string, any>;
export type Frame = [2, string, string, Payload] | [3, string, Payload] |
  [4, string, string, string, Payload];
export type Capture = { epoch: string; direction: 'out' | 'in'; action: string;
  frame: Frame; capturedAt: string; schemaValid: boolean;captureOrdinal:number;validationReference:ValidationReference;schemaFaultCode:string|null };
export type CaptureSink = (capture: Capture) => Promise<void>;
export class ProtocolFault extends Error {
  constructor(public code: string, message: string) { super(message); }
}

export async function openLocalOcppSocket(address: string, timeoutMs = OCPP_LIMITS.timeoutMs): Promise<WebSocket> {
  const url = new URL(address);
  if (url.protocol !== 'ws:' || !['127.0.0.1','localhost'].includes(url.hostname) ||
      url.username || url.password || url.hash || !Number.isInteger(timeoutMs) || timeoutMs<1 || timeoutMs>30000) {
    throw new ProtocolFault('INVALID_LOCAL_ENDPOINT','Use a bounded loopback OCPP transport.');
  }
  const deadline=Date.now()+timeoutMs;
  const socket = new WebSocket(address,'ocpp1.6',{maxPayload:OCPP_LIMITS.frameBytes,handshakeTimeout:timeoutMs,followRedirects:false,maxRedirects:0});
  await new Promise<void>((resolve,reject)=>{
    let settled=false;
    const fail=(code:string)=>{
      if(settled)return;
      settled=true;clearTimeout(timer);socket.terminate();
      reject(new ProtocolFault(code,'The local OCPP handshake did not complete.'));
    };
    const timer=setTimeout(()=>fail('HANDSHAKE_TIMEOUT'),Math.max(1,deadline-Date.now()));
    socket.once('open',()=>{
      if(settled){socket.terminate();return;}
      if(socket.protocol!=='ocpp1.6'){fail('HANDSHAKE_REJECTED');return;}
      settled=true;clearTimeout(timer);resolve();
    });
    socket.once('error',()=>fail(Date.now()>=deadline?'HANDSHAKE_TIMEOUT':'HANDSHAKE_REJECTED'));
    socket.once('close',()=>fail('HANDSHAKE_REJECTED'));
  });
  return socket;
}

function object(value: unknown): value is Payload {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function bounded(value: unknown, depth = 0): number {
  if (depth > 16) throw new ProtocolFault('FormationViolation', 'Payload nesting exceeds the local limit.');
  if (value === null || typeof value !== 'object') return 1;
  let count = 1;
  for (const item of Object.values(value)) {
    count += bounded(item, depth + 1);
    if (count > 4096) throw new ProtocolFault('FormationViolation', 'Payload item count exceeds the local limit.');
  }
  return count;
}

export function parseFrame(text: string): Frame {
  if (Buffer.byteLength(text, 'utf8') > OCPP_LIMITS.frameBytes) {
    throw new ProtocolFault('FormationViolation', 'Frame exceeds the local byte limit.');
  }
  let value: any;
  try { value = JSON.parse(text); } catch { throw new ProtocolFault('FormationViolation', 'Invalid JSON.'); }
  bounded(value);
  if (!Array.isArray(value) || typeof value[1] !== 'string' || value[1].length < 1 || value[1].length > 36) {
    throw new ProtocolFault('FormationViolation', 'Invalid RPC envelope or message ID.');
  }
  if (value[0] === 2 && value.length === 4 && typeof value[2] === 'string' &&
      /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(value[2]) && object(value[3])) return value as Frame;
  if (value[0] === 3 && value.length === 3 && object(value[2])) return value as Frame;
  const errors = ['NotImplemented', 'NotSupported', 'InternalError', 'ProtocolError', 'SecurityError',
    'FormationViolation', 'PropertyConstraintViolation', 'OccurenceConstraintViolation',
    'TypeConstraintViolation', 'GenericError'];
  if (value[0] === 4 && value.length === 5 && errors.includes(value[2]) &&
      typeof value[3] === 'string' && value[3].length <= 512 && object(value[4])) return value as Frame;
  throw new ProtocolFault('FormationViolation', 'Unsupported or malformed RPC envelope.');
}

export class Schemas {
  readonly bundleSha256: string;
  private validator = new Validator();
  private schemas = new Map<string, any>();
  private references=new Map<string,{schemaId:string;schemaPath:string;schemaSha256:string}>();
  constructor() {
    const manifest = JSON.parse(readFileSync('docs/standards/ocpp16-baseline-candidate.json', 'utf8'));
    this.bundleSha256 = manifest.bundle_sha256;
    for (const artifact of manifest.artifacts) {
      if (!/^schemas\/json\/[A-Za-z]+\.json$/.test(artifact.path)) continue;
      const bytes = readFileSync('.local/standards/OCPP_1.6_documentation/' + artifact.path);
      if (bytes.length !== artifact.bytes || createHash('sha256').update(bytes).digest('hex') !== artifact.sha256) {
        throw new Error('Local OCPP schema differs from the approved artifact. Run standards:fetch.');
      }
      const name=artifact.path.slice('schemas/json/'.length,-5),schema=JSON.parse(bytes.toString('utf8'));
      assertOcpp16ContextSchema(schema);
      this.schemas.set(name,schema);this.references.set(name,{schemaId:schema.id,schemaPath:artifact.path,schemaSha256:artifact.sha256});
    }
    if (this.schemas.size !== manifest.json_schema_count) throw new Error('Incomplete approved schema bundle.');
  }
  names(): string[] { return Array.from(this.schemas.keys()).sort(); }
  private formsCache:any[]|null=null;
  offlineForms():any[]{
    if(this.formsCache)return this.formsCache;
    const names=this.names().filter(name=>!name.endsWith('Response'));
    if(names.length!==28)throw new ProtocolFault('NotImplemented','The complete private request form catalog is unavailable.');
    const forms=names.map(action=>requestForm(action,this.schemas.get(action),this.reference(action,2)));
    for(const form of forms)this.require(form.action,form.example[3]);
    this.formsCache=forms;return forms;
  }
  diagnostics(action:string,payload:unknown,response=false):{items:{field:string;rule:string;message:string}[];count:number;truncated:boolean}{
    const schema=this.schemas.get(action+(response?'Response':''));
    if(!schema)throw new ProtocolFault('NotImplemented','Action has no pinned schema.');
    bounded(payload);
    const errors=validateOcpp16Context(this.validator,payload,schema).errors;
    const items=errors.slice(0,32).map(error=>{
      const path=error.name==='required' && typeof error.argument==='string'?error.property+'.'+error.argument:error.property;
      const rule=/^[A-Za-z]{1,32}$/.test(error.name)?error.name:'schema';
      return {field:schemaField(path,schema),rule,message:diagnosticMessages[rule] || 'Use a value allowed by the pinned action schema.'};
    });
    return {items,count:errors.length,truncated:errors.length>items.length};
  }

  reference(action:string,type:2|3|4):ValidationReference{
    const common={revision:VALIDATION_REVISION,baseline:BASELINE};
    if(type===4)return {...common,kind:'rpc-error-envelope',schemaId:null,schemaPath:null,schemaSha256:null};
    const found=this.references.get(action+(type===3?'Response':''));
    return found?{...common,kind:'payload-schema',...found}:{...common,kind:'unsupported-action',schemaId:null,schemaPath:null,schemaSha256:null};
  }
  private issues(action:string,payload:unknown,response=false):{field:string;rule:string}[]{
    const schema = this.schemas.get(action + (response ? 'Response' : ''));
    if (!schema) throw new ProtocolFault('NotImplemented', 'Action has no pinned schema.');
    bounded(payload);
    // No remote schema retrieval, generated code or caller-supplied schema is used.
    return validateOcpp16Context(this.validator,payload,schema).errors.map(error=>({field:schemaField(error.property,schema),rule:error.name}));
  }
  validate(action: string, payload: unknown, response = false): string[] {
    return this.issues(action,payload,response).map(error=>`${error.field}: ${error.rule}`);
  }
  failureCode(action:string,payload:unknown,response=false):string|null{
    const errors=this.issues(action,payload,response);if(!errors.length)return null;
    const rules=errors.map(error=>error.rule);
    if(rules.includes('type'))return 'TypeConstraintViolation';
    if(rules.includes('required'))return 'ProtocolError';
    if(rules.some(rule=>['minItems','maxItems','minProperties','maxProperties'].includes(rule)))return 'OccurenceConstraintViolation';
    if(rules.includes('additionalProperties'))return 'FormationViolation';
    return 'PropertyConstraintViolation';
  }
  require(action: string, payload: unknown, response = false): void {
    const code=this.failureCode(action,payload,response);
    if(code)throw new ProtocolFault(code,'Payload does not match the pinned action schema.');
  }
}

type Pending = { action: string; resolve: (payload: Payload) => void; reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>; settling: boolean };

export class OcppPeer {
  readonly epoch = randomUUID();
  private pending = new Map<string, Pending>();
  private seen = new Set<string>();
  private closed = false;
  private receiving = Promise.resolve();
  private queuedFrames = 0;
  private queuedBytes = 0;
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  private captureOrdinal=0;
  private inFlightCaptures=0;
  constructor(private socket: WebSocket, private schemas: Schemas,
              private sink: CaptureSink, private handler: (action: string, payload: Payload) => Promise<Payload>,
              private diagnostic: (code: string) => void = () => {}) {
    socket.on('message', (bytes, binary) => {
      if (this.closed) {this.diagnostic('CLOSED_TRAFFIC_IGNORED');return;}
      if (binary) { this.shutdown('BINARY_FRAME_REJECTED',1003,'Text messages required'); return; }
      const text=bytes.toString();
      const size=Buffer.byteLength(text,'utf8');
      if(this.queuedFrames>=OCPP_LIMITS.queuedFrames || this.queuedBytes+size>OCPP_LIMITS.queuedBytes){
        this.shutdown('RECEIVE_CAPACITY_EXCEEDED',1008,'Local receive queue limit');return;
      }
      this.queuedFrames++;this.queuedBytes+=size;
      // Sequential handling also prevents two starts from racing in the reference CSMS.
      this.receiving = this.receiving.then(() => this.receive(text))
        .catch(() => { this.diagnostic('EVIDENCE_OR_HANDLER_FAILURE'); this.close(); })
        .finally(()=>{this.queuedFrames--;this.queuedBytes-=size;});
    });
    socket.on('close', () => {
      if(this.closeTimer!==null){clearTimeout(this.closeTimer);this.closeTimer=null;}
      this.failPending('CONNECTION_CLOSED');
    });
    socket.on('error', () => this.shutdown('CONNECTION_ERROR',1002,'Local connection error'));
    if(socket.readyState!==WebSocket.OPEN || socket.protocol!=='ocpp1.6'){
      this.shutdown('SUBPROTOCOL_REQUIRED',1002,'OCPP subprotocol required');
      throw new ProtocolFault('SUBPROTOCOL_REQUIRED','An open negotiated ocpp1.6 socket is required.');
    }
  }
  private shutdown(code:string,closeCode:number,reason:string):void {
    if(code!=='CONNECTION_CLOSED')this.diagnostic(code);
    this.failPending(code);
    if(this.socket.readyState===WebSocket.CLOSED || this.closeTimer!==null)return;
    this.closeTimer=setTimeout(()=>{
      this.closeTimer=null;this.diagnostic('CLOSE_TIMEOUT');this.socket.terminate();
    },2000);
    try{this.socket.close(closeCode,reason);}catch{this.socket.terminate();}
  }
  private failPending(code: string): void {
    this.closed = true;
    this.cancelPending(code);
  }
  cancelPending(code: string): void {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer); entry.reject(new ProtocolFault(code, 'Protocol connection is unavailable.'));
    }
    this.pending.clear();
  }
  private async capture(frame: Frame, action: string, direction: 'in' | 'out', valid: boolean): Promise<void> {
    const ordinal=++this.captureOrdinal;
    if(!Number.isSafeInteger(ordinal)){this.diagnostic('CAPTURE_SEQUENCE_EXHAUSTED');throw new ProtocolFault('CAPTURE_SEQUENCE_EXHAUSTED','Capture sequence is unavailable.');}
    const validationReference=this.schemas.reference(action,frame[0]);
    let schemaFaultCode:string|null=null;
    if(!valid){
      if(validationReference.kind==='unsupported-action')schemaFaultCode='NotImplemented';
      else if(frame[0]!==4)schemaFaultCode=this.schemas.failureCode(action,frame[0]===2?frame[3]:frame[2],frame[0]===3);
    }
    this.inFlightCaptures++;
    try{await this.sink({ epoch: this.epoch, direction, action, frame,
      capturedAt: new Date().toISOString(), schemaValid: valid,captureOrdinal:ordinal,validationReference,schemaFaultCode });}
    finally{this.inFlightCaptures--;}
  }
  async call(action: string, payload: Payload, timeoutMs = OCPP_LIMITS.timeoutMs): Promise<Payload> {
    if (this.closed || this.socket.readyState !== WebSocket.OPEN) throw new ProtocolFault('CONNECTION_CLOSED', 'Connection is not open.');
    if (this.pending.size >= OCPP_LIMITS.outstanding) throw new ProtocolFault('CAPACITY_EXCEEDED', 'Too many outstanding requests.');
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000) throw new Error('Invalid action deadline.');
    this.schemas.require(action, payload);
    const id = randomUUID();
    const text=JSON.stringify([2,id,action,payload]);
    // Clone the validated wire snapshot before any asynchronous sink. A caller
    // cannot change the message or its size while evidence storage is pending.
    const frame=parseFrame(text);
    // Reserve the slot synchronously before awaiting evidence storage.
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id); reject(new ProtocolFault('STEP_TIMEOUT', 'Response deadline expired.'));
      }, timeoutMs);
      this.pending.set(id, { action, resolve, reject, timer, settling: false });
      this.capture(frame, action, 'out', true).then(() => {
        if (!this.pending.has(id) || this.closed) return;
        this.socket.send(text, error => {
          if (error) { clearTimeout(timer); this.pending.delete(id); reject(new ProtocolFault('SEND_FAILED', 'Message was not confirmed sent.')); }
        });
      }).catch(error => {
        clearTimeout(timer); this.pending.delete(id);
        reject(error instanceof ProtocolFault ? error : new ProtocolFault('EVIDENCE_FAILED', 'Required evidence could not be stored.'));
      });
    });
  }
  private async receive(text: string): Promise<void> {
    if(this.closed){this.diagnostic('CLOSED_TRAFFIC_IGNORED');return;}
    let frame: Frame;
    try { frame = parseFrame(text); }
    catch { this.diagnostic('MALFORMED_FRAME'); return; }
    if (frame[0] !== 2) {
      const entry = this.pending.get(frame[1]);
      if (!entry || entry.settling) { this.diagnostic('UNMATCHED_OR_DUPLICATE_RESPONSE'); return; }
      entry.settling = true;
      const valid = frame[0] === 4 || this.schemas.validate(entry.action, frame[2], true).length === 0;
      await this.capture(frame, entry.action, 'in', valid);
      if (!this.pending.has(frame[1])) { this.diagnostic('LATE_RESPONSE'); return; }
      this.pending.delete(frame[1]); clearTimeout(entry.timer);
      if (!valid) entry.reject(new ProtocolFault('INVALID_RESPONSE', 'Response failed schema validation.'));
      else if (frame[0] === 4) entry.reject(new ProtocolFault(frame[2], 'Counterpart returned a protocol error.'));
      else entry.resolve(frame[2]);
      return;
    }
    if (this.seen.has(frame[1])) { this.diagnostic('DUPLICATE_CALL'); return; }
    if (this.seen.size >= OCPP_LIMITS.history) { this.close(); return; }
    this.seen.add(frame[1]);
    const action = frame[2];
    let reply: Frame;
    let valid = false;
    try {
      this.schemas.require(action, frame[3]); valid = true;
      await this.capture(frame, action, 'in', true);
      if(this.closed)return;
      if (!LOCAL_ACTIONS.includes(action)) throw new ProtocolFault('NotSupported', 'Action is outside the selected local subset.');
      const payload = await this.handler(action, frame[3]);
      this.schemas.require(action, payload, true);
      reply = [3, frame[1], payload];
    } catch (error) {
      if (!(error instanceof ProtocolFault)) throw error;
      if (!valid) await this.capture(frame, action, 'in', false);
      reply = [4, frame[1], error.code, error.message, {}];
    }
    const replyText=JSON.stringify(reply);
    parseFrame(replyText);
    await this.capture(reply, action, 'out', true);
    if (!this.closed) this.socket.send(replyText);
  }
  available():boolean{return !this.closed && this.socket.readyState===WebSocket.OPEN;}
  close(): void { this.shutdown('CONNECTION_CLOSED',1000,'Local run finished'); }
  async drainCaptures(timeoutMs=2000):Promise<void>{
    if(!Number.isInteger(timeoutMs) || timeoutMs<1 || timeoutMs>2000)throw new Error('Invalid capture drain deadline.');
    let expired=false;const timer=setTimeout(()=>{expired=true;},timeoutMs);
    try{
      while(this.inFlightCaptures>0 || this.queuedFrames>0){
        if(expired){this.diagnostic('CAPTURE_DRAIN_TIMEOUT');throw new ProtocolFault('CAPTURE_DRAIN_TIMEOUT','Pending capture did not finish before bounded closure.');}
        await new Promise(resolve=>setTimeout(resolve,5));
      }
    }finally{clearTimeout(timer);}
  }
}
