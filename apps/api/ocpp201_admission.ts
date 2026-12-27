/** Separate local201 admission. Inactive until catalog/worker qualification. */
import type {Client} from 'pg';
import {randomUUID,randomBytes} from 'node:crypto';
import {ControlError,mayWrite,type Identity} from '../../packages/contracts/local';
import {run201Input} from '../../packages/contracts/ocpp201_resources';
import {OCPP201_INTERNAL_ACTIONS,OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROFILE,OCPP201_INTERNAL_PROTOCOL} from '../../packages/contracts/ocpp201_runtime';
import {verifyScope,type Scope} from './store';
import {write,idempotent,audit} from './run_store';
import {loadModel201,loadSuite201,loadTarget201,canonical201,type Resource201Gate} from './ocpp201_resources';
import {Ocpp201Validation} from './ocpp201_validation';
import {TERMINATION_POLICY} from './run_termination';

export const ENGINE201_REVISION='local-native-runner201@1';
export const ASSERTION201_POLICY='local-ocpp201-assertions@1';
export type Validator201Seal={buildId:string;manifestSha256:string;schemas:Record<string,{schemaId:string;schemaPath:string;schemaSha256:string}>};
function fail(code:string,status=403):never{throw new ControlError(status,code,'The separate local OCPP 2.0.1 admission or dispatch context is unavailable.');}
export function validator201Seal(validation:Ocpp201Validation):Validator201Seal{
 if(!(validation instanceof Ocpp201Validation))fail('OCPP201_VALIDATOR_REQUIRED');validation.recheck();
 const provenance=validation.provenance;if(!provenance.sourceVerified || provenance.protocol!==OCPP201_INTERNAL_PROTOCOL || provenance.baselineId!==OCPP201_INTERNAL_BASELINE)fail('OCPP201_VALIDATOR_CONTEXT');
 const schemas:Validator201Seal['schemas']={};
 for(const action of OCPP201_INTERNAL_ACTIONS)for(const direction of ['Request','Response'] as const){
  const verdict=validation.validateApprovedAction({protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,action,direction},{});
  if(verdict.buildId!==provenance.buildId || verdict.baselineId!==OCPP201_INTERNAL_BASELINE)fail('OCPP201_VALIDATOR_CONTEXT');
  const name=action+direction+'.json';schemas[name]={schemaId:verdict.schemaId,schemaPath:'schemas/'+name,schemaSha256:verdict.schemaSha256};
 }
 return {buildId:provenance.buildId,manifestSha256:provenance.manifestSha256,schemas};
}
export async function createRun201(client:Client,scope:Scope,input:unknown,key:string,requestId:string,validation:Ocpp201Validation,gate:Resource201Gate):Promise<any>{
 const definition=run201Input(input);
 return write(client,scope,async current=>{
  await gate(client,current,'runs201.create');
  const admission=await idempotent(client,current,'runs201.create',key,canonical201(definition),async()=>{
   const args=[current.workspaceId,current.environmentId];
   const station=(await client.query(`SELECT s.id,s.identity,s.model_revision_id,s.target_revision_id FROM evlab.stations s JOIN evlab.models m
    ON (m.workspace_id,m.environment_id,m.revision_id)=(s.workspace_id,s.environment_id,s.model_revision_id)
    WHERE s.workspace_id=$1 AND s.environment_id=$2 AND s.id=$3 AND s.archived_at IS NULL AND m.protocol=$4 FOR SHARE OF s`,[...args,definition.stationId,OCPP201_INTERNAL_PROTOCOL])).rows[0];
   if(!station)fail('NOT_FOUND',404);
   const model=await loadModel201(client,current,station.model_revision_id),target=await loadTarget201(client,current,station.target_revision_id),suite=await loadSuite201(client,current,definition.suiteRevisionId);
   const validator=validator201Seal(validation);
   const snapshot={version:1,protocol:OCPP201_INTERNAL_PROTOCOL,baseline:OCPP201_INTERNAL_BASELINE,profile:OCPP201_INTERNAL_PROFILE,
    terminationPolicy:TERMINATION_POLICY,assertionPolicy:ASSERTION201_POLICY,engineRevision:ENGINE201_REVISION,transportRevision:'local-ocpp201-transport@1',persistenceRevision:'local-pg-ocpp201@1',
    model,target,suite,fixture:suite.definition.fixture,validator,seed:definition.seed,
    station:{id:station.id,identity:station.identity,modelRevisionId:station.model_revision_id,targetRevisionId:station.target_revision_id},
    authority:current.authority??'',admittedAcr:current.acr??null,membershipRevision:current.membershipRevision,
    assertionManifest:{format:'local-ocpp201-assertion-manifest@1',policy:ASSERTION201_POLICY,checks:suite.definition.assertions},
    limits:{runMs:300000,stepMs:30000,queueMs:120000,cleanupMs:30000,expandedTextBytes:65536,outstandingRequests:8}};
   await gate(client,current,'runs201.create');
   const row=(await client.query(`INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot,state,cleanup,gate)
    VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,'Queued','Pending','Pending')
    RETURNING id,station_id AS "stationId",suite_revision_id AS "suiteRevisionId",state,cleanup,gate,created_at AS "createdAt"`,
    [...args,randomUUID(),station.id,definition.suiteRevisionId,current.principal,JSON.stringify(snapshot)])).rows[0];
   // Run and private material commit atomically. The seed never enters an
   // idempotency result, run snapshot, log, SDK output or public resource.
   await client.query('INSERT INTO evlab.ocpp201_run_secrets(workspace_id,environment_id,run_id,identity_seed) VALUES($1,$2,$3,$4)',[...args,row.id,randomBytes(32).toString('hex')]);
   await gate(client,current,'runs201.create');
   if(canonical201(validator201Seal(validation))!==canonical201(validator))fail('OCPP201_VALIDATOR_CHANGED');
   await audit(client,current,'run201.created',row.id,requestId);
   return {format:'local-ocpp201-run-admission@1',protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,profile:OCPP201_INTERNAL_PROFILE,...row,createdAt:new Date(row.createdAt).toISOString()};
  });
  await gate(client,current,'runs201.create');return admission;
 });
}

