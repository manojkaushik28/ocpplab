import type {Client} from 'pg';
import type {Scope} from '../store';
import {ControlError} from '../../../packages/contracts/local';
import {closed,historyId} from '../../../packages/contracts/assistant_history';
import * as service from './service';
const fixed:Record<string,string>={'GET assistant/conversations/status':'assistantHistory.status','GET assistant/conversations':'assistantHistory.list','POST assistant/conversations':'assistantHistory.create','GET assistant/conversations/budget':'assistantHistory.budget'};
export function historyOperation(method:string,suffix:string):string|null{
 const exact=fixed[method+' '+suffix];if(exact)return exact;
 const m=/^assistant\/conversations\/([A-Za-z0-9_.-]{1,128})(?:\/(draft|submit|cancel|delete))?$/.exec(suffix);if(!m)return null;
 if(method==='GET'&&!m[2])return'assistantHistory.get';if(method==='POST'&&m[2])return'assistantHistory.'+m[2];return null;
}
export async function dispatchHistory(c:Client,s:Scope,method:string,suffix:string,raw:unknown,k:string,requestId:string,expected:string){
 const operation=historyOperation(method,suffix);if(!operation||operation!==expected)throw new ControlError(404,'NOT_FOUND','Conversation route not found.');
 if(s.authority?.startsWith('credential:'))throw new ControlError(403,'ACCESS_DENIED','Use a current human account for private conversations.');
 const id=suffix.split('/')[2];let value:unknown;
 switch(operation){
  case'assistantHistory.status':value=service.conversationStatus();break;
  case'assistantHistory.list':value=await service.listConversations(c,s);break;
  case'assistantHistory.budget':value=await service.conversationBudget(c,s);break;
  case'assistantHistory.create':value=await service.createConversation(c,s,raw,k,requestId);break;
  case'assistantHistory.get':value=await service.getConversation(c,s,id);break;
  case'assistantHistory.draft':value=await service.saveConversationDraft(c,s,id,raw,k,requestId);break;
  case'assistantHistory.delete':value=await service.deleteConversation(c,s,id,raw,requestId);break;
  case'assistantHistory.submit':case'assistantHistory.cancel':{
   let v:Record<string,unknown>,turnId:string;try{v=closed(raw,['revision','turnId']);turnId=historyId(v.turnId);}catch{throw new ControlError(400,'VALIDATION_FAILED','Select the original bounded turn and revision.');}
   value=operation==='assistantHistory.submit'?await service.submitConversationTurn(c,s,id,turnId,{revision:v.revision},k,requestId):await service.cancelConversationTurn(c,s,id,turnId,{revision:v.revision},requestId);break;
  }
 }
 return{status:operation==='assistantHistory.create'?201:operation==='assistantHistory.submit'?202:200,value};
}
