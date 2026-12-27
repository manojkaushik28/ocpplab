import {ControlError,requireObject} from './local';
export type CiTrigger={kind:'ci';provider:string;pipelineId:string;executionId:string;commitSha:string};
export const CI_TRIGGER_SCHEMA={type:'object',additionalProperties:false,required:['kind','provider','pipelineId','executionId','commitSha'],properties:{kind:{const:'ci'},provider:{type:'string',pattern:'^[a-z][a-z0-9_-]{0,31}$'},pipelineId:{type:'string',pattern:'^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$'},executionId:{type:'string',pattern:'^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$'},commitSha:{type:'string',pattern:'^([a-fA-F0-9]{40}|[a-fA-F0-9]{64})$'}}};
export function ciTrigger(input:unknown):CiTrigger{
 const value=requireObject(input),bad=()=>{throw new ControlError(400,'VALIDATION_FAILED','Use explicit CI provider, pipeline/execution IDs and a 40- or 64-character hexadecimal commit identifier.',{trigger:'Only kind=ci with bounded opaque labels is accepted. Commit provenance is caller supplied.'});};
 if(Object.keys(value).length!==5||Object.keys(value).some(key=>!['kind','provider','pipelineId','executionId','commitSha'].includes(key))||value.kind!=='ci')bad();
 if(typeof value.provider!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/.test(value.provider))bad();
 for(const key of ['pipelineId','executionId'])if(typeof value[key]!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value[key] as string)||/evlab_[a-f0-9]{64}/i.test(value[key] as string))bad();
 if(typeof value.commitSha!=='string'||!/^([a-fA-F0-9]{40}|[a-fA-F0-9]{64})$/.test(value.commitSha))bad();
 return {kind:'ci',provider:String(value.provider),pipelineId:String(value.pipelineId),executionId:String(value.executionId),commitSha:String(value.commitSha).toLowerCase()};
}
