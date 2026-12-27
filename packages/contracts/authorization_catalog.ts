import {ControlError,requireObject} from './local';
export const AUTHORIZATION_CATALOG_REVISION='local-authorization-catalog@1';
export type AuthorizationEntry={alias:string;status:'Accepted'|'Blocked'|'Invalid';concurrency:'single-active';expiresAt?:string};
export type AuthorizationDefinition={revision:typeof AUTHORIZATION_CATALOG_REVISION;name:string;description:string;store:'StationTest';protocol:'OCPP 1.6J';cacheEnabled:boolean;entries:AuthorizationEntry[]};
export type AuthorizationSelection={catalogRevisionId:string;alias:string};
const fail=(field:string,message:string):never=>{throw new ControlError(400,'VALIDATION_FAILED',message,{[field]:message});};
export function testAlias(raw:unknown):string{
 if(typeof raw!=='string' || !/^LAB_[A-Z0-9_]{1,16}$/i.test(raw))fail('alias','Use a project test alias: LAB_ followed by 1–16 ASCII letters, digits or underscores. Never enter a real identifier.');return (raw as string).toUpperCase();
}
export function authorizationInput(raw:unknown):AuthorizationDefinition{
 const v=requireObject(raw);
 if(Object.keys(v).some(k=>!['revision','name','description','store','protocol','cacheEnabled','entries'].includes(k)) || v.revision!==AUTHORIZATION_CATALOG_REVISION)fail('revision','Use the declared original authorization catalog format.');
 if(typeof v.name!=='string' || !v.name.trim() || v.name.length>100 || /[\u0000-\u001f\u007f]/.test(v.name))fail('name','Use a title from 1 to 100 characters without control characters.');
 if(typeof v.description!=='string' || v.description.length>500 || /[\u0000-\u001f\u007f]/.test(v.description))fail('description','Use a description up to 500 characters without control characters.');
 if(v.store!=='StationTest' || v.protocol!=='OCPP 1.6J')fail('store','Only the approved internal OCPP 1.6J StationTest adapter is implemented. ProxyTest and RoamingTest are unavailable.');
 if(typeof v.cacheEnabled!=='boolean')fail('cacheEnabled','Explicitly select whether to record the run-owned synthetic cache.');
 if(!Array.isArray(v.entries) || v.entries.length<1 || v.entries.length>64)fail('entries','Use 1–64 project test aliases.');
 const entries:AuthorizationEntry[]=[],seen=new Set<string>();
 for(const rawEntry of v.entries as unknown[]){
  const entry=requireObject(rawEntry),alias=testAlias(entry.alias);
  if(Object.keys(entry).some(k=>!['alias','status','concurrency','expiresAt'].includes(k)) || typeof entry.status!=='string' || !['Accepted','Blocked','Invalid'].includes(entry.status) || entry.concurrency!=='single-active')fail('entries','Use declared statuses and the single-active internal transaction policy. Expired is derived from the logical clock; ConcurrentTx requires an actual active transaction.');
  if(seen.has(alias))fail('entries','Aliases must remain unique after case-insensitive normalization.');seen.add(alias);
  if(entry.expiresAt!==undefined && (entry.status!=='Accepted' || typeof entry.expiresAt!=='string' || !/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(entry.expiresAt) || !Number.isFinite(Date.parse(entry.expiresAt)) || new Date(entry.expiresAt).toISOString()!==entry.expiresAt))fail('expiresAt','Only Accepted entries may have a valid exact UTC expiry, including milliseconds.');
  entries.push({alias,status:entry.status as AuthorizationEntry['status'],concurrency:'single-active',...(entry.expiresAt===undefined?{}:{expiresAt:String(entry.expiresAt)})});
 }
 entries.sort((a,b)=>a.alias<b.alias?-1:a.alias>b.alias?1:0);
 return {revision:AUTHORIZATION_CATALOG_REVISION,name:(v.name as string).trim(),description:(v.description as string).trim(),store:'StationTest',protocol:'OCPP 1.6J',cacheEnabled:v.cacheEnabled as boolean,entries};
}
export function authorizationSelection(raw:unknown):AuthorizationSelection{
 const v=requireObject(raw);if(Object.keys(v).length!==2 || typeof v.catalogRevisionId!=='string' || !/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(v.catalogRevisionId))fail('authorizationSelection','Select an exact saved authorization revision and project alias.');
 return {catalogRevisionId:v.catalogRevisionId as string,alias:testAlias(v.alias)};
}
