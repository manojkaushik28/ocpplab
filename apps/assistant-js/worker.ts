import {AssistantError,inputContract,configured,answerContract} from './contracts';
import {loadAssistantConfig,readBounded} from './config';
// @ts-ignore: generated from the pinned official SDK by build_assistant.py.
import {runAgent} from '../../.local/assistant/agent-bundle.mjs';

async function main():Promise<void>{
 const guard=setTimeout(()=>{console.log(JSON.stringify({error:{code:'MODEL_TIMEOUT'}}));process.exit(1);},65000);
 try{
  const config=loadAssistantConfig();configured(config);
  let value:unknown;try{value=JSON.parse(readBounded(0,65536));}catch(error){if(error instanceof AssistantError)throw error;throw new AssistantError('REQUEST_INVALID');}
  const input=inputContract(value);
  if(!input.evidence.length){console.log(JSON.stringify({answer:'No data: no authorized evidence was supplied.',citationIds:[],generated:false}));return;}
  const text=await runAgent(input,config);
  console.log(JSON.stringify(answerContract(text,input)));
 }catch(error){
  const allowed=['AI_DISABLED','MODEL_NOT_CONFIGURED','REMOTE_EVIDENCE_DISABLED','CONFIG_PERMISSIONS','CONFIG_INVALID','CONFIG_UNAVAILABLE','REQUEST_INVALID','REQUEST_TOO_LARGE','MODEL_RESPONSE_INVALID','MODEL_CITATION_INVALID','MODEL_RESPONSE_TOO_LARGE','MODEL_STREAM_UNAVAILABLE','MODEL_TIMEOUT','MODEL_RATE_LIMITED','MODEL_UNAVAILABLE','MODEL_TOOL_DENIED'];
  const code=error && typeof error==='object' && 'code' in error && allowed.includes(String(error.code))?String(error.code):'ASSISTANT_UNAVAILABLE';
  console.log(JSON.stringify({error:{code}}));process.exitCode=1;
 }finally{clearTimeout(guard);}
}
// One bounded turn owns this process. Native fetch can retain a producer after
// an early response-size rejection; terminate after the result is written so
// SDK/network handles cannot keep a completed worker alive.
main().then(()=>process.exit(Number(process.exitCode) || 0)).catch(()=>process.exit(1));
