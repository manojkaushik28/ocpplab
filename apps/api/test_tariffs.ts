import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {testTariffInput,testAssociationInput,tariffRetirement,authoredCostPreview,tariffIdentity} from '../../packages/contracts/test_tariffs';
import {verifyScope,type Scope} from './store';
import {assertCurrentOperation,type Operation} from './operation_authority';
import {write,idempotent,audit} from './run_store';
import {priceTables,priceProjection,priceResource,savedPrice,stationPriceBinding,intervalContains,type TestPriceKind} from './test_tariff_policy';
export async function priceRead<T>(client:Client,scope:Scope,operation:Operation,read:(current:Scope)=>Promise<T>):Promise<T>{
 await client.query('BEGIN');try{
  // Read current association/head eligibility atomically against workspace writers.
  await client.query('SELECT id FROM evlab.workspaces WHERE id=$1 FOR SHARE',[scope.workspaceId]);
  const current=await verifyScope(client,scope.principal,scope.workspaceId,scope.environmentId,scope.acr,scope.authority);
  const result=await read(current);await assertCurrentOperation(client,current,operation);await client.query('COMMIT');return result;
 }catch(error){await client.query('ROLLBACK');throw error;}
}
const operationFor=(kind:TestPriceKind,verb:string):Operation=>((kind==='Tariff'?'testtariffs.':'testtariffassociations.')+verb) as Operation;
export async function testPrices(client:Client,scope:Scope,url:URL,kind:TestPriceKind,id?:string):Promise<any>{
 const allowed=kind==='Tariff'?['store','q']:['store','q','stationId'];for(const key of url.searchParams.keys())if(id || !allowed.includes(key) || url.searchParams.getAll(key).length!==1)throw new ControlError(400,'VALIDATION_FAILED','Use each documented test-price query field once; detail has no query.');
 const store=url.searchParams.get('store') || 'StationTest',q=(url.searchParams.get('q') || '').trim(),stationId=url.searchParams.get('stationId') || '';
 if(!['StationTest','ProxyTest','RoamingTest'].includes(store) || q.length>100 || /[\u0000-\u001f\u007f]/.test(q) || stationId && !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(stationId))throw new ControlError(400,'VALIDATION_FAILED','Use the selected test store, bounded title query and exact station identity.');
 return priceRead(client,scope,operationFor(kind,id?'get':'list'),async current=>{
  if(id)return savedPrice(client,current,tariffIdentity(id),kind);
  const row=(await client.query(`WITH matches AS MATERIALIZED(${priceProjection(kind)} WHERE r.workspace_id=$1 AND r.environment_id=$2 AND $3='StationTest' AND($4='' OR strpos(lower(r.definition->>'name'),lower($4))>0) ${kind==='Association'?'AND($5=\'\' OR r.station_id=$5)':''}) SELECT(SELECT count(*)::int FROM matches) AS total,(SELECT coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) FROM(SELECT * FROM matches ORDER BY created_at DESC,revision_id DESC LIMIT 200)p) AS items`,[current.workspaceId,current.environmentId,store,q,...(kind==='Association'?[stationId]:[])])).rows[0];
  const items=row.items.map((v:any)=>priceResource(v,kind)),available=store==='StationTest';return {revision:'local-test-price-catalog@1',query:{store,q,...(kind==='Association'?{stationId}:{})},source:{store,status:available?'Available':'NotImplemented',meaning:available?'Original local test prices and WorkspaceTest ownership only; not billing or an OCPI tariff exchange.':'This test-price store adapter is unavailable. Unknown count does not mean an empty store.'},items,matchedCount:available?row.total:null,returnedCount:items.length,limit:200,truncated:row.total>items.length};
 });
}
export async function validateTestPrice(client:Client,scope:Scope,raw:unknown,preview=false):Promise<any>{
 const value=preview?authoredCostPreview(raw):{valid:true,definition:testTariffInput(raw),persisted:false,dispatched:false};return priceRead(client,scope,preview?'testtariffs.preview':'testtariffs.validate',async()=>value);
}
export async function saveTestPrice(client:Client,scope:Scope,raw:unknown,key:string,requestId:string,kind:TestPriceKind,parent?:string):Promise<any>{
 const definition=kind==='Tariff'?testTariffInput(raw):testAssociationInput(raw),operation=operationFor(kind,parent?'revise':'create'),table=priceTables(kind);
 return write(client,scope,async current=>{
  await assertCurrentOperation(client,current,operation);
  const result=await idempotent(client,current,operation,key,JSON.stringify({parent:parent || null,definition}),async()=>{
   let familyId=randomUUID(),revision=1;
   if(parent){const previous=await savedPrice(client,current,tariffIdentity(parent),kind);familyId=previous.familyId;if(!previous.currentHead)throw new ControlError(409,'REVISION_CONFLICT','A newer test-price revision exists. Keep the draft and explicitly review the current head.');revision=previous.revision+1;if(revision>10000)throw new ControlError(409,'REVISION_LIMIT','This test-price family reached its reviewed revision bound.');}
   const revisionId=familyId+'@'+revision;
   if(kind==='Tariff')await client.query('INSERT INTO evlab.test_tariffs(workspace_id,environment_id,revision_id,family_id,revision,parent_revision_id,definition,created_by) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8)',[current.workspaceId,current.environmentId,revisionId,familyId,revision,parent || null,JSON.stringify(definition),current.principal]);
   else{
    const input=definition as ReturnType<typeof testAssociationInput>,tariff=await savedPrice(client,current,input.tariffRevisionId,'Tariff');
    if(tariff.availability.state!=='Active')throw new ControlError(409,'TARIFF_RETIRED','Select a reviewed active test-tariff revision.');
    if(!intervalContains(tariff.definition,input))throw new ControlError(400,'VALIDATION_FAILED','Association validity must be contained by the exact selected tariff interval.');
    const binding=await stationPriceBinding(client,current,input.stationId,input.expectedStationRevision,tariff.fingerprint);
    const overlap=(await client.query(`SELECT 1 FROM evlab.test_tariff_associations a WHERE a.workspace_id=$1 AND a.environment_id=$2 AND a.station_id=$3 AND a.evse_id=1 AND a.connector_id=1 AND a.family_id<>$4 AND NOT EXISTS(SELECT 1 FROM evlab.test_tariff_associations n WHERE(n.workspace_id,n.environment_id,n.family_id)=(a.workspace_id,a.environment_id,a.family_id) AND n.revision>a.revision) AND NOT EXISTS(SELECT 1 FROM evlab.test_tariff_association_retirements r WHERE(r.workspace_id,r.environment_id,r.revision_id)=(a.workspace_id,a.environment_id,a.revision_id)) AND tstzrange(a.valid_from,a.valid_until,'[)') && tstzrange($5::timestamptz,$6::timestamptz,'[)') LIMIT 1`,[current.workspaceId,current.environmentId,input.stationId,familyId,input.validFrom,input.validUntil])).rows.length;
    if(overlap)throw new ControlError(409,'ASSOCIATION_OVERLAP','An active current association already covers part of this connector interval. Review or retire it explicitly.');
    await client.query(`INSERT INTO evlab.test_tariff_associations(workspace_id,environment_id,revision_id,family_id,revision,parent_revision_id,station_id,station_revision,tariff_revision_id,evse_id,connector_id,valid_from,valid_until,definition,binding,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,1,1,$10,$11,$12::jsonb,$13::jsonb,$14)`,[current.workspaceId,current.environmentId,revisionId,familyId,revision,parent || null,input.stationId,input.expectedStationRevision,input.tariffRevisionId,input.validFrom,input.validUntil,JSON.stringify(input),JSON.stringify(binding),current.principal]);
   }
   await audit(client,current,kind==='Tariff'?'testtariff.revision.created':'testtariff.association.created',revisionId,requestId);return savedPrice(client,current,revisionId,kind);
  });
  // A replay returns its original immutable resource/availability observation.
  await assertCurrentOperation(client,current,operation);return result;
 });
}
export async function retireTestPrice(client:Client,scope:Scope,id:string,raw:unknown,key:string,requestId:string,kind:TestPriceKind):Promise<any>{
 const input=tariffRetirement(raw),operation=operationFor(kind,'retire'),table=priceTables(kind);tariffIdentity(id);
 return write(client,scope,async current=>{
  await assertCurrentOperation(client,current,operation);
  const result=await idempotent(client,current,operation,key,JSON.stringify({id,...input}),async()=>{
   const previous=await savedPrice(client,current,id,kind);if(previous.availability.revision!==input.expectedAvailabilityRevision)throw new ControlError(409,'AVAILABILITY_CONFLICT','Availability changed. Review the current retirement state before another action.');
   await client.query(`INSERT INTO evlab.${table.retirements}(workspace_id,environment_id,revision_id,created_by) VALUES($1,$2,$3,$4)`,[current.workspaceId,current.environmentId,id,current.principal]);await audit(client,current,kind==='Tariff'?'testtariff.retired':'testtariff.association.retired',id,requestId);return savedPrice(client,current,id,kind);
  });await assertCurrentOperation(client,current,operation);return result;
 });
}
