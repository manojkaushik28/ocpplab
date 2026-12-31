import {base} from './context.js';

const LIMIT=16384;
const RECORD_LIMIT=18000;
const bytes=(value:string)=>new TextEncoder().encode(value).byteLength;
const validParent=(value:string)=>/^[A-Za-z0-9@_.-]{0,128}$/.test(value);
type Draft={text:string;parent:string};
type Recovery='read'|'save'|'discard'|'cleanup';

function decode(text:string):Draft|null{
 if(bytes(text)>RECORD_LIMIT)return null;
 try{
  const value=JSON.parse(text);
  if(value?.version!==1 || typeof value.text!=='string' || bytes(value.text)>LIMIT ||
    typeof value.parent!=='string' || !validParent(value.parent))return null;
  return {text:value.text,parent:value.parent};
 }catch{return null;}
}

export function bindWorkflowDraft(principal:string):{published:()=>void}{
 const form=document.getElementById('suite-form') as HTMLFormElement;
 const editor=document.getElementById('suite-json') as HTMLTextAreaElement;
 const parent=document.getElementById('suite-parent') as HTMLInputElement;
 const status=document.getElementById('workflow-autosave-status')!;
 if(!form || !editor || !parent || !status || !principal)return {published:()=>{}};
 const key='evlab:workflow-draft@1:'+base+':'+encodeURIComponent(principal);
 const restore=document.getElementById('workflow-restore') as HTMLButtonElement;
 const discard=document.getElementById('workflow-discard') as HTMLButtonElement;
 const retry=document.getElementById('workflow-retry') as HTMLButtonElement;
 const rules=document.getElementById('reference-rules') as HTMLTextAreaElement;
 let timer:number|undefined,paused=false,restoring=false,dirty=false;
 let known:string|null|undefined,review:Draft|null=null;
 let recovery:Recovery|null=null;
 status.tabIndex=-1;

 function update(message:string,action:Recovery|null=null){
  recovery=action;
  const focus=document.activeElement;
  status.textContent=message;
  restore.hidden=paused || !review;
  discard.hidden=paused || known==null;
  retry.hidden=!action;
  if((focus===restore && restore.hidden) || (focus===discard && discard.hidden) || (focus===retry && retry.hidden))status.focus();
 }
 function readFailed(){
  update('Draft storage unavailable. Current text is unchanged. Keep this tab open; retry storage or export the draft.','read');
 }
 function inspect(text:string|null,allowSave=false){
  known=text;
  review=text===null?null:decode(text);
  if(review){
   update('A draft exists for this account and environment. Restore it explicitly, or discard it. Restoring replaces the current editor text.');
  }else if(text!==null){
   update('The stored draft is unreadable. Current text is unchanged. Retry storage or explicitly discard the stored draft.','read');
  }else if(dirty && allowSave)save();
  else if(dirty)update('The stored draft changed. Current edits are in memory. Retry storage to save them.','save');
  else update('Tab autosave ready. Edits remain unpublished until you save a revision.');
 }
 function read(){
  if(paused || !form.isConnected)return;
  try{inspect(sessionStorage.getItem(key),true);}
  catch{readFailed();}
 }
 function save(){
  clearTimeout(timer);
  if(paused || !form.isConnected || !dirty || review || known===undefined)return;
  if(rules.validity.customError){
   update('Reference-rule text is invalid and not saved. Keep this tab open to repair it.','save');
   return;
  }
  if(bytes(editor.value)>LIMIT || !validParent(parent.value)){
   update('Draft exceeds 16 KiB or has an invalid parent. Repair it before storage.','save');
   return;
  }
  const text=JSON.stringify({version:1,text:editor.value,parent:parent.value,savedAt:new Date().toISOString()});
  if(bytes(text)>RECORD_LIMIT){
   update('Encoded draft exceeds the tab storage bound. Shorten it before storage.','save');
   return;
  }
  try{
   const stored=sessionStorage.getItem(key);
   if(stored!==known){inspect(stored);return;}
   sessionStorage.setItem(key,text);
   known=text;
   dirty=false;
   update(editor.validity.customError?'Invalid text saved in this tab; repair before publishing.':'Draft saved in this tab. Not a saved executable revision.');
  }catch{
   update('Draft storage unavailable. Keep this tab open; retry or export the draft.','save');
  }
 }
 function schedule(event:Event){
  if(paused || restoring || event.target===document.getElementById('suite-import'))return;
  dirty=true;
  clearTimeout(timer);
  if(known===undefined || review || recovery==='read' || recovery==='discard'){
   update(review?'Current edits are in memory. Restore the previous draft to replace these edits, or discard the previous draft to keep them.':'Current edits are in memory. Resolve the stored draft or retry storage before autosave resumes.',recovery);
   return;
  }
  update('Saving draft in this tab…',recovery);
  timer=window.setTimeout(save,500);
 }
 function remove(cleanup:boolean){
  clearTimeout(timer);
  if(!form.isConnected || known==null)return;
  try{
   const stored=sessionStorage.getItem(key);
   if(stored!==known){
    if(cleanup)update('Publication is confirmed. A different stored draft was retained for explicit review.');
    else{dirty=false;inspect(stored);}
    return;
   }
   sessionStorage.removeItem(key);
   known=null;
   review=null;
   dirty=false;
   update(cleanup?'Publication confirmed. Stored tab draft removed.':'Stored tab draft removed. Current editor text is unchanged.');
   if(!cleanup && document.activeElement!==status)status.focus();
  }catch{
   update(cleanup?'Publication confirmed. Retry storage to remove the previous tab draft.':'Draft storage unavailable. Current text is retained. Retry removal.',cleanup?'cleanup':'discard');
  }
 }
 restore.addEventListener('click',()=>{
  if(paused || !form.isConnected || !review)return;
  let current:string|null;
  try{current=sessionStorage.getItem(key);}
  catch{readFailed();return;}
  if(current!==known){inspect(current);return;}
  const restored=review;
  review=null;
  dirty=false;
  clearTimeout(timer);
  editor.value=restored.text;
  parent.value=restored.parent;
  document.getElementById('suite-parent-status')!.textContent=restored.parent?'Restored draft based on '+restored.parent:'Restored draft · New suite family';
  restoring=true;
  try{editor.dispatchEvent(new Event('change',{bubbles:true}));}
  finally{restoring=false;}
  editor.focus();
  update('Draft restored. Review the original parent and validate before saving; a newer revision may exist.');
 });
 discard.addEventListener('click',()=>{if(!paused)remove(false);});
 retry.addEventListener('click',()=>{
  if(recovery==='read')read();
  else if(recovery==='save')save();
  else if(recovery==='discard' || recovery==='cleanup')remove(recovery==='cleanup');
 });
 form.addEventListener('input',schedule);
 form.addEventListener('change',schedule);
 form.addEventListener('workflow-draft-change',schedule);
 read();
 return {published(){
  if(paused || !form.isConnected)return;
  paused=true;
  clearTimeout(timer);
  if(known==null || review || recovery==='read' || recovery==='discard'){
   update('Publication confirmed. Any unreviewed tab draft remains available for explicit review.');
   return;
  }
  remove(true);
 }};
}
