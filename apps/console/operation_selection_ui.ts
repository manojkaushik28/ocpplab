/** Original pure UI policy. Server catalog/eligibility remain observations. */
export type UiOperation={id:string;title:string;capability:'read'|'write'|'export'};
export const SELECTION_REVISION='local-developer-operation-selection@1';
export function selectionCatalog(raw:unknown):UiOperation[]{
 if(!Array.isArray(raw)||!raw.length||raw.length>256)throw new Error('The current operation catalog is unavailable.');const seen=new Set<string>();
 return raw.map(row=>{if(!row||typeof row!=='object'||typeof row.id!=='string'||!/^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+$/.test(row.id)||row.id.length>128||seen.has(row.id)||!['read','write','export'].includes(row.capability)||typeof row.title!=='string'||row.title.length>300)throw new Error('The current operation catalog is unavailable.');seen.add(row.id);return {id:row.id,title:row.title,capability:row.capability};});
}
export function exactSelection(ids:unknown,scopes:readonly string[],eligible:readonly string[],catalog:readonly UiOperation[]):string[]{
 if(!Array.isArray(ids)||!ids.length||ids.length>catalog.length||ids.length>256||new Set(ids).size!==ids.length)throw new Error('Choose at least one unique operation.');
 const wanted=new Set<string>();for(const id of ids){const op=catalog.find(value=>value.id===id);if(!op||!scopes.includes(op.capability)||!eligible.includes(op.capability))throw new Error('Review operations outside the currently selected capabilities.');wanted.add(op.id);}
 const value=catalog.filter(op=>wanted.has(op.id)).map(op=>op.id); // Validated IDs are ASCII, so JSON length equals UTF8 bytes.
 if(JSON.stringify(value).length>8192)throw new Error('The operation selection exceeds the supported bound.');return value;
}
export function sameSelection(expected:readonly string[],actual:unknown):boolean{return Array.isArray(actual)&&actual.every(value=>typeof value==='string')&&actual.length===expected.length&&new Set(actual).size===actual.length&&expected.every(id=>actual.includes(id));}
export function selectionSupported(value:any,catalogRevision?:string):boolean{return value?.revision===SELECTION_REVISION&&value.exactOperations===true&&typeof value.catalogRevision==='string'&&/^local-v[0-9]+\.[0-9]+$/.test(value.catalogRevision)&&(catalogRevision===undefined||value.catalogRevision===catalogRevision)&&Number.isInteger(value.maximumOperations)&&value.maximumOperations>=1&&value.maximumOperations<=256&&value.maximumSelectionBytes===8192;}
export function selectionEligibility(value:any,catalogRevision:string,catalogSize:number):string[]{
 if(!selectionSupported(value,catalogRevision)||value.maximumOperations!==catalogSize||value.requiresHumanMfa!==true||!Array.isArray(value.eligibleScopes)||!value.eligibleScopes.length||value.eligibleScopes.length>3||new Set(value.eligibleScopes).size!==value.eligibleScopes.length||value.eligibleScopes.some((scope:unknown)=>typeof scope!=='string'||!['read','write','export'].includes(scope)))throw new Error('Current exact-operation selection is unavailable. No credential request was sent. Refresh Developer access before creating a credential.');
 return value.eligibleScopes.slice();
}

/** Only safe credential metadata is retained for explicit outcome review. */
export function credentialReviewItems(value:any):{id:string;name:string;tokenHint:string;scopes:string[];allowedOperations:string[];createdAt:string;expiresAt:string;revokedAt:string|null}[]{
 const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v)),seen=new Set<string>();
 if(!Array.isArray(value?.items)||value.items.length>100)throw new Error('Current credential metadata is unavailable. Keep this request locked and retry metadata review.');
 return value.items.map((row:any)=>{if(!row||typeof row.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(row.id)||seen.has(row.id)||typeof row.name!=='string'||!row.name.trim()||row.name.length>80||typeof row.tokenHint!=='string'||!/^[a-f0-9]{6}$/.test(row.tokenHint)||!date(row.createdAt)||!date(row.expiresAt)||!(row.revokedAt===null||date(row.revokedAt))||!Array.isArray(row.scopes)||!row.scopes.length||row.scopes.length>3||new Set(row.scopes).size!==row.scopes.length||row.scopes.some((scope:unknown)=>typeof scope!=='string'||!['read','write','export'].includes(scope))||!Array.isArray(row.allowedOperations)||!row.allowedOperations.length||row.allowedOperations.length>256||new Set(row.allowedOperations).size!==row.allowedOperations.length||row.allowedOperations.some((id:unknown)=>typeof id!=='string'||id.length>128||!/^[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+$/.test(id)))throw new Error('Current credential metadata is unrecognized. Keep this request locked and retry metadata review.');seen.add(row.id);return {id:row.id,name:row.name,tokenHint:row.tokenHint,scopes:row.scopes.slice(),allowedOperations:row.allowedOperations.slice(),createdAt:row.createdAt,expiresAt:row.expiresAt,revokedAt:row.revokedAt};});
}
