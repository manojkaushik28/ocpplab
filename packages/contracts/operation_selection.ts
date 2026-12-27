/** Original operation-selection policy. Caller uses a compiled trusted catalog. */
import {ControlError} from './local';
import {OPERATIONS,CATALOG_REVISION,type Capability} from './catalog';
export const OPERATION_SELECTION_REVISION='local-developer-operation-selection@1';
export const OPERATION_SELECTION_BYTES=8192;
export const OPERATION_SELECTION_COUNT=256;
export type SelectionOperation={id:string;capability:Capability};
export function selectionBytes(value:string):number{
 let bytes=0;for(let i=0;i<value.length;i++){const code=value.charCodeAt(i);if(code<128)bytes++;else if(code<2048)bytes+=2;else if(code>=55296&&code<=56319&&i+1<value.length&&value.charCodeAt(i+1)>=56320&&value.charCodeAt(i+1)<=57343){bytes+=4;i++;}else bytes+=3;}return bytes;
}
function bad(stored=false):never{throw new ControlError(stored?409:400,stored?'CONSENT_CHANGED':'VALIDATION_FAILED',stored?'Requested operations changed. Start a new authorization.':'Choose unique released operation IDs within the selected capability scopes.');}
function checked(raw:unknown,scopes:readonly Capability[],catalog:readonly SelectionOperation[],stored:boolean):string[]{
 if(!Array.isArray(raw)||raw.length<1||raw.length>Math.min(OPERATION_SELECTION_COUNT,catalog.length))bad(stored);
 const seen=new Set<string>();
 for(const id of raw){
  if(typeof id!=='string'||id.length<1||id.length>128||seen.has(id))bad(stored);
  const op=catalog.find(value=>value.id===id);if(!op||!scopes.includes(op.capability))bad(stored);seen.add(id);
 }
 if(selectionBytes(JSON.stringify(raw))>OPERATION_SELECTION_BYTES)bad(stored);
 return raw.slice();
}
/** Omission retains historical compiled-catalog order. Explicit input is closed
 * and canonicalized only at initial admission, never on later consent replay. */
export function selectOperations(raw:unknown,scopes:readonly Capability[],catalog:readonly SelectionOperation[]=OPERATIONS):string[]{
 if(raw===undefined){
  const defaults=catalog.filter(op=>scopes.includes(op.capability)).map(op=>op.id);
  if(!defaults.length||defaults.length>OPERATION_SELECTION_COUNT||selectionBytes(JSON.stringify(defaults))>OPERATION_SELECTION_BYTES)throw new ControlError(503,'OPERATION_CATALOG_LIMIT','The released operation catalog exceeds the bounded credential contract.');
  return defaults;
 }
 const selected=new Set(checked(raw,scopes,catalog,false));return catalog.filter(op=>selected.has(op.id)).map(op=>op.id);
}
/** Stored pending ceiling must stay byte/order-identical through approval and
 * exchange. Validate, do not derive another vector from today's defaults. */
export function storedOperations(raw:unknown,scopes:readonly Capability[],catalog:readonly SelectionOperation[]=OPERATIONS):string[]{return checked(raw,scopes,catalog,true);}
export function operationSelectionFeature(){return {revision:OPERATION_SELECTION_REVISION,exactOperations:true,catalogRevision:CATALOG_REVISION,maximumOperations:Math.min(OPERATION_SELECTION_COUNT,OPERATIONS.length),maximumSelectionBytes:OPERATION_SELECTION_BYTES};}
export function issuableScopes(role:string,canExport:boolean):Capability[]{return ['read',...(role==='Viewer'?[]:['write']),...(canExport?['export']:[])] as Capability[];}
/** CLI IDs are nonsecret. Fixed failures never echo an unknown pasted value. */
export function operationCsv(value:string,scopes:readonly Capability[],catalog:readonly SelectionOperation[]=OPERATIONS):string[]{
 if(typeof value!=='string'||selectionBytes(value)>OPERATION_SELECTION_BYTES)bad();
 return selectOperations(value.split(',').map(part=>part.trim()),scopes,catalog);
}
