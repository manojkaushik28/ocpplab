/** Private retained writes must stage their original producer in the SAME source transaction. */
import type {SourceRef,TxCore} from '../types';
import type {SourceSeal,StoredRow,Transaction,WireIdentity} from './types';
import {SourceFault} from './types';
/** A swallowed duplicate or unfinished callback never grants a successful stage.
 * Drain the sole started write before the enclosing source transaction can exit. */
export async function producerWrite<T>(invoke:(write:()=>Promise<T>)=>Promise<T>,body:()=>Promise<T>):Promise<T>{
 let attempts=0,ended=false,settled=false,violated=false,pending:Promise<T>|null=null;
 const write=():Promise<T>=>{
  attempts++;
  if(ended||attempts!==1){violated=true;return Promise.reject(new SourceFault('PRODUCER_WRITE_ALREADY_USED'));}
  pending=Promise.resolve().then(body).finally(()=>{settled=true;});return pending;
 };
 try{
  const result=await invoke(write),completed=settled;ended=true;
  if(pending!==null)await pending;
  if(attempts!==1)throw new SourceFault(attempts===0?'PRODUCER_SUBJECT_NOT_WRITTEN':'PRODUCER_WRITE_ALREADY_USED');
  if(violated)throw new SourceFault('PRODUCER_WRITE_ALREADY_USED');
  if(!completed)throw new SourceFault('PRODUCER_WRITE_NOT_AWAITED');
  return result;
 }catch(error){ended=true;if(pending!==null)try{await pending;}catch{}throw error;}
}
export interface SourceBirthPort {
 readonly classification:'RetainedPort';
 /** The mandatory factory invokes write exactly once inside ProducerProvenance.stage(). */
 createCore(tx:Transaction,seal:SourceSeal,payload:TxCore,originalInput:unknown,write:()=>Promise<SourceRef>):Promise<SourceRef>;
 createWire(tx:Transaction,seal:SourceSeal,rawId:string,identity:WireIdentity,actualRequest:unknown,write:()=>Promise<SourceRef>):Promise<SourceRef>;
 /** Existing originals are check-only. Missing producer rows/payloads cannot be backfilled. */
 requireCore(tx:Transaction,seal:SourceSeal,original:StoredRow):Promise<void>;
 requireWire(tx:Transaction,seal:SourceSeal,rawId:string,identity:WireIdentity,original:StoredRow):Promise<void>;
 /** A captured-frame read retains the independently bound wire producers. */
 requireFrame(tx:Transaction,seal:SourceSeal,original:StoredRow):Promise<void>;
}
