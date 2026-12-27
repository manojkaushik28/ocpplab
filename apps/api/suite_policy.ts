import {assertionManifest} from '../../packages/contracts/assertions';
import {createHash} from 'node:crypto';
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {suiteInput,resolveSuite} from '../../packages/contracts/runs';
import {checkCaseSelection} from './case_policy';
export const SUITE_EXECUTION_REVISION='local-suite-execution@2';
const canonical=(value:any):string=>JSON.stringify(value && typeof value==='object'?(Array.isArray(value)?value.map(v=>JSON.parse(canonical(v))):Object.fromEntries(Object.keys(value).sort().map(k=>[k,JSON.parse(canonical(value[k]))]))):value);
const hash=(workspace:string,environment:string,suite:any,execution:any)=>createHash('sha256').update(canonical([execution.revision,workspace,environment,suite.revision_id,suite.definition,execution])).digest('hex');
export function suiteExecution(workspace:string,environment:string,suite:any,inputs?:unknown,caseId?:unknown,caseSelection?:unknown,catalogSelection?:any):any{
 const resolved=resolveSuite(suiteInput(suite.definition),inputs,caseId),payload={revision:catalogSelection?'local-suite-execution@3':SUITE_EXECUTION_REVISION,...resolved,assertionManifest:assertionManifest(resolved.definition,caseSelection!=='none'),...(catalogSelection?{catalogSelection}:{})};
 return {...payload,fingerprint:hash(workspace,environment,suite,payload)};
}
export async function checkRunSuite(client:Client,workspace:string,environment:string,id:string):Promise<void>{
 const row=(await client.query('SELECT snapshot FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',[workspace,environment,id])).rows[0];
 const snapshot=row?.snapshot,execution=snapshot?.suiteExecution;
 if(!execution || ![SUITE_EXECUTION_REVISION,'local-suite-execution@3'].includes(execution.revision))throw new ControlError(403,'SUITE_POLICY_MISSING','This queued run lacks the current typed-suite seal. Review and submit fresh work.');
 const original={revision_id:snapshot.suite.revision_id,definition:snapshot.suite.definition};
 try{
  const none=execution.assertionManifest?.selected===false,selected=checkCaseSelection(snapshot);
  if(execution.revision==='local-suite-execution@3' && !selected)throw new Error('Missing catalog execution binding.');
  const expected=suiteExecution(workspace,environment,original,none?undefined:execution.caseId===null?execution.inputs:undefined,none?undefined:execution.caseId===null?undefined:execution.caseId,none?'none':undefined,selected);
  if(canonical(expected)!==canonical(execution))throw new Error('Mismatched suite execution.');
 }catch{throw new ControlError(403,'SUITE_POLICY_MISMATCH','The admitted typed suite and selected inputs no longer match their sealed definition.');}
}
