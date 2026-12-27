// Project-authored local regressions; no third-party case or normative text.
import {workflowTemplate} from './workflow';
export const CASE_CATALOG_REVISION='evlab-original-regressions@1';
export const CASE_SOURCE={kind:'project-original',revision:'original-local-cases@1',qualification:'Product regression; not normative conformance or certification',publication:'Project originals only; official standards and external catalogs excluded'};
export type CatalogSelection={catalogRevision:typeof CASE_CATALOG_REVISION;caseId:string};
export const ORIGINAL_CASES=[
 {id:'registration-heartbeat',moduleId:'station-registration',title:'Registration and heartbeat',description:'Observe accepted internal registration and a schema-valid heartbeat response.',templateId:'registration@1',manualChecks:[]},
 {id:'internal-charge',moduleId:'charging-session',title:'Internal charging lifecycle',description:'Observe internal authorization, transaction start, monotonic energy register and transaction stop.',templateId:'charging@1',manualChecks:[{id:'capture-continuity',title:'Review original charging capture continuity',description:'Independently inspect retained start, meter and stop request/reply chronology for this exact run. This is an original product review, not physical-device certification.',required:true,independent:true}]},
 {id:'authorization-rejection',moduleId:'negative-authorization',title:'Authorization rejection',description:'Observe an explicit Invalid authorization response and its matching original captured payload.',templateId:'authorization-rejection@1',manualChecks:[]}
].map(value=>({...value,revision:1,protocol:'ocpp1.6',role:'station-against-internal-reference',kind:'automated',required:true,source:CASE_SOURCE,definition:workflowTemplate(value.templateId)}));
export function originalCase(id:string):typeof ORIGINAL_CASES[number]|undefined{return ORIGINAL_CASES.find(value=>value.id===id);}
