import {ControlError,requireObject} from './local';
import {TEST_COST_REVISION,normalizeRate,normalizeWh,normalizeElapsedMs,calculateTestCost,TariffMathError,type TestCostComponent} from './test_tariff_math';
export const TEST_TARIFF_REVISION='local-test-tariff@1';
export const TEST_ASSOCIATION_REVISION='local-test-tariff-association@1';
export type TestTariff={format:typeof TEST_TARIFF_REVISION;name:string;description:string;store:'StationTest';protocol:'OCPP 1.6J';currency:'INR'|'USD'|'EUR';validFrom:string;validUntil:string|null;components:TestCostComponent[];tax:{mode:'Exclusive';basisPoints:number};calculationRevision:typeof TEST_COST_REVISION};
export type TestTariffAssociation={format:typeof TEST_ASSOCIATION_REVISION;name:string;description:string;store:'StationTest';protocol:'OCPP 1.6J';stationId:string;expectedStationRevision:number;evseId:1;connectorId:1;tariffRevisionId:string;validFrom:string;validUntil:string|null};
const fail=(field:string,message:string):never=>{throw new ControlError(400,'VALIDATION_FAILED',message,{[field]:message});};
function closed(value:unknown,keys:string[],field:string):Record<string,unknown>{const v=requireObject(value);if(Object.keys(v).some(k=>!keys.includes(k)))fail(field,'Use only the documented original test-tariff fields.');return v;}
const label=(raw:unknown,field:string,max:number,required=false):string=>{if(typeof raw!=='string' || raw.length>max || /[\u0000-\u001f\u007f]/.test(raw) || required && !raw.trim())fail(field,'Use bounded text without control characters.');return (raw as string).trim();};
export function tariffIdentity(value:unknown,field='revisionId'):string{if(typeof value!=='string' || !/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(value))fail(field,'Choose an exact scoped saved identity.');return value as string;}
export function tariffTime(value:unknown,field:string):string{
 if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,19)!==value.slice(0,19))fail(field,'Use a valid UTC timestamp with optional exact milliseconds and Z.');return new Date(value as string).toISOString();
}
function validity(v:Record<string,unknown>):{validFrom:string;validUntil:string|null}{const validFrom=tariffTime(v.validFrom,'validFrom'),validUntil=v.validUntil===null?null:tariffTime(v.validUntil,'validUntil');if(validUntil!==null && Date.parse(validUntil)<=Date.parse(validFrom))fail('validUntil','The end must be after the beginning, or explicitly null.');return {validFrom,validUntil};}
function shared(v:Record<string,unknown>):{name:string;description:string;store:'StationTest';protocol:'OCPP 1.6J'}{if(v.store!=='StationTest' || v.protocol!=='OCPP 1.6J')fail('store','Only the approved internal OCPP 1.6J StationTest profile is available. ProxyTest/RoamingTest and other protocols are unavailable.');return {name:label(v.name,'name',100,true),description:label(v.description,'description',500),store:'StationTest',protocol:'OCPP 1.6J'};}
export function testTariffInput(raw:unknown):TestTariff{
 const v=closed(raw,['format','name','description','store','protocol','currency','validFrom','validUntil','components','tax','calculationRevision'],'definition');
 if(v.format!==TEST_TARIFF_REVISION || v.calculationRevision!==TEST_COST_REVISION)fail('format','Select the declared original tariff and calculation revisions.');
 if(typeof v.currency!=='string' || !['INR','USD','EUR'].includes(v.currency))fail('currency','Choose the explicit local INR, USD or EUR precision-2 fixture currency.');
 if(!Array.isArray(v.components) || v.components.length<1 || v.components.length>3)fail('components','Use one through three unique Energy, ElapsedTime or Flat components.');
 const components:TestCostComponent[]=[],seen=new Set<string>();
 for(const item of v.components as unknown[]){const c=closed(item,['kind','rate'],'components');if(typeof c.kind!=='string' || !['Energy','ElapsedTime','Flat'].includes(c.kind) || seen.has(c.kind))fail('components','Each supported component may occur once.');seen.add(c.kind as string);let rate='';try{rate=normalizeRate(c.rate as string).text;}catch(error){if(!(error instanceof TariffMathError))throw error;fail('rate',error.message);}components.push({kind:c.kind as TestCostComponent['kind'],rate});}
 components.sort((a,b)=>['Energy','ElapsedTime','Flat'].indexOf(a.kind)-['Energy','ElapsedTime','Flat'].indexOf(b.kind));
 const tax=closed(v.tax,['mode','basisPoints'],'tax');if(tax.mode!=='Exclusive' || typeof tax.basisPoints!=='number' || !Number.isInteger(tax.basisPoints) || tax.basisPoints<0 || tax.basisPoints>10000)fail('tax','Use explicit synthetic Exclusive tax from 0 through 10000 integer basis points.');
 return {format:TEST_TARIFF_REVISION,...shared(v),currency:v.currency as TestTariff['currency'],...validity(v),components,tax:{mode:'Exclusive',basisPoints:tax.basisPoints as number},calculationRevision:TEST_COST_REVISION};
}
export function testAssociationInput(raw:unknown):TestTariffAssociation{
 const v=closed(raw,['format','name','description','store','protocol','stationId','expectedStationRevision','evseId','connectorId','tariffRevisionId','validFrom','validUntil'],'association');
 if(v.format!==TEST_ASSOCIATION_REVISION)fail('format','Select the original local test-tariff association format.');
 if(typeof v.stationId!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(v.stationId))fail('stationId','Choose an exact saved virtual station.');
 if(typeof v.expectedStationRevision!=='number' || !Number.isSafeInteger(v.expectedStationRevision) || v.expectedStationRevision<1)fail('expectedStationRevision','Review the current saved station revision before associating it.');
 if(v.evseId!==1 || v.connectorId!==1)fail('connectorId','The approved local topology is EVSE 1 / connector 1. Connector zero is not billable.');
 return {format:TEST_ASSOCIATION_REVISION,...shared(v),stationId:v.stationId as string,expectedStationRevision:v.expectedStationRevision as number,evseId:1,connectorId:1,tariffRevisionId:tariffIdentity(v.tariffRevisionId,'tariffRevisionId'),...validity(v)};
}
export function tariffRetirement(raw:unknown):{expectedAvailabilityRevision:0}{const v=closed(raw,['expectedAvailabilityRevision'],'retirement');if(Object.keys(v).length!==1 || v.expectedAvailabilityRevision!==0)fail('expectedAvailabilityRevision','Retirement requires the observed active availability revision 0.');return {expectedAvailabilityRevision:0};}
export function estimateSelection(raw:unknown,saving=false):{associationRevisionId:string|null;expectedEvidenceFingerprint?:string}{
 const v=closed(raw,saving?['associationRevisionId','expectedEvidenceFingerprint']:['associationRevisionId'],'selection');
 const associationRevisionId=v.associationRevisionId===null && !saving?null:tariffIdentity(v.associationRevisionId,'associationRevisionId');
 if(saving && (typeof v.expectedEvidenceFingerprint!=='string' || !/^[a-f0-9]{64}$/.test(v.expectedEvidenceFingerprint)))fail('expectedEvidenceFingerprint','Review a fresh Known cost preview and its exact source fingerprint before saving.');
 return {associationRevisionId,...(saving?{expectedEvidenceFingerprint:v.expectedEvidenceFingerprint as string}:{})};
}
export function testSessionIdentity(value:unknown):{runId:string;sequence:string}{
 const match=typeof value==='string'?/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.([1-9][0-9]{0,18})$/.exec(value):null;
 if(!match || match[2].length===19 && match[2]>'9223372036854775807')fail('sessionId','Use the original scoped session-attempt identity.');return {runId:match![1],sequence:match![2]};
}
export function authoredCostPreview(raw:unknown):any{
 const v=closed(raw,['definition','quantities'],'preview'),definition=testTariffInput(v.definition),q=closed(v.quantities,['energyWh','elapsedMs'],'quantities');
 try{
  const energyWh=q.energyWh===undefined?undefined:normalizeWh(q.energyWh as string).text,elapsedMs=q.elapsedMs===undefined?undefined:normalizeElapsedMs(q.elapsedMs as string);
  const breakdown=calculateTestCost({currency:definition.currency,components:definition.components,basisPoints:definition.tax.basisPoints,...(energyWh===undefined?{}:{energyWh}),...(elapsedMs===undefined?{}:{elapsedMs})});
  return {revision:'local-authored-cost-preview@1',source:'AuthoredPreview',state:'Known',definition,breakdown,persisted:false,dispatched:false,meaning:'Explicit authored test quantities; not captured session evidence or a bill.'};
 }catch(error){if(!(error instanceof TariffMathError))throw error;fail('quantities',error.message);}
}
