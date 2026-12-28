/** Bounded negative transport metadata. A diagnostic can never satisfy protocol capture or actuation. */
import {PgExecutionTransactions,type ExecutionEpochGuard} from './authority/execution';
import type {DatabaseFactory} from './source/postgres';
import type {OwnedRuntimeBinding} from './owned-runtime';
import type {DiagnosticPort,RuntimeTicket} from './runtime-ports';
import type {Ticket,CatalogPort} from './authority/ports';
import {compiledCatalog,compiledSessionOperation} from './authority/authority';
import {requireCompiledWrite} from './authority/capture';
import {SourceFault,LIMITS,type StoredRow} from './source/types';
import {canonical,closed,hash,source,sealRows} from './source/policy';
import {sameContext,freeze} from './types';
type Input=Parameters<DiagnosticPort['record']>[1];
function fail(code:string):never{throw new SourceFault(code);}
function noReturn(value:unknown){if(value!==undefined)fail('AUTHORITY_TAIL_NOT_SYNCHRONOUS');}
function inputCopy(input:Input):Input{
 const v=JSON.parse(canonical(input));closed(v,['code','severity','wireEpoch','action','captureStage']);
 if(!Number.isSafeInteger(v.wireEpoch)||v.wireEpoch<1||v.wireEpoch>999999||v.action!==null||!(v.code==='TRANSPORT_IGNORED'&&v.severity==='Info'&&v.captureStage==='Ignored'||v.code==='TRANSPORT_REJECTED'&&v.severity==='Blocking'&&v.captureStage==='Rejected'))fail('DIAGNOSTIC_STATIC_INPUT_REQUIRED');
 return freeze(v) as Input;
}
export class RetainedDeviceDiagnostics implements DiagnosticPort {
 readonly classification='RetainedPort' as const;private readonly execution:PgExecutionTransactions;
 private tail:Promise<unknown>=Promise.resolve();private pending=0;private ordinal=0;private failed=false;
 constructor(database:DatabaseFactory,private readonly owned:OwnedRuntimeBinding,private readonly catalog:CatalogPort=compiledCatalog){
  if(typeof database!=='function'||owned?.classification!=='OwnedRuntime'||typeof owned.original!=='function'||typeof owned.assertOriginal!=='function'||typeof owned.connection!=='function')fail('MANDATORY_DIAGNOSTIC_COMPOSITION');
  this.execution=new PgExecutionTransactions(database,catalog);
 }
 record(ticket:RuntimeTicket,input:Input){
  requireCompiledWrite(compiledSessionOperation(this.catalog),this.catalog);
  const value=inputCopy(input);if(this.failed)fail('DIAGNOSTIC_SOURCE_FAILED');if(this.pending>=8||this.ordinal>=64)fail('DIAGNOSTIC_LIMIT');this.pending++;
  const result=this.tail.then(()=>this.write(ticket,value));this.tail=result.then(()=>{},()=>{});return result.finally(()=>{this.pending--;});
 }
 private async write(ticket:RuntimeTicket,value:Input){
  try{
   if(this.failed)fail('DIAGNOSTIC_SOURCE_FAILED');if(this.ordinal>=64)fail('DIAGNOSTIC_LIMIT');
   if(ticket!==this.owned.original()||ticket.classification!=='RetainedPort')fail('ORIGINAL_RUNTIME_REFERENCE_REQUIRED');noReturn(this.owned.assertOriginal(ticket));
   const observation=this.owned.connection(ticket),check=()=>{
    noReturn(this.owned.assertOriginal(ticket));noReturn(observation.assertLive());
    if(!sameContext(observation.context,ticket.context)||observation.executionFence!==ticket.executionFence||observation.sourceFingerprint!==ticket.sourceFingerprint||value.wireEpoch>observation.status.wireEpoch)fail('ORIGINAL_DIAGNOSTIC_CONTEXT_REQUIRED');
   };check();
   const metadata=(t:Ticket,wire:number|null)=>{if(wire!==null||!sameContext(t.context,ticket.context)||t.executionFence!==ticket.executionFence||t.sourceFingerprint!==ticket.sourceFingerprint)fail('DIAGNOSTIC_METADATA_ONLY');check();};
   const epochs:ExecutionEpochGuard={classification:'OwnedRuntime',assertCurrent:async()=>{fail('DIAGNOSTIC_METADATA_ONLY');},checkFresh:(t,wire)=>{metadata(t,wire);}};
   const id='diagnostic-'+(this.ordinal+1);
   const result=await this.execution.active(ticket,epochs,{kind:'Session',wireEpoch:null},async scope=>{
    const seal=sealRows(await scope.source.loadAdmission(),ticket.context,ticket.executionFence);check();if(hash(seal)!==ticket.sourceFingerprint)fail('ORIGINAL_DIAGNOSTIC_SOURCE_REQUIRED');
    if(await scope.source.get('DeviceDiagnostic',id))fail('ORIGINAL_DIAGNOSTIC_ALREADY_RETAINED');
    const payload=freeze({format:'local-device201-diagnostic@1',context:{...ticket.context},executionFence:ticket.executionFence,sourceFingerprint:ticket.sourceFingerprint,...value}),text=canonical(payload),rows=await scope.source.list();check();
    if(rows.length>=LIMITS.entries||rows.reduce((n,row)=>n+row.byteLength,0)+Buffer.byteLength(text)>LIMITS.totalBytes)fail('DIAGNOSTIC_LIMIT');
    const row:StoredRow={kind:'DeviceDiagnostic',id,epoch:value.wireEpoch,fingerprint:hash(payload),semantics:'Observation',byteLength:Buffer.byteLength(text),payload};await scope.source.insert(row);check();
    const original=await scope.source.get(row.kind,row.id);check();if(!original||hash(original)!==hash(row))fail('ORIGINAL_DIAGNOSTIC_WRITE_UNCONFIRMED');
    scope.beforeCommit({afterFenceWait:async()=>{const retained=await scope.source.get(row.kind,row.id);if(!retained||hash(retained)!==hash(row))fail('ORIGINAL_DIAGNOSTIC_CHANGED');check();},checkFresh:check});return source(original,'RetainedPort');
   });this.ordinal++;return result;
  }catch(error){this.failed=true;throw error;}
 }
}
