import {formSubmission} from '../../../packages/ui/form_submission.js';
// Public forms are available only after the native service confirms a configured receiver.
const root=document.querySelector<HTMLElement>('[data-enquiry-root]');
type Draft={kind:string;name:string;email:string;organization:string;message:string;consent:boolean};
const fields=['name','email','organization','message','consent'];
const initialKind=root?.dataset.enquiryKind || 'contact';
let pending:Draft|null=null;
let key=crypto.randomUUID();
function status(text:string){const node=root?.querySelector<HTMLElement>('[data-enquiry-status]');if(node)node.textContent=text;}
async function request(path:string,options:RequestInit={}):Promise<{response:Response;value:any}>{
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),5000);
 try{const response=await fetch(path,{...options,signal:controller.signal,credentials:'omit',redirect:'error',cache:'no-store'});const raw=await response.text();if(raw.length>16384)throw new Error('Unreadable response.');return {response,value:JSON.parse(raw)};}finally{clearTimeout(timer);}
}
function renderForm(){
 if(!root)return;
 pending=null;key=crypto.randomUUID();
 root.innerHTML=`<div class="alert warn">Local test delivery is configured. This receiver does not send external email or book a meeting. Your fields remain in memory until submitted to that receiver.</div><form id="enquiry-form" novalidate><div class="grid2"><div class="field"><label for="enquiry-name">Name</label><input id="enquiry-name" name="name" autocomplete="name" maxlength="80" required aria-describedby="enquiry-name-error"><span class="field-error" id="enquiry-name-error"></span></div><div class="field"><label for="enquiry-email">Email</label><input id="enquiry-email" name="email" type="email" autocomplete="email" maxlength="254" required aria-describedby="enquiry-email-error"><span class="field-error" id="enquiry-email-error"></span></div></div><div class="field"><label for="enquiry-organization">Organization <span class="muted">(optional)</span></label><input id="enquiry-organization" name="organization" autocomplete="organization" maxlength="120" aria-describedby="enquiry-organization-error"><span class="field-error" id="enquiry-organization-error"></span></div><div class="field"><label for="enquiry-message">Message</label><textarea id="enquiry-message" name="message" minlength="10" maxlength="2000" required aria-describedby="enquiry-message-error"></textarea><span class="field-error" id="enquiry-message-error"></span></div><div class="field"><label class="enquiry-consent"><input id="enquiry-consent" name="consent" type="checkbox" required aria-describedby="enquiry-consent-error">Allow routing these details to the configured local receiver for this enquiry.</label><span class="field-error" id="enquiry-consent-error"></span></div><div class="actions"><button class="button primary" type="submit">Submit local enquiry</button></div><p role="status" aria-live="polite" tabindex="-1" data-enquiry-status></p><p class="hint">Closing this page loses the in-memory draft and retry key. An unconfirmed result may already have reached the receiver; retry here with the same input.</p></form>`;
 const form=root.querySelector<HTMLFormElement>('form')!;
 const submit=form.querySelector<HTMLButtonElement>('[type=submit]')!;const flight=formSubmission(form,submit);
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(submit.disabled)return;
  for(const name of fields){form.querySelector<HTMLElement>('#enquiry-'+name+'-error')!.textContent='';form.querySelector('#enquiry-'+name)?.removeAttribute('aria-invalid');}
  const data=new FormData(form);const body=pending || {kind:initialKind,name:String(data.get('name') || ''),email:String(data.get('email') || ''),organization:String(data.get('organization') || ''),message:String(data.get('message') || ''),consent:data.get('consent')==='on'};
  flight.begin();status('Waiting for a receiver receipt…');
  let uncertain=true;let errorFocus:HTMLElement|undefined;
  try{
   const {response,value}=await request('/api/public/enquiries',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(body)});
   if(response.ok && value.state==='Accepted' && typeof value.receiptId==='string' && /^[a-f0-9-]{36}$/.test(value.receiptId) && value.delivery==='local-callback' && value.externalDelivery===false){
    pending=null;root!.replaceChildren();const result=document.createElement('p');result.className='alert good';result.setAttribute('role','status');result.tabIndex=-1;result.textContent='Accepted by the configured local receiver. Receipt: '+value.receiptId+'. This is not external email delivery or a meeting booking.';root!.append(result);const another=document.createElement('button');another.className='button';another.textContent='Start another enquiry';another.addEventListener('click',()=>{renderForm();root?.querySelector<HTMLInputElement>('input')?.focus();});root!.append(another);result.focus();return;
   }
   const errors=value.error?.fieldErrors;
   if(response.status===400 && value.error?.code==='VALIDATION_FAILED'){
    uncertain=false;status('Check the enquiry fields.');
    if(errors && typeof errors==='object')for(const name of fields){if(typeof errors[name]!=='string')continue;form.querySelector<HTMLElement>('#enquiry-'+name+'-error')!.textContent=errors[name];form.querySelector('#enquiry-'+name)?.setAttribute('aria-invalid','true');}
    errorFocus=form.querySelector<HTMLElement>('[aria-invalid=true]') || undefined;
   }else if(value.error?.code==='ENQUIRY_NOT_CONFIGURED' && !pending){uncertain=false;status('Delivery is not configured. No message was accepted.');}
   else if(value.error?.code==='ENQUIRY_NOT_CONFIGURED' && pending){status('Delivery is now unavailable. The original outcome remains unconfirmed.');}
   else if(value.state==='Pending'){status('The original enquiry is still pending. Wait, then explicitly retry with the same input and key.');}
   else{status(typeof value.error?.message==='string'?value.error.message:'No receiver receipt was confirmed. Retry the original enquiry explicitly.');}
  }catch{status('Delivery is unconfirmed. Retry here with the original input and key; do not assume the receiver rejected it.');}
  finally{
   if(form.isConnected){
    if(uncertain){pending=body;submit.textContent='Retry original enquiry';}
    flight.finish({keepLocked:uncertain,focus:errorFocus});
   }
  }
 });
}
async function availability(focusResult=false){
 if(!root)return;
 const trigger=document.activeElement;const recoverFocus=()=>focusResult && (document.activeElement===document.body || document.activeElement===trigger);
 try{
  const {response,value}=await request('/api/public/enquiries/config');
  if(!response.ok || value.revision!=='local-enquiry@1' || value.mode!=='local-callback' || value.externalDelivery!==false || typeof value.configured!=='boolean')throw new Error('Availability unavailable.');
  if(value.configured){renderForm();if(recoverFocus())root.querySelector<HTMLInputElement>('input')?.focus();return;}
  root.replaceChildren();const notice=document.createElement('p');notice.className='alert';notice.textContent='Enquiry delivery is not configured. No submission is accepted. Open the platform, explore the public demo or read the guides below.';root.append(notice);if(recoverFocus()){notice.tabIndex=-1;notice.focus();}
 }catch{
  root.replaceChildren();const notice=document.createElement('p');notice.className='alert warn';notice.setAttribute('role','status');notice.textContent='Enquiry availability could not be checked. No submission is available.';root.append(notice);const retry=document.createElement('button');retry.className='button';retry.textContent='Check availability again';retry.addEventListener('click',()=>{retry.disabled=true;void availability(true);});root.append(retry);if(recoverFocus())retry.focus();
 }
}
void availability();

export {};
