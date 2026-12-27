// Offline qualification only: no API keys, model downloads or network access.
import {LlmAgent,BaseLlm,InMemoryRunner,isFinalResponse,type LlmRequest,type LlmResponse} from '@google/adk/dist/web/index_web.js';
class FixtureModel extends BaseLlm {
 constructor(){super({model:'evlab-offline-fixture'});}
 async connect():Promise<never>{throw new Error('Live streaming is outside this offline qualification.');}
 async *generateContentAsync(_request:LlmRequest):AsyncGenerator<LlmResponse,void>{
  yield {content:{role:'model',parts:[{text:'Authorized fixture evidence only.'}]},partial:false,turnComplete:true};
 }
}
async function main():Promise<void>{
 const agent=new LlmAgent({name:'evlab_readonly_compatibility',model:new FixtureModel(),instruction:'Explain only authorized evidence. No tools or mutations exist.'});
 const runner=new InMemoryRunner({agent,appName:'evlab_compatibility'});
 await runner.sessionService.createSession({appName:'evlab_compatibility',userId:'fixture-user',sessionId:'fixture-session'});
 let answer='';
 for await(const event of runner.runAsync({userId:'fixture-user',sessionId:'fixture-session',newMessage:{role:'user',parts:[{text:'Explain fixture evidence.'}]}}))if(isFinalResponse(event))answer=(event.content?.parts || []).map(part=>part.text || '').join('');
 console.log(JSON.stringify({framework:'Google ADK',agent:agent.name,answer,networkRequests:0}));
 if(answer!=='Authorized fixture evidence only.')process.exitCode=1;
}
main().catch(()=>{console.error('Native ADK offline qualification failed.');process.exitCode=1;});
