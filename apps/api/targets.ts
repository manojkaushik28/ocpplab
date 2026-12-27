import {createHash} from 'node:crypto';
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import type {Scope} from './store';
import {legacyTargetSql} from './protocol_scope';

export const INTERNAL_TARGET={runtime:'owned-loopback',protocol:'ocpp1.6',implementation:'local-reference@1',policy:'internal-r0@1'};
export function targetRevision(row:any):any{
 const d=row?.definition;
 if(!row || row.kind!=='internal' || typeof row.revision_id!=='string' || !/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(row.revision_id) ||
    typeof row.name!=='string' || !row.name || row.name.length>254 || !d || typeof d!=='object' || Array.isArray(d) ||
    Object.keys(d).length!==4 || Object.keys(INTERNAL_TARGET).some(key=>d[key]!==INTERNAL_TARGET[key as keyof typeof INTERNAL_TARGET]))
  throw new ControlError(403,'TARGET_NOT_APPROVED','The saved target revision is outside the internal R0 policy.');
 const fingerprint=createHash('sha256').update(JSON.stringify([row.workspace_id,row.environment_id,row.revision_id,row.name,row.kind,
   d.runtime,d.protocol,d.implementation,d.policy])).digest('hex');
 return {revisionId:row.revision_id,name:row.name,kind:'internal',definition:{...INTERNAL_TARGET},fingerprint};
}
export async function savedTarget(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>,id:string):Promise<any>{
 const row=(await client.query(`SELECT * FROM evlab.targets WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3 AND ${legacyTargetSql('targets')}`,[scope.workspaceId,scope.environmentId,id])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','Target revision not found.');
 return targetRevision(row);
}
export async function targets(client:Client,scope:Scope):Promise<unknown>{
 const rows=(await client.query(`SELECT * FROM evlab.targets WHERE workspace_id=$1 AND environment_id=$2 AND ${legacyTargetSql('targets')} ORDER BY revision_id`,[scope.workspaceId,scope.environmentId])).rows;
 const items=[];
 for(const row of rows){try{items.push(targetRevision(row));}catch(error){if(!(error instanceof ControlError))throw error;}}
 return {items,nextCursor:null};
}
export async function checkRunTarget(client:Client,workspaceId:string,environmentId:string,runId:string):Promise<void>{
 const row=(await client.query(`SELECT r.snapshot,s.target_revision_id,t.* FROM evlab.runs r
  JOIN evlab.stations s ON (s.workspace_id,s.environment_id,s.id)=(r.workspace_id,r.environment_id,r.station_id)
  JOIN evlab.targets t ON (t.workspace_id,t.environment_id,t.revision_id)=(s.workspace_id,s.environment_id,s.target_revision_id)
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3`,[workspaceId,environmentId,runId])).rows[0];
 const admitted=row?.snapshot?.target;
 if(!admitted || admitted.revisionId!==row.target_revision_id || admitted.fingerprint!==targetRevision(row).fingerprint)
  throw new ControlError(403,'TARGET_CHANGED','The admitted target revision is missing or changed. Submit fresh work after review.');
}
