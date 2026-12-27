import {createHash} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {suiteInput} from '../../packages/contracts/runs';
import {referenceInput} from '../../packages/contracts/reference';
import {CASE_CATALOG_REVISION,ORIGINAL_CASES,originalCase,type CatalogSelection} from '../../packages/contracts/case_catalog';
export const CASE_EVIDENCE_POLICY='local-catalog-evidence@1';
export const canonicalCase=(value:any):string=>JSON.stringify(value && typeof value==='object'?(Array.isArray(value)?value.map(v=>JSON.parse(canonicalCase(v))):Object.fromEntries(Object.keys(value).sort().map(k=>[k,JSON.parse(canonicalCase(value[k]))]))):value);
export function caseSelection(raw:CatalogSelection|undefined,suite:any):any{
 if(raw===undefined)return null;
 const item=originalCase(raw.caseId);if(raw.catalogRevision!==CASE_CATALOG_REVISION || !item)throw new ControlError(400,'CATALOG_CASE_UNAVAILABLE','Select an available original case at its exact catalog revision.');
 const normalized=suiteInput(item.definition),expected={...normalized,reference:referenceInput(normalized.reference)},actual=suiteInput(suite.definition);
 if(canonicalCase(expected)!==canonicalCase(actual))throw new ControlError(409,'CATALOG_DEFINITION_MISMATCH','The saved suite differs from this original catalog case. Save its unchanged original workflow, or run it as a custom suite.');
 return {policyRevision:CASE_EVIDENCE_POLICY,catalogRevision:CASE_CATALOG_REVISION,caseId:item.id,caseRevision:item.revision,moduleId:item.moduleId,title:item.title,protocol:item.protocol,role:item.role,kind:item.kind,required:item.required,source:item.source,definitionSha256:createHash('sha256').update(canonicalCase(expected)).digest('hex'),manualChecks:item.manualChecks};
}
export function checkCaseSelection(snapshot:any):any{
 const selected=snapshot?.suiteExecution?.catalogSelection;
 if(selected===undefined || selected===null){if(snapshot?.catalogSelection || snapshot?.suiteExecution?.revision==='local-suite-execution@3')throw new Error('Catalog selection is missing from the sealed execution.');return null;}
 const expected=caseSelection({catalogRevision:selected.catalogRevision,caseId:selected.caseId},snapshot.suite);
 if(canonicalCase(selected)!==canonicalCase(expected) || canonicalCase(snapshot.catalogSelection)!==canonicalCase(expected))throw new Error('Catalog provenance differs from its sealed original definition.');
 return expected;
}

// SQL summaries must verify the same complete original definition/provenance as
// detail reads. Every literal below comes only from the closed source catalog;
// no request or database value is interpolated as SQL text.
export function caseSnapshotGateSql():string{
 const literal=(value:any)=>"'"+canonicalCase(value).replace(/'/g,"''")+"'::jsonb";
 const choices=ORIGINAL_CASES.map(item=>{
  const normalized=suiteInput(item.definition),definition={...normalized,reference:referenceInput(normalized.reference)},selection=caseSelection({catalogRevision:CASE_CATALOG_REVISION,caseId:item.id},{definition});
  return `(snapshot#>'{suiteExecution,catalogSelection}'=${literal(selection)} AND snapshot#>'{suite,definition}'=${literal(definition)})`;
 });
 return `(CASE WHEN snapshot#>'{suiteExecution,catalogSelection}' IS NULL OR snapshot#>'{suiteExecution,catalogSelection}'='null'::jsonb THEN snapshot#>>'{suiteExecution,revision}' IS DISTINCT FROM 'local-suite-execution@3' ELSE (${choices.join(' OR ')}) END)`;
}
