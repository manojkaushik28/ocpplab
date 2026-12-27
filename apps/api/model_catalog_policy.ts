import {createHash} from 'node:crypto';
import {ORIGINAL_MODEL_TEMPLATES,MODEL_CATALOG_REVISION,MODEL_CATALOG_SOURCE} from '../../packages/contracts/model_catalog';
const canonical=(value:any):string=>value===null || typeof value!=='object'?JSON.stringify(value):Array.isArray(value)?'['+value.map(canonical).join(',')+']':'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';
export function originalModel(id:string):any|null{
 const item=ORIGINAL_MODEL_TEMPLATES.find(row=>row.id===id);if(!item)return null;
 return {...item,catalogRevision:MODEL_CATALOG_REVISION,protocol:'OCPP 1.6J',source:MODEL_CATALOG_SOURCE,definitionSha256:createHash('sha256').update(canonical(item.definition)).digest('hex'),claims:{topology:'Declared single virtual EVSE/connector',runtime:'Selected local OCPP 1.6J station/internal-reference subset',physicalCapability:'Unverified',vendorEndorsement:'Not claimed'}};
}
export function modelCatalogProvenance(item:any):any{return {catalogRevision:item.catalogRevision,itemId:item.id,itemRevision:item.revision,definitionSha256:item.definitionSha256,sourceKind:'project-original',publisher:'EV Charging Lab'};}
export function validModelCatalogBinding(row:any,provenance:any):boolean{
 if(!provenance || typeof provenance!=='object' || Array.isArray(provenance))return false;
 const keys=['catalogRevision','itemId','itemRevision','definitionSha256','sourceKind','publisher'];if(Object.keys(provenance).length!==keys.length || Object.keys(provenance).some(key=>!keys.includes(key)) || keys.some(key=>key==='itemRevision'?provenance[key]!==1:typeof provenance[key]!=='string' || provenance[key].length>128))return false;
 const item=originalModel(provenance.itemId);if(!item)return false;const expectedProvenance=modelCatalogProvenance(item);if(keys.some(key=>provenance[key]!==expectedProvenance[key]))return false;
 const d=item.definition,expected={schemaRevision:'local-single-model@2',source:'Simulated',connectorCount:1,maxPowerKw:d.maxPowerKw,connectorType:d.connectorType,vendor:d.vendor,wireModel:d.wireModel,firmwareVersion:d.firmwareVersion,evses:d.evses,protocolQualification:'Internal OCPP 1.6J subset only'};
 return row.name===d.name && row.kind===d.kind && row.protocol==='OCPP 1.6J' && canonical(row.configuration)===canonical(expected);
}
