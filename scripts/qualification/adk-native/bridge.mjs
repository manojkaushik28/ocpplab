// Offline official-SDK probe. No credentials, model downloads or network calls.
import {LlmAgent,BaseLlm,InMemoryRunner,isFinalResponse} from './node_modules/@google/adk/dist/web/index_web.js';

class EvidenceModel extends BaseLlm {
  constructor(){super({model:'evlab-offline-fixture'});}
  async connect(){throw new Error('Live model connections are not part of this fixture.');}
  async *generateContentAsync(){
    yield {content:{role:'model',parts:[{text:'Authorized fixture evidence only.'}]},partial:false,turnComplete:true};
  }
}

export async function offlineRun(){
  let networkRequests=0;
  globalThis.fetch=async()=>{networkRequests++;throw new Error('Network is prohibited in this fixture.');};
  console.error('ADK stage: model');
  const model=new EvidenceModel();
  console.error('ADK stage: agent');
  const agent=new LlmAgent({name:'evlab_readonly_compatibility',model,instruction:'Explain authorized fixture evidence only. No tools exist.'});
  console.error('ADK stage: runner');
  const runner=new InMemoryRunner({agent,appName:'evlab_compatibility'});
  console.error('ADK stage: session');
  await runner.sessionService.createSession({appName:'evlab_compatibility',userId:'fixture-user',sessionId:'fixture-session'});
  console.error('ADK stage: run');
  let answer='';
  for await(const event of runner.runAsync({userId:'fixture-user',sessionId:'fixture-session',newMessage:{role:'user',parts:[{text:'Explain fixture evidence.'}]}})){
    if(isFinalResponse(event))answer=(event.content?.parts || []).map(part=>part.text || '').join('');
  }
  if(answer!=='Authorized fixture evidence only.' || networkRequests!==0)throw new Error('Offline evidence contract did not pass.');
  return JSON.stringify({framework:'Google ADK JavaScript',answer,networkRequests});
}
