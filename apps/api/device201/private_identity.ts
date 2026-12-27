/** Private source adapter; no route/catalog registration. Raw wire identities never become evidence. */
import {LocalOcpp201Identities} from '../identity201';
import {contextCopy} from './types';
import {admissionSealRows,sealRows,hash,source} from './source/policy';
import {SourceFault,type Transaction,type PrivateIdentityPort,type Context,type SourceSeal} from './source/types';
function equalContext(a:Context,b:Context){return a.workspaceId===b.workspaceId&&a.environmentId===b.environmentId&&a.runId===b.runId&&a.stationId===b.stationId;}
export class OriginalDeviceIdentityPort implements PrivateIdentityPort{
 private readonly context:Context;
 constructor(context:Context){this.context=contextCopy(context);}
 private async original(tx:Transaction):Promise<{seal:SourceSeal;identities:LocalOcpp201Identities}>{
  const rows=await tx.loadAdmission();if(!equalContext(rows.context,this.context))throw new SourceFault('PRIVATE_IDENTITY_CONTEXT');const seal=admissionSealRows(rows,this.context);
  if(typeof rows.identitySeed!=='string')throw new SourceFault('ORIGINAL_IDENTITY_SOURCE_MISSING');return {seal,identities:new LocalOcpp201Identities(rows.identitySeed,seal.identityAliases)};
 }
 async rpc(tx:Transaction,rawId:string,epoch:number,action:string){
  await this.original(tx);if(typeof rawId!=='string'||rawId.length<1||rawId.length>36||/[\u0000-\u001f\u007f]/.test(rawId))throw new SourceFault('PRIVATE_RPC_INVALID');
  const found=await tx.wireIdentity(rawId,epoch);await this.original(tx);if(!found||found.action!==action||found.epoch!==epoch)throw new SourceFault('ORIGINAL_RPC_MAPPING_MISSING');return found;
 }
 async identity(tx:Transaction,rawToken:string):Promise<string|null>{
  const {seal,identities}=await this.original(tx);if(typeof rawToken!=='string'||rawToken.length<1||rawToken.length>36)return null;
  let matched:string|null=null;for(const alias of seal.identityAliases)if(identities.wireToken(alias).idToken===rawToken){if(matched!==null)throw new SourceFault('PRIVATE_IDENTITY_ALIAS_COLLISION');matched=alias;}
  await this.original(tx);return matched;
 }
 async transaction(tx:Transaction,rawId:string):Promise<string|null>{
  const {identities}=await this.original(tx);if(typeof rawId!=='string'||rawId.length<1||rawId.length>36)return null;
  const rows=await tx.list('TransactionCore');if(rows.length>256)throw new SourceFault('TRANSACTION_SOURCE_LIMIT');let matched:string|null=null;const seen=new Set<string>();
  for(const row of rows){source(row,tx.classification);const p=row.payload as any;
   if(row.kind!=='TransactionCore'||p?.format!=='local-device201-transaction-core@1'||p.id!==row.id||typeof p.transactionAlias!=='string'||!/^tx-[1-9][0-9]{0,2}$/.test(p.transactionAlias)||hash(p)!==row.fingerprint)throw new SourceFault('ORIGINAL_TRANSACTION_SOURCE_INVALID');
   if(seen.has(p.transactionAlias))continue;seen.add(p.transactionAlias);if(identities.wireTransactionId(p.transactionAlias)===rawId){if(matched!==null)throw new SourceFault('PRIVATE_TRANSACTION_ALIAS_COLLISION');matched=p.transactionAlias;}
  }
  await this.original(tx);return matched;
 }
}
/** First execution only: an execution aid, not authority/source proof. */
export async function loadLiveDeviceIdentities(tx:Transaction,context:Context,fence:string,guard:()=>Promise<void>):Promise<LocalOcpp201Identities>{
 const original=contextCopy(context);if(typeof guard!=='function'||typeof fence!=='string'||!fence.length)throw new SourceFault('CURRENT_GUARD_REQUIRED');await guard();const rows=await tx.loadAdmission();const seal=sealRows(rows,original,fence);await guard();
 const latest=await tx.loadAdmission();if(hash(sealRows(latest,original,fence))!==hash(seal)||typeof latest.identitySeed!=='string')throw new SourceFault('ORIGINAL_IDENTITY_SOURCE_CHANGED');const identities=new LocalOcpp201Identities(latest.identitySeed,seal.identityAliases);await guard();const final=await tx.loadAdmission();if(hash(sealRows(final,original,fence))!==hash(seal))throw new SourceFault('ORIGINAL_IDENTITY_SOURCE_CHANGED');return identities;
}
