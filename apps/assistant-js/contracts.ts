export class AssistantError extends Error{constructor(public code:string){super(code);}}
export type AssistantInput={question:string;evidence:{id:string;text:string}[]};
export type AssistantConfig={enabled:boolean;allowRemoteEvidence:boolean;provider:'openai-compatible'|'gemini'|'anthropic';model:string;apiKey:string;apiBase:string;timeoutSeconds:number;maxOutputTokens:number};
export const disabledConfig:AssistantConfig={enabled:false,allowRemoteEvidence:false,provider:'openai-compatible',model:'',apiKey:'',apiBase:'',timeoutSeconds:45,maxOutputTokens:1500};
export function inputContract(raw:unknown):AssistantInput{
 const value=raw as AssistantInput;
 if(!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).sort().join(',')!=='evidence,question' || typeof value.question!=='string' || !value.question.trim() || value.question.length>2000 || !Array.isArray(value.evidence) || value.evidence.length>40)
  throw new AssistantError('REQUEST_INVALID');
 const seen=new Set<string>();
 for(const fact of value.evidence){
  if(!fact || typeof fact!=='object' || Object.keys(fact).sort().join(',')!=='id,text' || typeof fact.id!=='string' || !/^[A-Za-z0-9][A-Za-z0-9:_.@-]{0,127}$/.test(fact.id) || seen.has(fact.id) || typeof fact.text!=='string' || fact.text.length>2000)throw new AssistantError('REQUEST_INVALID');
  seen.add(fact.id);
 }
 if(Buffer.byteLength(JSON.stringify(value),'utf8')>65536)throw new AssistantError('REQUEST_TOO_LARGE');
 return value;
}
export function configContract(raw:unknown):AssistantConfig{
 if(!raw || typeof raw!=='object' || Array.isArray(raw) || Object.keys(raw).some(key=>!Object.prototype.hasOwnProperty.call(disabledConfig,key)))throw new AssistantError('CONFIG_INVALID');
 const value={...disabledConfig,...raw as Partial<AssistantConfig>};
 if(typeof value.enabled!=='boolean' || typeof value.allowRemoteEvidence!=='boolean' || !['openai-compatible','gemini','anthropic'].includes(value.provider) || typeof value.model!=='string' || value.model && !/^[A-Za-z0-9][A-Za-z0-9/_.:@-]{0,199}$/.test(value.model) || typeof value.apiKey!=='string' || !/^[\x20-\x7e]{0,4096}$/.test(value.apiKey) || typeof value.apiBase!=='string' || !Number.isInteger(value.timeoutSeconds) || value.timeoutSeconds<5 || value.timeoutSeconds>60 || !Number.isInteger(value.maxOutputTokens) || value.maxOutputTokens<128 || value.maxOutputTokens>4096)
  throw new AssistantError('CONFIG_INVALID');
 if(value.apiBase){
  let url:URL;try{url=new URL(value.apiBase);}catch{throw new AssistantError('CONFIG_INVALID');}
  if(url.username || url.password || url.search || url.hash || url.protocol!=='https:' && !(url.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(url.hostname)))throw new AssistantError('CONFIG_INVALID');
 }
 return value;
}
export function configured(value:AssistantConfig):void{
 if(!value.enabled)throw new AssistantError('AI_DISABLED');
 if(!value.model || !value.apiKey)throw new AssistantError('MODEL_NOT_CONFIGURED');
 const local=value.apiBase && ['127.0.0.1','localhost','[::1]'].includes(new URL(value.apiBase).hostname);
 if(!local && !value.allowRemoteEvidence)throw new AssistantError('REMOTE_EVIDENCE_DISABLED');
}
export function answerContract(text:string,input:AssistantInput):{answer:string;citationIds:string[];generated:true}{
 let result:any;try{result=JSON.parse(text);}catch{throw new AssistantError('MODEL_RESPONSE_INVALID');}
 if(!result || typeof result!=='object' || Array.isArray(result) || Object.keys(result).sort().join(',')!=='answer,citationIds' || typeof result.answer!=='string' || !result.answer.trim() || result.answer.length>6000 || !Array.isArray(result.citationIds) || result.citationIds.length>40)
  throw new AssistantError('MODEL_RESPONSE_INVALID');
 const allowed=new Set(input.evidence.map(item=>item.id));
 if(result.citationIds.some((id:unknown)=>typeof id!=='string' || !allowed.has(id)) || new Set(result.citationIds).size!==result.citationIds.length)throw new AssistantError('MODEL_CITATION_INVALID');
 return {...result,generated:true};
}
