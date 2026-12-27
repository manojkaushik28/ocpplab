import type { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { ControlError, requireObject } from '../../packages/contracts/local';
import { administratorMfa } from './auth';
import { verifyScope, type Scope } from './store';
import { audit } from './run_store';
import { seedEnvironment } from './seed_environment';

function formName(value:unknown):string{
 if(typeof value!=='string' || value.trim().length<2 || value.trim().length>120)
  throw new ControlError(400,'VALIDATION_FAILED','Enter a name with 2–120 characters.',{name:'Use 2–120 characters.'});
 return value.trim();
}
export async function workspaceInventory(client:Client,scope:Scope):Promise<any>{
 const args=[scope.workspaceId];
 const projects=(await client.query('SELECT id,name,revision,archived_at AS "archivedAt",created_at AS "createdAt" FROM evlab.projects WHERE workspace_id=$1 ORDER BY created_at,id',args)).rows;
 const environments=(await client.query(`SELECT e.id,e.name,e.project_id AS "projectId",p.name AS "projectName",e.revision,e.archived_at AS "archivedAt",e.created_at AS "createdAt"
  FROM evlab.environments e JOIN evlab.projects p ON p.workspace_id=e.workspace_id AND p.id=e.project_id WHERE e.workspace_id=$1 ORDER BY (e.id='local') DESC,e.created_at,e.id`,args)).rows;
 return {workspaceId:scope.workspaceId,projects,environments,canManage:scope.role==='Administrator',recoveryEnvironmentId:'local'};
}
export async function projectDetail(client:Client,scope:Scope,id:string):Promise<any>{
 const project=(await client.query('SELECT id,name,revision,archived_at AS "archivedAt",created_at AS "createdAt" FROM evlab.projects WHERE workspace_id=$1 AND id=$2',[scope.workspaceId,id])).rows[0];
 if(!project)throw new ControlError(404,'NOT_FOUND','Project not found.');
 const environments=(await client.query('SELECT id,name,revision,archived_at AS "archivedAt",created_at AS "createdAt" FROM evlab.environments WHERE workspace_id=$1 AND project_id=$2 ORDER BY created_at,id',[scope.workspaceId,id])).rows;
 return {...project,environments};
}
export async function workspaceMutation(client:Client,scope:Scope,kind:'projects'|'environments',input:unknown,key:string,requestId:string,id?:string):Promise<any>{
 if(scope.authority?.startsWith('credential:'))throw new ControlError(403,'ACCESS_DENIED','Use a human workspace administrator.');
 if(scope.role!=='Administrator')throw new ControlError(403,'ACCESS_DENIED','Administrator access is required.');
 administratorMfa(scope.acr);
 const value=requireObject(input);
 const fields=id?['name','archived','revision']:kind==='projects'?['name']:['name','projectId'];
 if(Object.keys(value).some(k=>!fields.includes(k)))throw new ControlError(400,'VALIDATION_FAILED','Unknown workspace management field.');
 const name=value.name===undefined && id?undefined:formName(value.name);
 if(id && (!Number.isInteger(value.revision) || Number(value.revision)<1 || value.archived!==undefined && typeof value.archived!=='boolean' || name===undefined && value.archived===undefined))
  throw new ControlError(400,'VALIDATION_FAILED','Use the current revision and a name or archived state.');
 if(!id && kind==='environments' && (typeof value.projectId!=='string' || !/^[A-Za-z0-9-]{1,64}$/.test(value.projectId)))
  throw new ControlError(400,'VALIDATION_FAILED','Select an active project.',{projectId:'A project in this workspace is required.'});
 await client.query('BEGIN');
 try{
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR UPDATE',[scope.workspaceId]);
  const current=await verifyScope(client,scope.principal,scope.workspaceId,'local',scope.acr,scope.authority);
  if(current.role!=='Administrator')throw new ControlError(403,'ACCESS_DENIED','Administrator membership changed.');
  let result:any;
  if(id){
   // The table identifier is selected exclusively from the fixed kind union.
   const before=(await client.query(`SELECT * FROM evlab.${kind} WHERE workspace_id=$1 AND id=$2 FOR UPDATE`,[scope.workspaceId,id])).rows[0];
   if(!before)throw new ControlError(404,'NOT_FOUND','Resource not found.');
   if(before.revision!==value.revision)throw new ControlError(409,'STATE_CONFLICT','This resource changed. Refresh its revision.');
   const archived=value.archived===undefined?before.archived_at!==null:value.archived;
   if(kind==='environments' && archived){
    if(id==='local')throw new ControlError(409,'RECOVERY_ENVIRONMENT','Keep the seeded local recovery environment available.');
    const busy=(await client.query(`SELECT EXISTS(SELECT 1 FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND state IN ('Queued','Running'))
     OR EXISTS(SELECT 1 FROM evlab.assistant_jobs WHERE workspace_id=$1 AND environment_id=$2 AND state IN ('Queued','Running'))
     OR EXISTS(SELECT 1 FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND connection_state IN ('Connected','Unknown')) AS busy`,[scope.workspaceId,id])).rows[0].busy;
    if(busy)throw new ControlError(409,'ENVIRONMENT_BUSY','Finish or reconcile active work before archiving.');
   }
   if(kind==='projects' && archived && (await client.query('SELECT 1 FROM evlab.environments WHERE workspace_id=$1 AND project_id=$2 AND archived_at IS NULL LIMIT 1',[scope.workspaceId,id])).rows.length)
    throw new ControlError(409,'PROJECT_BUSY','Archive the project environments first.');
   if(kind==='environments' && !archived && !(await client.query('SELECT 1 FROM evlab.projects WHERE workspace_id=$1 AND id=$2 AND archived_at IS NULL',[scope.workspaceId,before.project_id])).rows.length)
    throw new ControlError(409,'PROJECT_ARCHIVED','Restore the parent project before this environment.');
   result=(await client.query(`UPDATE evlab.${kind} SET name=$3,archived_at=CASE WHEN $4::boolean THEN coalesce(archived_at,now()) ELSE NULL END,revision=revision+1
    WHERE workspace_id=$1 AND id=$2 RETURNING id,name,revision,archived_at AS "archivedAt",created_at AS "createdAt"${kind==='environments'?',project_id AS "projectId"':''}`,[scope.workspaceId,id,name || before.name,archived])).rows[0];
  }else{
   const canonical=JSON.stringify({name,...(kind==='environments'?{projectId:value.projectId}:{})});
   const operation=kind+'.create';
   const prior=(await client.query("SELECT body,result,created_at<now()-INTERVAL '24 hours' AS expired FROM evlab.workspace_requests WHERE workspace_id=$1 AND principal=$2 AND operation=$3 AND key=$4",[scope.workspaceId,scope.principal,operation,key])).rows[0];
   if(prior){
    if(prior.expired)throw new ControlError(409,'STATE_CONFLICT','Request key expired. Review the original resource before creating another.');
    if(prior.body!==canonical)throw new ControlError(409,'IDEMPOTENCY_CONFLICT','This key was used with different input.');
    await client.query('COMMIT');return prior.result;
   }
   if((await client.query(`SELECT count(*)::int AS n FROM evlab.${kind} WHERE workspace_id=$1`,[scope.workspaceId])).rows[0].n>=100)
    throw new ControlError(409,'LOCAL_SAFETY_LIMIT','The local workspace safety bound is 100 records of this kind.');
   const generated=randomUUID();
   if(kind==='environments'){
    if(!(await client.query('SELECT 1 FROM evlab.projects WHERE workspace_id=$1 AND id=$2 AND archived_at IS NULL',[scope.workspaceId,value.projectId])).rows.length)
     throw new ControlError(404,'NOT_FOUND','Active project not found in this workspace.');
    result=(await client.query('INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES($1,$2,$3,$4) RETURNING id,name,project_id AS "projectId",revision,archived_at AS "archivedAt",created_at AS "createdAt"',[scope.workspaceId,generated,value.projectId,name])).rows[0];
    await seedEnvironment(client,scope.workspaceId,generated,scope.principal);
   }else result=(await client.query('INSERT INTO evlab.projects(workspace_id,id,name) VALUES($1,$2,$3) RETURNING id,name,revision,archived_at AS "archivedAt",created_at AS "createdAt"',[scope.workspaceId,generated,name])).rows[0];
   await client.query('INSERT INTO evlab.workspace_requests(workspace_id,principal,operation,key,body,result) VALUES($1,$2,$3,$4,$5,$6::jsonb)',[scope.workspaceId,scope.principal,operation,key,canonical,JSON.stringify(result)]);
  }
  await audit(client,current,kind+(id?'.updated':'.created'),result.id,requestId);
  await client.query('COMMIT');return result;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