/** Call inside the run's active fenced transaction. No legacy policy fallback. */
export async function ensureDispatch201(client:Client,args:readonly [string,string,string,string],principal:Identity,gate:Resource201Gate):Promise<void>{
 const row=(await client.query(`SELECT r.snapshot,r.cancel_requested,r.execution_phase,r.termination_state,r.created_by,
  m.active,m.role,m.revision,r.started_at IS NOT NULL AND r.started_at+INTERVAL '5 minutes'>clock_timestamp() AS current
  FROM evlab.runs r JOIN evlab.members m ON m.workspace_id=r.workspace_id AND m.identity=r.created_by
  JOIN evlab.run_reservations q ON (q.workspace_id,q.environment_id,q.run_id,q.fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND r.fence=$4 AND r.state='Running'
   AND r.lease_until>clock_timestamp() AND q.state='Executing' AND(q.online_reserved_at IS NULL OR q.online_released_at IS NULL) FOR SHARE OF m`,args.slice())).rows[0];
 if(row?.cancel_requested)fail('RUN_CANCELLED',409);
 if(!row || row.created_by!==principal || !row.active || !mayWrite(row.role) || row.snapshot?.membershipRevision!==row.revision)fail('DISPATCH_REVOKED');
 if(row.execution_phase!=='Executing'||row.termination_state)fail('EXECUTION_FINISHED',409);if(row.current!==true)fail('RUN_TIMEOUT',409);
 const snapshot=row.snapshot;
 if(snapshot.protocol!==OCPP201_INTERNAL_PROTOCOL||snapshot.baseline!==OCPP201_INTERNAL_BASELINE||snapshot.profile!==OCPP201_INTERNAL_PROFILE||snapshot.terminationPolicy!==TERMINATION_POLICY||snapshot.assertionPolicy!==ASSERTION201_POLICY||snapshot.engineRevision!==ENGINE201_REVISION||snapshot.transportRevision!=='local-ocpp201-transport@1'||snapshot.assertionManifest?.format!=='local-ocpp201-assertion-manifest@1'||snapshot.assertionManifest?.policy!==ASSERTION201_POLICY||canonical201(snapshot.assertionManifest.checks)!==canonical201(snapshot.suite?.definition?.assertions))fail('OCPP201_DISPATCH_POLICY_MISSING');
 const current=await verifyScope(client,principal,args[0],args[1],typeof snapshot.admittedAcr==='string'?snapshot.admittedAcr:undefined,snapshot.authority);
 await gate(client,current,'runs201.create');
 const station=(await client.query('SELECT id,identity,model_revision_id,target_revision_id FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND archived_at IS NULL',[args[0],args[1],snapshot.station?.id])).rows[0];
 if(!station||snapshot.station?.identity!==station.identity||snapshot.model?.revisionId!==station.model_revision_id||snapshot.target?.revisionId!==station.target_revision_id)fail('OCPP201_STATION_BINDING_CHANGED');
 const model=await loadModel201(client,current,station.model_revision_id),target=await loadTarget201(client,current,station.target_revision_id),suite=await loadSuite201(client,current,snapshot.suite?.revisionId);
 if(canonical201(model)!==canonical201(snapshot.model)||canonical201(target)!==canonical201(snapshot.target)||canonical201(suite)!==canonical201(snapshot.suite)||canonical201(snapshot.fixture)!==canonical201(suite.definition.fixture))fail('OCPP201_DISPATCH_SOURCE_CHANGED');
 await gate(client,current,'runs201.create');
}

/** Current ownership/grant for terminal recording after owned socket cleanup.
 * Historical source verification belongs to the independent terminal loader. */
export async function ensureFinalization201(client:Client,args:readonly [string,string,string,string],principal:Identity,gate:Resource201Gate):Promise<void>{
 const row=(await client.query(`SELECT r.snapshot,r.created_by,m.active,m.role,m.revision FROM evlab.runs r
  JOIN evlab.members m ON m.workspace_id=r.workspace_id AND m.identity=r.created_by
  JOIN evlab.run_reservations q ON(q.workspace_id,q.environment_id,q.run_id,q.fence)=(r.workspace_id,r.environment_id,r.id,r.fence)
  WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.id=$3 AND r.fence=$4 AND r.state='Running'
   AND r.execution_phase='Cleanup' AND r.lease_until>clock_timestamp() AND q.state='Executing' FOR SHARE OF m`,args.slice())).rows[0];
 if(!row||row.created_by!==principal||!row.active||!mayWrite(row.role)||row.snapshot?.membershipRevision!==row.revision)fail('DISPATCH_REVOKED');
 const snapshot=row.snapshot;
 if(snapshot.protocol!==OCPP201_INTERNAL_PROTOCOL||snapshot.baseline!==OCPP201_INTERNAL_BASELINE||snapshot.profile!==OCPP201_INTERNAL_PROFILE||snapshot.engineRevision!==ENGINE201_REVISION||snapshot.terminationPolicy!==TERMINATION_POLICY||snapshot.assertionPolicy!==ASSERTION201_POLICY)fail('OCPP201_DISPATCH_POLICY_MISSING');
 const current=await verifyScope(client,principal,args[0],args[1],typeof snapshot.admittedAcr==='string'?snapshot.admittedAcr:undefined,snapshot.authority);
 await gate(client,current,'runs201.create');
}
