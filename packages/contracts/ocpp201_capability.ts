/** Original scoped availability observation, never a physical/certification claim. */
import type {JsonSchema} from './operation_schemas';
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE,OCPP201_INTERNAL_ACTIONS as ACTIONS} from './ocpp201_runtime';
export type Ocpp201Capability={
 format:'local-ocpp201-capability@1'|'local-ocpp201-capability@2';protocol:typeof PROTOCOL;baselineId:typeof BASELINE;profile:typeof PROFILE;
 workspaceId:string;environmentId:string;evaluatedAt:string;validForMs:30000;
 source:{state:'Available'|'Unavailable';reasonCode:string|null};qualification:'InternalFiveActionSubset';
 actions:readonly string[];formats:{model:'local-ocpp201-model@1';suite:'local-ocpp201-suite@1'};
 runnerEnabled:boolean;allowedOperations:string[];canExport:boolean;
};
const o=(properties:Record<string,JsonSchema>):JsonSchema=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
export const OCPP201_CAPABILITY_V1_SCHEMA=o({
 format:{const:'local-ocpp201-capability@1'},protocol:{const:PROTOCOL},baselineId:{const:BASELINE},profile:{const:PROFILE},
 workspaceId:{type:'string'},environmentId:{type:'string'},evaluatedAt:{type:'string',format:'date-time'},validForMs:{const:30000},
 source:o({state:{enum:['Available','Unavailable']},reasonCode:{type:['string','null']}}),qualification:{const:'InternalFiveActionSubset'},
 actions:{const:[...ACTIONS]},formats:o({model:{const:'local-ocpp201-model@1'},suite:{const:'local-ocpp201-suite@1'}}),
 runnerEnabled:{type:'boolean'},allowedOperations:{type:'array',maxItems:21,uniqueItems:true,items:{not:{const:'runs201.journal'},type:'string',pattern:'^(?:models201|targets201|stations201|suites201|runs201|protocol201)\\.[a-z]+$'}},canExport:{type:'boolean'}
});

export const OCPP201_CAPABILITY_V2_SCHEMA:JsonSchema={...OCPP201_CAPABILITY_V1_SCHEMA,properties:{...OCPP201_CAPABILITY_V1_SCHEMA.properties,format:{const:'local-ocpp201-capability@2'},allowedOperations:{type:'array',maxItems:22,uniqueItems:true,items:{type:'string',pattern:'^(?:models201|targets201|stations201|suites201|runs201|protocol201)\\.[a-z]+$'}}}};
export const OCPP201_CAPABILITY_SCHEMA:JsonSchema={anyOf:[OCPP201_CAPABILITY_V1_SCHEMA,OCPP201_CAPABILITY_V2_SCHEMA]};
