import {createHash} from 'node:crypto';
import type {Ocpp201IdentityPort} from '../../packages/contracts/ocpp201_runtime';

/** Private run material; never put this instance/seed or its return values in evidence. */
export class LocalOcpp201Identities implements Ocpp201IdentityPort {
 private readonly seed:string;
 private readonly aliases:readonly string[];
 private messageOrdinal=0;
 private readonly messages=new Set<string>();
 private readonly transactions=new Map<string,string>();
 private readonly transactionOwners=new Map<string,string>();
 constructor(privateSeed:string,aliases:readonly string[]){
  if(!/^[a-f0-9]{64}$/.test(privateSeed))throw new Error('IDENTITY_SEED_INVALID');
  if(aliases.length>64||new Set(aliases).size!==aliases.length||aliases.some(alias=>!validIdentityAlias(alias)))throw new Error('IDENTITY_ALIASES_INVALID');
  this.seed=privateSeed;this.aliases=aliases.slice();
 }
 private digest(purpose:string,value:string):string{return createHash('sha256').update(this.seed+'|local201|'+purpose+'|'+value).digest('hex');}
 nextMessageId():string{
  if(this.messageOrdinal>=1000000)throw new Error('MESSAGE_ID_BUDGET_EXHAUSTED');
  this.messageOrdinal++;
  const id='m-'+this.digest('message',String(this.messageOrdinal)).slice(0,32);
  if(this.messages.has(id))throw new Error('MESSAGE_ID_DUPLICATE');this.messages.add(id);return id;
 }
 wireToken(alias:string):{idToken:string;type:'Local'}{
  if(!this.aliases.includes(alias))throw new Error('IDENTITY_ALIAS_UNKNOWN');
  return {idToken:'l-'+this.digest('token',alias).slice(0,32),type:'Local'};
 }
 wireTransactionId(alias:string):string{
  if(!/^tx-[1-9][0-9]{0,5}$/.test(alias))throw new Error('TRANSACTION_ALIAS_INVALID');
  const retained=this.transactions.get(alias);if(retained!==undefined)return retained;
  const value=this.digest('transaction',alias);
  // Deterministic UUID-shaped run/station namespace, independent of CSMS replies.
  const id=value.slice(0,8)+'-'+value.slice(8,12)+'-4'+value.slice(13,16)+'-a'+value.slice(17,20)+'-'+value.slice(20,32);
  if(this.transactionOwners.has(id))throw new Error('TRANSACTION_ID_DUPLICATE');
  this.transactions.set(alias,id);this.transactionOwners.set(id,alias);return id;
 }
}
export function validIdentityAlias(value:string):boolean{return /^[A-Za-z0-9_.-]{1,64}$/.test(value);}
