// Project-original simulator metadata/definitions. No OEM data or media copied.
export const MODEL_CATALOG_REVISION='evlab-original-models@1';
const definition=(name:string,kind:string,maxPowerKw:number,connectorType:string,wireModel:string)=>({name,kind,maxPowerKw,connectorType,vendor:'EV Charging Lab',wireModel,firmwareVersion:'catalog-1',evses:[{evseId:1,connectors:[{connectorId:1,ocpp16ConnectorId:1,connectorType,maxPowerKw,powerUnit:'kW'}]}]});
export const ORIGINAL_MODEL_TEMPLATES=[
 {id:'original-ac-74',revision:1,title:'Original AC lab · 7.4 kW',description:'A single Type 2 virtual connector with a declared 7.4 kW simulator bound for original internal charging checks.',definition:definition('Original AC lab 7.4','AC',7.4,'Type2','Original AC 7.4')},
 {id:'original-dc-50',revision:1,title:'Original DC lab · 50 kW',description:'A single CCS2 virtual connector with a declared 50 kW simulator bound; this metadata is not a physical charger qualification.',definition:definition('Original DC lab 50','DC',50,'CCS2','Original DC 50')},
 {id:'original-custom-1',revision:1,title:'Original custom lab · 1 kW',description:'A single custom virtual connector for original local test definitions, with an explicit 1 kW simulator bound.',definition:definition('Original custom lab','Custom',1,'Custom','Original custom')}
];
export const MODEL_CATALOG_SOURCE={kind:'project-original',publisher:'EV Charging Lab',attribution:'Original project-authored simulator metadata and definitions. No manufacturer endorsement or physical qualification is claimed.',media:{kind:'project-diagram',revision:'virtual-single-connector@1',attribution:'Original project EVSE/connector schematic from declared virtual topology; no manufacturer artwork.'}};
