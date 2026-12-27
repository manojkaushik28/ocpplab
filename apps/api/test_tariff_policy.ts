import type {Client} from 'pg';
import {createHash} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {testTariffInput,testAssociationInput} from '../../packages/contracts/test_tariffs';
import type {Scope} from './store';
import {savedModel} from './model_policy';
import {savedTarget} from './targets';
export type TestPriceKind='Tariff'|'Association';
export const priceTables=(kind:TestPriceKind)=>kind==='Tariff'?{rows:'test_tariffs',retirements:'test_tariff_retirements'}:{rows:'test_tariff_associations',retirements:'test_tariff_association_retirements'};
export function priceCanonical(value:any,depth=0,budget={nodes:0}):string{
 if(depth>32 || ++budget.nodes>32768)throw new ControlError(403,'TARIFF_SOURCE_INVALID','The saved test-price source exceeds its reviewed structural bound.');
 return value===null || typeof value!=='object'?JSON.stringify(value):Array.isArray(value)?'['+value.map(v=>priceCanonical(v,depth+1,budget)).join(',')+']':'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+priceCanonical(value[k],depth+1,budget)).join(',')+'}';
}
export const priceFingerprint=(value:any):string=>createHash('sha256').update(priceCanonical(value)).digest('hex');
export const priceParty=(scope:Pick<Scope,'workspaceId'|'environmentId'>)=>({kind:'WorkspaceTest',workspaceId:scope.workspaceId,environmentId:scope.environmentId});
export function priceResource(row:any,kind:TestPriceKind):any{
 const definition=kind==='Tariff'?testTariffInput(row.definition):testAssociationInput(row.definition);
 if(priceCanonical(definition)!==priceCanonical(row.definition))throw new ControlError(403,'TARIFF_SOURCE_INVALID','The saved test-price definition is not canonical.');
 const partyContext=priceParty({workspaceId:row.workspace_id,environmentId:row.environment_id});
 const immutable:any={revisionId:row.revision_id,familyId:row.family_id,revision:row.revision,parentRevisionId:row.parent_revision_id || null,definition,partyContext,createdBy:row.created_by,createdAt:new Date(row.created_at).toISOString()};
 if(kind==='Association'){
  const b=row.binding,keys=['stationId','stationRevisionAtAssociation','modelRevisionId','targetRevisionId','modelFingerprint','targetFingerprint','tariffFingerprint','evseId','connectorId'];
  if(!b || Array.isArray(b) || Object.keys(b).length!==keys.length || Object.keys(b).some(k=>!keys.includes(k)) || b.stationId!==row.station_id || b.stationRevisionAtAssociation!==row.station_revision || b.stationRevisionAtAssociation!==row.definition.expectedStationRevision || b.stationId!==row.definition.stationId || row.tariff_revision_id!==row.definition.tariffRevisionId || b.evseId!==1 || b.connectorId!==1 || row.evse_id!==1 || row.connector_id!==1 || new Date(row.valid_from).toISOString()!==row.definition.validFrom || (row.valid_until?new Date(row.valid_until).toISOString():null)!==row.definition.validUntil || !['modelRevisionId','targetRevisionId'].every(k=>typeof b[k]==='string' && /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(b[k])) || !['modelFingerprint','targetFingerprint','tariffFingerprint'].every(k=>typeof b[k]==='string' && /^[a-f0-9]{64}$/.test(b[k])))throw new ControlError(403,'TARIFF_SOURCE_INVALID','The saved association source binding is invalid.');
  immutable.binding=b;
 }
 const availability=row.retired_at?{revision:1,state:'Retired',retiredAt:new Date(row.retired_at).toISOString()}:{revision:0,state:'Active',retiredAt:null};
 return {...immutable,fingerprint:priceFingerprint([row.workspace_id,row.environment_id,immutable]),availability,currentHead:row.current_head!==false};
}
export function priceProjection(kind:TestPriceKind):string{
 const table=priceTables(kind);return `SELECT r.*,v.created_at AS retired_at,NOT EXISTS(SELECT 1 FROM evlab.${table.rows} n WHERE(n.workspace_id,n.environment_id,n.family_id)=(r.workspace_id,r.environment_id,r.family_id) AND n.revision>r.revision) AS current_head FROM evlab.${table.rows} r LEFT JOIN evlab.${table.retirements} v ON(v.workspace_id,v.environment_id,v.revision_id)=(r.workspace_id,r.environment_id,r.revision_id)`;
}
export async function savedPrice(client:Client,scope:Pick<Scope,'workspaceId'|'environmentId'>,id:string,kind:TestPriceKind):Promise<any>{
 const row=(await client.query(priceProjection(kind)+' WHERE r.workspace_id=$1 AND r.environment_id=$2 AND r.revision_id=$3',[scope.workspaceId,scope.environmentId,id])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','Test-price revision not found.');return priceResource(row,kind);
}
export async function stationPriceBinding(client:Client,scope:Scope,stationId:string,expectedRevision:number,tariffFingerprint:string):Promise<any>{
 const s=(await client.query('SELECT id,revision,model_revision_id,target_revision_id,archived_at FROM evlab.stations WHERE workspace_id=$1 AND environment_id=$2 AND id=$3',[scope.workspaceId,scope.environmentId,stationId])).rows[0];
 if(!s)throw new ControlError(404,'NOT_FOUND','Virtual station not found.');
 if(s.archived_at || s.revision!==expectedRevision)throw new ControlError(409,'STATION_REVISION_CONFLICT','Review the current active station binding before associating or estimating it.');
 const model=await savedModel(client,scope,s.model_revision_id),target=await savedTarget(client,scope,s.target_revision_id);
 const evses=model.runtimeConfiguration?.evses;
 if(model.protocol!=='OCPP 1.6J' || !Array.isArray(evses) || evses.length!==1 || evses[0].evseId!==1 || !Array.isArray(evses[0].connectors) || evses[0].connectors.length!==1 || evses[0].connectors[0].connectorId!==1 || evses[0].connectors[0].ocpp16ConnectorId!==1)throw new ControlError(409,'TARIFF_TOPOLOGY_UNAVAILABLE','The saved model does not supply the approved single virtual billable connector.');
 return {stationId:s.id,stationRevisionAtAssociation:s.revision,modelRevisionId:s.model_revision_id,targetRevisionId:s.target_revision_id,modelFingerprint:model.fingerprint,targetFingerprint:target.fingerprint,tariffFingerprint,evseId:1,connectorId:1};
}
export function intervalContains(outer:{validFrom:string;validUntil:string|null},inner:{validFrom:string;validUntil:string|null}):boolean{return Date.parse(inner.validFrom)>=Date.parse(outer.validFrom) && (outer.validUntil===null || inner.validUntil!==null && Date.parse(inner.validUntil)<=Date.parse(outer.validUntil));}
export async function associationEligibility(client:Client,scope:Scope,association:any,basis:any):Promise<{eligible:boolean;reasonCodes:string[];tariff:any}>{
 const tariff=await savedPrice(client,scope,association.definition.tariffRevisionId,'Tariff'),reasons:string[]=[];
 if(!association.currentHead || association.availability.state!=='Active' || tariff.availability.state!=='Active')reasons.push('ASSOCIATION_INELIGIBLE');
 if(tariff.fingerprint!==association.binding.tariffFingerprint || !intervalContains(tariff.definition,association.definition))reasons.push('ASSOCIATION_INELIGIBLE');
 try{const current=await stationPriceBinding(client,scope,association.definition.stationId,association.binding.stationRevisionAtAssociation,tariff.fingerprint);if(priceCanonical(current)!==priceCanonical(association.binding))reasons.push('ASSOCIATION_INELIGIBLE');}catch(error){if(!(error instanceof ControlError))throw error;reasons.push('ASSOCIATION_INELIGIBLE');}
 if(basis.stationId!==association.binding.stationId)reasons.push('ASSOCIATION_INELIGIBLE');
 const original=basis.originalBinding;
 if(!original || original.state!=='Known')reasons.push('LEGACY_PROVENANCE');
 else if(original.modelRevisionId!==association.binding.modelRevisionId || original.targetRevisionId!==association.binding.targetRevisionId || original.modelFingerprint!==association.binding.modelFingerprint || original.targetFingerprint!==association.binding.targetFingerprint || original.topology?.evseId!==1 || original.topology?.connectorId!==1)reasons.push('ASSOCIATION_INELIGIBLE');
 if(!basis.startedAt || !basis.stoppedAt)reasons.push('TIME_UNAVAILABLE');
 else{
  const start=Date.parse(basis.startedAt),stop=Date.parse(basis.stoppedAt),from=Date.parse(association.definition.validFrom),until=association.definition.validUntil===null?null:Date.parse(association.definition.validUntil);
  if(!Number.isFinite(start) || !Number.isFinite(stop) || start<from || stop<start || until!==null && (start>=until || stop>until))reasons.push('VALIDITY_BOUNDARY');
 }
 return {eligible:reasons.length===0,reasonCodes:[...new Set(reasons)],tariff};
}
