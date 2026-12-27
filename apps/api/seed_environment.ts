import type { Client } from 'pg';

// Original seed, independent of another workspace's records. Caller owns the
// setup transaction; any failed seed rolls back the new environment together.
export async function seedEnvironment(client:Client,workspaceId:string,environmentId:string,principal:string):Promise<void>{
 await client.query(`INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind)
  VALUES($1,$2,'generic-ac@1','Generic AC','OCPP 1.6J',
  '{"connectorCount":1,"maxPowerKw":22,"connectorType":"Type2","protocolQualification":"Internal OCPP 1.6J subset"}','generic-ac','AC')`,[workspaceId,environmentId]);
 await client.query(`INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind)
  VALUES($1,$2,'internal-reference@1','Internal reference CSMS','internal')`,[workspaceId,environmentId]);
 // The old application can still seed against migration044. Once the selected
 // migration is installed, every new environment gets its independent target
 // in this same setup transaction; conflicting definitions abort setup.
 if((await client.query("SELECT to_regprocedure('evlab.ensure_internal_201_target(text,text)') IS NOT NULL AS available")).rows[0]?.available===true)
  await client.query('SELECT evlab.ensure_internal_201_target($1,$2)',[workspaceId,environmentId]);
 const definition={name:'Internal charging lifecycle',steps:[{kind:'connect'},{kind:'heartbeat'},{kind:'authorize'},{kind:'local-start'},
  {kind:'meter',value:123},{kind:'assert-energy',value:123},{kind:'local-stop'}]};
 await client.query(`INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id)
  VALUES($1,$2,'local-charge@1',$3,$4::jsonb,$5,'local-charge')`,[workspaceId,environmentId,definition.name,JSON.stringify(definition),principal]);
 await client.query('INSERT INTO evlab.export_grants(workspace_id,environment_id,identity,active) VALUES($1,$2,$3,true)',[workspaceId,environmentId,principal]);
}
