import{OPERATIONS,CATALOG_REVISION as revision}from'../../../packages/contracts/catalog';
export{OPERATIONS};export type{Operation}from'../../../packages/contracts/catalog';
export let CATALOG_REVISION=revision;
export function changeRevision(value=revision){CATALOG_REVISION=value;}
