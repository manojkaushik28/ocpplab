// Original product test-price DTOs; no protocol-standard schema bodies.
type Schema=Record<string,any>;
const o=(properties:Record<string,any>,required=Object.keys(properties)):Schema=>({type:'object',properties,required,additionalProperties:false});
const a=(items:Schema,maxItems=200):Schema=>({type:'array',items,maxItems});
const n=(schema:Schema):Schema=>({anyOf:[schema,{type:'null'}]});
const s:Schema={type:'string'},b:Schema={type:'boolean'},i:Schema={type:'integer',minimum:0},date:Schema={type:'string',format:'date-time'},id:Schema={type:'string',minLength:1,maxLength:128},sha:Schema={type:'string',pattern:'^[a-f0-9]{64}$'};
const digits:Schema={type:'string',pattern:'^(0|[1-9][0-9]{0,63})$'},decimal:Schema={type:'string',maxLength:128,pattern:'^(0|[1-9][0-9]*)(\\.[0-9]+)?$'},amount:Schema={type:'string',maxLength:66,pattern:'^(0|[1-9][0-9]*)\\.[0-9]{2}$'};
const rate:Schema={type:'string',pattern:'^(0|[1-9][0-9]{0,5})(\\.[0-9]{1,6})?$'},kind:Schema={enum:['Energy','ElapsedTime','Flat']},currency:Schema={enum:['INR','USD','EUR']};
const shared={name:{type:'string',minLength:1,maxLength:100},description:{type:'string',maxLength:500},store:{const:'StationTest'},protocol:{const:'OCPP 1.6J'},validFrom:date,validUntil:n(date)};
export const testTariffBody=o({format:{const:'local-test-tariff@1'},...shared,currency,components:{type:'array',minItems:1,maxItems:3,items:o({kind,rate})},tax:o({mode:{const:'Exclusive'},basisPoints:{type:'integer',minimum:0,maximum:10000}}),calculationRevision:{const:'local-test-cost@1'}});
export const testAssociationBody=o({format:{const:'local-test-tariff-association@1'},...shared,stationId:{type:'string',pattern:'^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$'},expectedStationRevision:{type:'integer',minimum:1,maximum:2147483647},evseId:{const:1},connectorId:{const:1},tariffRevisionId:id});
export const priceRetirementBody=o({expectedAvailabilityRevision:{const:0}});
export const authoredPricePreviewBody=o({definition:testTariffBody,quantities:o({energyWh:decimal,elapsedMs:digits},[])});
export const costPreviewBody=o({associationRevisionId:n(id)});
export const costCreateBody=o({associationRevisionId:id,expectedEvidenceFingerprint:sha});
const scope=o({workspaceId:id,environmentId:id}),party=o({kind:{const:'WorkspaceTest'},workspaceId:id,environmentId:id});
const availability={oneOf:[o({revision:{const:0},state:{const:'Active'},retiredAt:{type:'null'}}),o({revision:{const:1},state:{const:'Retired'},retiredAt:date})]};
const resource={revisionId:id,familyId:id,revision:{type:'integer',minimum:1,maximum:10000},parentRevisionId:n(id),partyContext:party,createdBy:id,createdAt:date,fingerprint:sha,availability,currentHead:b};
const binding=o({stationId:id,stationRevisionAtAssociation:{type:'integer',minimum:1},modelRevisionId:id,targetRevisionId:id,modelFingerprint:sha,targetFingerprint:sha,tariffFingerprint:sha,evseId:{const:1},connectorId:{const:1}});
const tariff=o({...resource,definition:testTariffBody}),association=o({...resource,definition:testAssociationBody,binding});
const source=o({store:{enum:['StationTest','ProxyTest','RoamingTest']},status:{enum:['Available','NotImplemented']},meaning:s});
function pricePage(item:Schema,associations=false):Schema{return o({revision:{const:'local-test-price-catalog@1'},query:o({store:{enum:['StationTest','ProxyTest','RoamingTest']},q:s,...(associations?{stationId:s}:{})}),source,items:a(item),matchedCount:n(i),returnedCount:{type:'integer',minimum:0,maximum:200},limit:{const:200},truncated:b});}
const rounding={quotient:digits,remainder:digits,denominator:digits,amountMinor:digits,roundedUp:b,tie:b,rounding:{const:'HalfUp'}};
const line=o({...rounding,kind,rate,rateScaled6:digits,quantity:decimal,quantityUnit:{enum:['Wh','ms','session']},quantityScaled6:n(digits),numerator:digits,amount});
const tax=o({...rounding,mode:{const:'Exclusive'},basisPoints:{type:'integer',minimum:0,maximum:10000},numerator:digits,amount});
const breakdown=o({revision:{const:'local-test-cost@1'},currency,precision:{const:2},componentOrder:a(kind,3),components:a(line,3),subtotalMinor:digits,subtotal:amount,tax,taxMinor:digits,totalMinor:digits,total:amount});
const codes=a({type:'string',maxLength:100},32),quantity=o({state:{enum:['Known','Unknown']},value:n(decimal),reasonCodes:codes});
const topology=o({evseId:{const:1},connectorId:{const:1},ocpp16ConnectorId:{const:1}});
const originalBinding=o({state:{enum:['Known','Unknown']},reasonCodes:codes,stationId:id,modelRevisionId:n(id),modelFingerprint:n(sha),targetRevisionId:n(id),targetFingerprint:n(sha),topology:n(topology),historicalStationRevision:{type:'null'},meaning:s});
const validation=o({revision:s,baseline:s,kind:{enum:['payload-schema','rpc-error-envelope','unsupported-action']},schemaId:n(s),schemaPath:n(s),schemaSha256:n(sha)});
const endpoint=o({sequence:n(digits),epoch:n(id),action:{enum:['StartTransaction','StopTransaction','Unavailable']},direction:{enum:['in','out','Unavailable']},captureOrdinal:n(digits),capturedAt:n(date),validationReference:n(validation)});
const basis=o({revision:{const:'local-retained-cost-basis@1'},state:{enum:['Known','Unknown']},reasonCodes:codes,scope,sessionId:id,runId:id,startRequestSequence:digits,stationId:id,source:{const:'Simulated'},protocol:{const:'OCPP 1.6J'},runState:s,cleanup:s,recordedGate:s,originalBinding,evidenceRevision:{const:'local-session-evidence@2'},meteringRevision:{const:'local-energy-register@1'},energyWh:n(digits),elapsedMs:n(digits),quantities:o({energy:quantity,elapsed:quantity,session:quantity}),clock:{const:'ElapsedCaptureTime'},startedAt:n(date),stoppedAt:n(date),startAcknowledgedAt:n(date),stopAcknowledgedAt:n(date),endpoints:o({startRequest:n(endpoint),startResponse:n(endpoint),stopRequest:n(endpoint),stopResponse:n(endpoint)}),wireIntegrity:s,retainedFrameCount:{type:'integer',minimum:0,maximum:4096},inventoryFingerprint:n(sha),fingerprintMeaning:s});
const component=o({kind,state:{enum:['Known','Unknown','NotConfigured']},rate:n(rate),amount:n(amount),amountMinor:n(digits),reasonCodes:codes,line:n(line)});
const preview=o({revision:{const:'local-session-cost-preview@1'},source:{const:'Simulated'},calculationKind:{const:'RetrospectiveTest'},sessionId:id,state:{enum:['Known','Unknown']},reasonCodes:codes,association:n(association),tariff:n(tariff),basis,components:a(component,3),breakdown:n(breakdown),evidenceFingerprint:sha,meaning:s});
const estimateMetadata={revision:{const:'local-session-cost-estimate@1'},id,sessionId:id,associationRevisionId:id,evidenceFingerprint:sha,createdBy:id,createdAt:date};
const estimate=o({...estimateMetadata,observation:preview});
export const TEST_PRICE_RESPONSE_SCHEMAS:Record<string,Schema>={
 'testtariffs.list':pricePage(tariff),'testtariffs.get':tariff,'testtariffs.create':tariff,'testtariffs.revise':tariff,'testtariffs.retire':tariff,
 'testtariffs.validate':o({valid:{const:true},definition:testTariffBody,persisted:{const:false},dispatched:{const:false}}),
 'testtariffs.preview':o({revision:{const:'local-authored-cost-preview@1'},source:{const:'AuthoredPreview'},state:{const:'Known'},definition:testTariffBody,breakdown,persisted:{const:false},dispatched:{const:false},meaning:s}),
 'testtariffassociations.list':pricePage(association,true),'testtariffassociations.get':association,'testtariffassociations.create':association,'testtariffassociations.revise':association,'testtariffassociations.retire':association,
 'sessioncost.preview':preview,'sessioncost.create':estimate,'sessioncost.get':estimate,'sessioncost.export':estimate,
 'sessioncost.list':o({revision:{const:'local-session-cost-list@1'},source:{const:'Simulated'},sessionId:id,items:a(o({...estimateMetadata,payloadState:{enum:['Available','Unavailable']}})),matchedCount:i,returnedCount:{type:'integer',minimum:0,maximum:200},limit:{const:200},truncated:b})
};
