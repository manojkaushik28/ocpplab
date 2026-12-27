import {createHash} from 'node:crypto';
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import {referenceInput} from '../../packages/contracts/reference';
import {suiteInput} from '../../packages/contracts/runs';
const canonical=(value:any):string=>JSON.stringify(value && typeof value==='object'?(Array.isArray(value)?value.map(v=>JSON.parse(canonical(v))):Object.fromEntries(Object.keys(value).sort().map(k=>[k,JSON.parse(canonical(value[k]))]))):value);
export function referenceSeal(w:string,e:string,suite:any):any{
 const definition=referenceInput(suiteInput(suite.definition).reference);
 return {suiteRevisionId:suite.revision_id,definition,normalization:suite.definition.reference?.revision?'Stored':'Legacy runtime projection; original saved definition preserved',
  fingerprint:createHash('sha256').update(canonical([w,e,suite.revision_id,suite.name,suite.definition,definition])).digest('hex')};
}
export async function checkRunReference(client:Client,w:string,e:string,id:string):Promise<void>{
 const row=(await client.query(`SELECT r.snapshot,s.revision_id,s.name,s.definition FROM evlab.runs r
  JOIN evlab.suites s ON (s.workspace_id,s.environment_id,s.revision_id)=(r.workspace_id,r.environment_id,r.suite_revision_id)
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3`,[w,e,id])).rows[0];
 const admitted=row?.snapshot?.referenceFixture;
 if(!admitted)throw new ControlError(403,'REFERENCE_SNAPSHOT_MISSING','This queued run has no sealed reference fixture. Review the suite and submit fresh work.');
 let matches=false;try{matches=canonical(admitted)===canonical(referenceSeal(w,e,row)) && canonical(row.snapshot.suite)===canonical({revision_id:row.revision_id,name:row.name,definition:row.definition});}catch(error){if(!(error instanceof ControlError))throw error;}
 if(!matches)throw new ControlError(403,'REFERENCE_CHANGED','The admitted suite/reference fixture changed. Review and submit fresh work.');
}
