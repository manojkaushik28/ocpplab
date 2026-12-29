import {createHash} from 'node:crypto';
import {buildTracePayloadProjection,canonicalTracePayloadProjection} from '../../../packages/contracts/trace_payload_projection';
import {canonicalTraceEnvelopes} from '../../../packages/contracts/imported_trace';
import {decodeTracePayloadDetail,TRACE_PAYLOAD_CONSENT,TRACE_PAYLOAD_ACKNOWLEDGEMENT} from '../../../packages/contracts/trace_payload_records';

export const marker='ZOOM_SYNTHETIC_PRIVATE_088';
export const baseline='ocpp201-ed4-errata-2026-11-app15';
export const consent=TRACE_PAYLOAD_CONSENT;
export const acknowledge=TRACE_PAYLOAD_ACKNOWLEDGEMENT;
export const id='11111111-1111-4111-8111-111111111111';
const time=new Date().toISOString();
export const raw=[
 {format:'evlab-ocpp-trace@1',protocol:'OCPP2.0.1',clock:'DeclaredUnverifiedUTC'},
 {connection:marker,direction:'StationToCSMS',observedAt:null,frame:[2,marker,'Heartbeat',{}]},
 {connection:marker,direction:'CSMSToStation',observedAt:null,frame:[3,marker,{currentTime:time}]}
].map(v=>JSON.stringify(v)).join('\n')+'\n';
const product=buildTracePayloadProjection(raw),envelope=product.envelope;
export const bundle=canonicalTraceEnvelopes(envelope);
const record={
 format:'local-offline-trace-record@1',id,workspaceId:'pilot',environmentId:'local',revision:1,state:'Quarantined',
 evidenceState:'Available',protocol:'OCPP2.0.1',createdBy:'fixture',createdAt:time,
 expiresAt:new Date(Date.now()+7*86400000).toISOString(),reviewedBy:null,reviewedAt:null,deletedAt:null,expiredAt:null,
 digest:createHash('sha256').update(bundle).digest('hex'),byteLength:new TextEncoder().encode(bundle).length,
 eventCount:2,connections:1,rpcAliases:1,timestampRegressions:0,coverage:'EnvelopeAndCorrelationOnly',
 payloadPolicy:'AllBodiesOmitted',validation:'WireSchemaNotValidated',clock:'DeclaredUnverifiedUTC',
 deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated'
};
const report=JSON.stringify({
 format:'local-offline-trace-payload-checks@1',coverage:'LocalSelectedPayloadSchemaOnly',
 sourceAuthenticity:'NotProven',deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated',
 provenance:{protocol:'OCPP2.0.1',baselineId:baseline,engine:'Device201Validation',manifestSha256:'a'.repeat(64),
 bundleSha256:null,buildId:'c'.repeat(64),profile:'local-ocpp201-device-controls@1',sourceVerified:true,validation:'LocalSelectedPayloadSchemaOnly'},
 events:envelope.events.map(v=>({ordinal:v.ordinal,action:v.action,kind:v.kind,status:'Valid',issues:[],
  schemaId:'urn:OCPP:Cp:2:2020:3:Heartbeat'+(v.kind==='Call'?'Request':'Response'),schemaSha256:'d'.repeat(64)}))
});
export const created={record,projectionReview:{state:'Quarantined',reviewedBy:null,reviewedAt:null},projection:canonicalTracePayloadProjection(product.projection),report};
export const reviewed={...created,record:{...record,state:'Reviewed',revision:2,reviewedBy:'fixture',reviewedAt:time},
 projectionReview:{state:'Reviewed',reviewedBy:'fixture',reviewedAt:time}};
for(const response of [created,reviewed]){
 decodeTracePayloadDetail(response,envelope);
 if(JSON.stringify(response).includes(marker)||bundle.includes(marker))throw Error('UNSAFE_FIXTURE');
}
