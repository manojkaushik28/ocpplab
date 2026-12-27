import {authorizationInput,testAlias,type AuthorizationDefinition,type AuthorizationEntry} from '../../packages/contracts/authorization_catalog';
import {ControlError} from '../../packages/contracts/local';
// Per live run only. No shared identity/transaction/cache state between runs.
export class AuthorizationRuntime {
 readonly definition:AuthorizationDefinition;readonly alias:string;
 private entry:AuthorizationEntry;private ordinal=0;private resetRevision=0;
 private cached:{status:string;expiryDate?:string;observedAt:string;sourceAction:string}|null=null;
 private origin:number;private tickMs:number;private tag:string;
 constructor(definition:unknown,alias:string,clock:{origin:string;tickMs:number},seed:number,wireTag:string,readonly fingerprint:string){
  this.definition=authorizationInput(definition);this.alias=testAlias(alias);const entry=this.definition.entries.find(e=>e.alias===this.alias);
  if(!entry || !Number.isSafeInteger(seed) || seed<0 || seed>2147483647 || !Number.isSafeInteger(clock.tickMs) || clock.tickMs<0 || clock.tickMs>60000 || !Number.isFinite(Date.parse(clock.origin)) || !/^[\x20-\x7e]{1,20}$/.test(wireTag))throw new ControlError(403,'AUTHORIZATION_FIXTURE_INVALID','The admitted synthetic authorization fixture is unavailable.');
  this.entry=entry;this.origin=Date.parse(clock.origin)+seed;this.tickMs=clock.tickMs;this.tag=wireTag.toUpperCase();
 }
 advance():void{if(++this.ordinal>4096)throw new ControlError(409,'AUTHORIZATION_FIXTURE_LIMIT','The local synthetic logical event bound was exceeded.');}
 private time():string{return new Date(this.origin+this.ordinal*this.tickMs).toISOString();}
 info(action:'Authorize'|'StartTransaction'|'StopTransaction',wireTag:string,active=false):any{
  const known=wireTag.toUpperCase()===this.tag;
  const status=!known?'Invalid':this.entry.status==='Accepted' && this.entry.expiresAt && Date.parse(this.entry.expiresAt)<=Date.parse(this.time())?'Expired':this.entry.status==='Accepted' && action==='StartTransaction' && active?'ConcurrentTx':this.entry.status;
  return {status,...(known && this.entry.expiresAt?{expiryDate:this.entry.expiresAt}:{})};
 }
 observe(action:string,info:any,wireTag?:string):void{
  if(wireTag && wireTag.toUpperCase()!==this.tag)return;
  if(this.definition.cacheEnabled)this.cached={status:info.status,...(info.expiryDate?{expiryDate:info.expiryDate}:{}),sourceAction:action,observedAt:this.time()};
 }
 resetCache():any{
  if(!this.definition.cacheEnabled)throw new ControlError(409,'TEST_CACHE_UNAVAILABLE','The selected catalog does not enable the run-owned test cache.');
  const beforeCount=this.cached?1:0;this.advance();this.cached=null;this.resetRevision++;
  return {kind:'test-cache-reset',beforeCount,afterCount:0,revision:this.resetRevision,logicalAt:this.time(),sourceFingerprint:this.fingerprint};
 }
 summary():any{
  const expired=!!this.cached?.expiryDate && Date.parse(this.cached.expiryDate)<=Date.parse(this.time());
  return {revision:'local-authorization-runtime@1',source:'Simulated',alias:this.alias,sourceFingerprint:this.fingerprint,eventOrdinal:this.ordinal,logicalAt:this.time(),cacheEnabled:this.definition.cacheEnabled,resetRevision:this.resetRevision,
   cacheEntries:this.cached?[{alias:this.alias,status:expired?'Expired':this.cached.status,observedStatus:this.cached.status,expiryDate:this.cached.expiryDate || null,observedAt:this.cached.observedAt,sourceAction:this.cached.sourceAction,eligible:!expired && this.cached.status==='Accepted'}]:[],
   meaning:'Run-owned synthetic observation cache. Ordinary authorization sends the actual remote exchange; no offline/device authorization or physical ClearCache effect is claimed.'};
 }
}
