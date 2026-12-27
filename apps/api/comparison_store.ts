import type {Client} from 'pg';
import type {PlannedCheck} from '../../packages/contracts/assertions';
import {ControlError} from '../../packages/contracts/local';
import {EvidenceRedactor} from './evidence';
import {fencedTransaction} from './run_fence';
export async function persistComparison(client:Client,args:string[],ordinal:number,plan:PlannedCheck,expected:unknown,actual:unknown,evidence:string|null,available:boolean,verdict:boolean|undefined,redactor:EvidenceRedactor):Promise<{passed:boolean;resultStatus:string;resultReason:string|null}>{
 return fencedTransaction(client,args,async()=>{
  const proof=evidence?(await client.query(`SELECT 1 FROM evlab.frames WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 AND sequence=$4::bigint AND authored_step=$5::integer AND schema_valid`,[...args.slice(0,3),evidence,plan.evidenceStep])).rows.length>0:false;
  const usable=available && proof,passed=usable && (verdict ?? JSON.stringify(expected)===JSON.stringify(actual));
  const resultStatus=!usable?'Inconclusive':passed?'Passed':'Failed',resultReason=passed?null:!usable?'ASSERTION_EVIDENCE_UNAVAILABLE':'ASSERTION_MISMATCH';
  const result=await client.query(`INSERT INTO evlab.run_checks
   (workspace_id,environment_id,run_id,ordinal,title,passed,expected,actual,frame_sequence,check_id,step_index,required,result_status,result_reason)
   SELECT $1,$2,$3,$5,$6,$7,$8::jsonb,$9::jsonb,$10::bigint,$11,$12::integer,true,$13,$14 WHERE evlab.active_run_fence($1,$2,$3,$4)`,
   [...args,ordinal,plan.title,passed,JSON.stringify(redactor.clean(expected)),JSON.stringify(redactor.clean(actual)),proof?evidence:null,plan.id,plan.stepIndex,resultStatus,resultReason]);
  if(!result.rowCount)throw new ControlError(403,'LEASE_LOST','Assertion ownership or lease is unavailable.');
  return {passed,resultStatus,resultReason};
 });
}
