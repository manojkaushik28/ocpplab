import {legacyRunSql} from './protocol_scope';
import type {Client} from 'pg';
import {randomUUID} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {estimateSelection,testSessionIdentity,testTariffInput} from '../../packages/contracts/test_tariffs';
import {calculateTestCost,TEST_COST_REVISION,TariffMathError} from '../../packages/contracts/test_tariff_math';
import type {Scope} from './store';
import type {Schemas} from './ocpp16';
import {retainedCostBasis} from './test_cost_basis';
import {priceRead} from './test_tariffs';
import {savedPrice,associationEligibility,priceFingerprint,priceCanonical,priceParty} from './test_tariff_policy';
import {assertCurrentOperation} from './operation_authority';
import {write,idempotent,audit} from './run_store';
import {mayExport} from './reports';
const kinds=['Energy','ElapsedTime','Flat'];
const quantity=(basis:any,kind:string)=>kind==='Energy'?basis.quantities.energy:kind==='ElapsedTime'?basis.quantities.elapsed:basis.quantities.session;
const mathInput=(tariff:any,basis:any,components=tariff.definition.components)=>({currency:tariff.definition.currency,components,basisPoints:tariff.definition.tax.basisPoints,...(basis.energyWh===null?{}:{energyWh:basis.energyWh}),...(basis.elapsedMs===null?{}:{elapsedMs:basis.elapsedMs})});
function previewFingerprint(scope:Scope,sessionId:string,basis:any,association:any,tariff:any,eligibility:any,components:any[]):string{
 return priceFingerprint({revision:'local-session-cost-preview@1',scope:priceParty(scope),sessionId,inventoryFingerprint:basis.inventoryFingerprint,quantities:basis.quantities,
  association:association?{fingerprint:association.fingerprint,availability:association.availability,currentHead:association.currentHead}:null,
  tariff:tariff?{fingerprint:tariff.fingerprint,availability:tariff.availability}:null,eligibility,components,calculationRevision:TEST_COST_REVISION});
}
export async function deriveCostPreview(client:Client,scope:Scope,sessionId:string,associationRevisionId:string|null,schemas:Schemas):Promise<any>{
 const basis=await retainedCostBasis(client,scope,sessionId,schemas),association=associationRevisionId?await savedPrice(client,scope,associationRevisionId,'Association'):null;
 const eligibility=association?await associationEligibility(client,scope,association,basis):{eligible:false,reasonCodes:['NO_ASSOCIATION'],tariff:null},tariff=eligibility.tariff;
 const global=[...eligibility.reasonCodes];
 if(basis.originalBinding.state!=='Known')global.push('LEGACY_PROVENANCE');
 if(basis.wireIntegrity!=='Complete' || !basis.inventoryFingerprint)global.push('SOURCE_INCOMPLETE');
 if(basis.quantities.session.state!=='Known')global.push(...basis.quantities.session.reasonCodes);
 const reasons:string[]=[...new Set(global)],components:any[]=[];
 for(const kind of kinds){
  const component=tariff?.definition.components.find((c:any)=>c.kind===kind);
  if(!component){components.push({kind,state:'NotConfigured',rate:null,amount:null,amountMinor:null,reasonCodes:[],line:null});continue;}
  const q=quantity(basis,kind),codes=[...new Set([...global,...(q.state==='Known'?[]:q.reasonCodes)])];let line:any=null;
  if(!codes.length)try{line=calculateTestCost({...mathInput(tariff,basis,[component]),basisPoints:0}).components[0];}catch(error){if(!(error instanceof TariffMathError))throw error;codes.push(error.code);}
  if(!line && !codes.length)codes.push('SOURCE_INCOMPLETE');
  reasons.push(...codes);components.push({kind,state:line?'Known':'Unknown',rate:component.rate,amount:line?.amount ?? null,amountMinor:line?.amountMinor ?? null,reasonCodes:codes,line});
 }
 let breakdown:any=null;
 if(tariff && !reasons.length)try{breakdown=calculateTestCost(mathInput(tariff,basis));}catch(error){if(!(error instanceof TariffMathError))throw error;reasons.push(error.code);}
 const reasonCodes=[...new Set(reasons)],state=breakdown?'Known':'Unknown';
 return {revision:'local-session-cost-preview@1',source:'Simulated',calculationKind:'RetrospectiveTest',sessionId,state,reasonCodes,association,tariff,basis,components,breakdown,
  evidenceFingerprint:previewFingerprint(scope,sessionId,basis,association,tariff,{eligible:eligibility.eligible,reasonCodes:eligibility.reasonCodes},components),
  meaning:'Retrospective original test calculation using retained acknowledged whole-register endpoints and ElapsedCaptureTime. Unknown components keep the definitive subtotal, tax and total unavailable. This is not a bill, agreed-at-start price, tax advice, live OCPI tariff or a promotion of the original run gate.'};
}
async function liveRun(client:Client,scope:Scope,sessionId:string,requireStart=false):Promise<{runId:string;sequence:string}>{
 const selected=testSessionIdentity(sessionId),row=(await client.query(`SELECT(evidence_expired_at IS NOT NULL OR finished_at<=clock_timestamp()-INTERVAL '7 days') AS expired,
  EXISTS(SELECT 1 FROM evlab.frames f WHERE(f.workspace_id,f.environment_id,f.run_id)=(r.workspace_id,r.environment_id,r.id) AND f.sequence=$4::bigint AND f.direction='out' AND f.action='StartTransaction' AND f.wire->>0='2') AS attempt
  FROM evlab.runs r WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND ${legacyRunSql('r')} FOR SHARE OF r`,[scope.workspaceId,scope.environmentId,selected.runId,selected.sequence])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','Session attempt unavailable.');
 if(row.expired)throw new ControlError(410,'EVIDENCE_EXPIRED','Session cost evidence expired under the seven-day policy.');
 if(requireStart && !row.attempt)throw new ControlError(404,'NOT_FOUND','Original session attempt unavailable.');return selected;
}
function estimateMetadata(row:any):any{return {revision:'local-session-cost-estimate@1',id:row.id,sessionId:row.run_id+'.'+row.start_sequence,associationRevisionId:row.association_revision_id,evidenceFingerprint:row.evidence_fingerprint,createdBy:row.created_by,createdAt:new Date(row.created_at).toISOString()};}
function verifySealedEstimate(scope:Scope,metadata:any,observation:any):void{
 try{
  if(!observation || observation.revision!=='local-session-cost-preview@1' || observation.state!=='Known' || observation.sessionId!==metadata.sessionId || observation.evidenceFingerprint!==metadata.evidenceFingerprint || observation.association?.revisionId!==metadata.associationRevisionId || observation.basis?.scope?.workspaceId!==scope.workspaceId || observation.basis?.scope?.environmentId!==scope.environmentId || priceCanonical(observation.tariff?.partyContext)!==priceCanonical(priceParty(scope)) || priceCanonical(observation.association?.partyContext)!==priceCanonical(priceParty(scope)))throw new Error();
  const definition=testTariffInput(observation.tariff.definition);if(priceCanonical(definition)!==priceCanonical(observation.tariff.definition) || priceCanonical(calculateTestCost(mathInput(observation.tariff,observation.basis)))!==priceCanonical(observation.breakdown))throw new Error();
 }catch{throw new ControlError(503,'COST_EVIDENCE_UNAVAILABLE','The sealed test-cost observation is incomplete or inconsistent. No definitive cost is returned.');}
}
async function savedEstimate(client:Client,scope:Scope,id:string):Promise<any>{
 const row=(await client.query(`SELECT e.*,p.observation FROM evlab.test_session_cost_estimates e JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(e.workspace_id,e.environment_id,e.run_id) LEFT JOIN evlab.test_session_cost_payloads p ON(p.workspace_id,p.environment_id,p.id)=(e.workspace_id,e.environment_id,e.id) WHERE e.workspace_id=$1 AND e.environment_id=$2 AND e.id=$3 AND ${legacyRunSql('r')} FOR SHARE OF r`,[scope.workspaceId,scope.environmentId,id])).rows[0];
 if(!row)throw new ControlError(404,'NOT_FOUND','Session cost estimate not found.');
 const metadata=estimateMetadata(row);await liveRun(client,scope,metadata.sessionId);
 if(!row.observation)throw new ControlError(503,'COST_EVIDENCE_UNAVAILABLE','No retained sealed cost payload is available. Missing price is not zero.');verifySealedEstimate(scope,metadata,row.observation);return {...metadata,observation:row.observation};
}
export async function sessionCostPreview(client:Client,scope:Scope,sessionId:string,raw:unknown,schemas:Schemas):Promise<any>{
 const input=estimateSelection(raw);return priceRead(client,scope,'sessioncost.preview',async current=>{const preview=await deriveCostPreview(client,current,sessionId,input.associationRevisionId,schemas);await liveRun(client,current,sessionId);return preview;});
}
export async function saveSessionCost(client:Client,scope:Scope,sessionId:string,raw:unknown,key:string,requestId:string,schemas:Schemas):Promise<any>{
 const input=estimateSelection(raw,true),selected=testSessionIdentity(sessionId);
 return write(client,scope,async current=>{
  await assertCurrentOperation(client,current,'sessioncost.create');
  // Resolve only the original run namespace/retention before receipt replay;
  // an existing legacy receipt does not requalify today's tariff association.
  await liveRun(client,current,sessionId);
  const receipt=await idempotent(client,current,'sessioncost.create',key,JSON.stringify({sessionId,...input}),async()=>{
   const observation=await deriveCostPreview(client,current,sessionId,input.associationRevisionId,schemas);
   if(observation.evidenceFingerprint!==input.expectedEvidenceFingerprint)throw new ControlError(409,'EVIDENCE_CHANGED','Evidence, source eligibility or pricing changed. Explicitly review a fresh preview before saving.');
   if(observation.state!=='Known')throw new ControlError(409,'COST_BASIS_UNKNOWN','This observation has no definitive test cost. Review its Unknown prerequisites; nothing was saved.');
   await liveRun(client,current,sessionId);
   const id=randomUUID();await client.query('INSERT INTO evlab.test_session_cost_estimates(workspace_id,environment_id,id,run_id,start_sequence,association_revision_id,evidence_fingerprint,created_by) VALUES($1,$2,$3,$4,$5::bigint,$6,$7,$8)',[current.workspaceId,current.environmentId,id,selected.runId,selected.sequence,input.associationRevisionId,observation.evidenceFingerprint,current.principal]);
   await client.query('INSERT INTO evlab.test_session_cost_payloads(workspace_id,environment_id,id,observation) VALUES($1,$2,$3,$4::jsonb)',[current.workspaceId,current.environmentId,id,JSON.stringify(observation)]);await audit(client,current,'session.testcost.created',id,requestId);
   // Store only the immutable metadata pointer in the durable replay receipt.
   return {id};
  });
  const resource=await savedEstimate(client,current,receipt.id);await assertCurrentOperation(client,current,'sessioncost.create');return resource;
 });
}
export async function sessionCostList(client:Client,scope:Scope,sessionId:string):Promise<any>{
 return priceRead(client,scope,'sessioncost.list',async current=>{
  const selected=await liveRun(client,current,sessionId,true),row=(await client.query(`WITH matches AS MATERIALIZED(SELECT e.*,p.id IS NOT NULL AS available FROM evlab.test_session_cost_estimates e LEFT JOIN evlab.test_session_cost_payloads p USING(workspace_id,environment_id,id) WHERE e.workspace_id=$1 AND e.environment_id=$2 AND e.run_id=$3 AND e.start_sequence=$4::bigint) SELECT(SELECT count(*)::int FROM matches) AS total,(SELECT coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) FROM(SELECT * FROM matches ORDER BY created_at DESC,id DESC LIMIT 200)p) AS items`,[current.workspaceId,current.environmentId,selected.runId,selected.sequence])).rows[0];
  await liveRun(client,current,sessionId);const items=row.items.map((r:any)=>({...estimateMetadata(r),payloadState:r.available?'Available':'Unavailable'}));return {revision:'local-session-cost-list@1',source:'Simulated',sessionId,items,matchedCount:row.total,returnedCount:items.length,limit:200,truncated:row.total>items.length};
 });
}
export async function sessionCostDetail(client:Client,scope:Scope,id:string,exporting=false,requestId=''):Promise<any>{
 return priceRead(client,scope,exporting?'sessioncost.export':'sessioncost.get',async current=>{
  const resource=await savedEstimate(client,current,id);
  if(exporting){if(!await mayExport(client,current))throw new ControlError(403,'ACCESS_DENIED','Explicit retained-evidence export entitlement is required.');await audit(client,current,'session.testcost.exported',id,requestId);}
  await liveRun(client,current,resource.sessionId);return resource;
 });
}
