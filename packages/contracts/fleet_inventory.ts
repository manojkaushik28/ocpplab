import {ControlError} from './local';
export const FLEET_REVISION='local-fleet-inventory@1';
export const FLEET_SOURCES=['Simulated','Physical','Proxy'] as const;
export const FLEET_CONNECTIONS=['NeverConnected','Connected','Connecting','BootPending','BootRejected','Ready','Disconnected','Unknown'];
export const FLEET_SORTS=['created-asc','created-desc','identity-asc','identity-desc'];
export const FLEET_FILTERS=['source','q','connection','modelRevisionId','targetRevisionId','siteId','tag','sort','limit','cursor'];
export type FleetQuery={source:string;q:string;connection:string;modelRevisionId:string;targetRevisionId:string;siteId:string;tag:string;sort:string;limit:number;cursor:string};
function fail(field:string,message:string):never{throw new ControlError(400,'VALIDATION_FAILED',message,{[field]:message});}
export function fleetQuery(params:URLSearchParams):FleetQuery{
 for(const key of params.keys()){if(!FLEET_FILTERS.includes(key))fail(key,'Unsupported inventory query field.');if(params.getAll(key).length!==1)fail(key,'Use each query field once.');}
 const text=(key:string,max:number,defaultValue='')=>{const value=params.get(key)??defaultValue;if(value.length>max || /[\u0000-\u001f\u007f]/.test(value))fail(key,'Use bounded text without control characters.');return value.trim();};
 const source=text('source',16,'Simulated'),connection=text('connection',24),sort=text('sort',20,'created-desc'),limitText=params.get('limit')??'25';
 if(![...FLEET_SOURCES,'All'].includes(source as any))fail('source','Choose Simulated, Physical, Proxy or All.');
 if(connection && !FLEET_CONNECTIONS.includes(connection))fail('connection','Choose a known observed connection state.');
 if(!FLEET_SORTS.includes(sort))fail('sort','Choose created or identity ordering and its direction.');
 if(!/^(?:[1-9]|[1-9][0-9]|1[0-9]{2}|200)$/.test(limitText))fail('limit','Page size must be between 1 and 200 without leading zeros.');
 return {source,q:text('q',64),connection,modelRevisionId:text('modelRevisionId',128),targetRevisionId:text('targetRevisionId',128),siteId:text('siteId',128),tag:text('tag',32),sort,limit:Number(limitText),cursor:text('cursor',64)};
}
export function fleetSources(source:string,matchedCount:number):any[]{
 return (source==='All'?[...FLEET_SOURCES]:[source]).map(name=>name==='Simulated'?{source:name,status:'Available',matchedCount,code:null,meaning:'Current scoped virtual-station records; connection and fault observations remain separate.'}:{source:name,status:'NotImplemented',matchedCount:null,code:name==='Physical'?'PHYSICAL_ADAPTER_UNAVAILABLE':'PROXY_ADAPTER_UNAVAILABLE',meaning:'This source is not enrolled or implemented. Its fleet size and observations are unknown.'});
}
