// Share pending/uncertain control and focus behavior across real product forms.
export function formSubmission(form:HTMLFormElement,submit:HTMLButtonElement){
 const controls=Array.from(form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|HTMLButtonElement>('input,select,textarea,button'));
 const baseline=new Map(controls.map(control=>[control,control.disabled]));
 let restoreFocus=false;
 return {
  begin(){
   restoreFocus=form.contains(document.activeElement);
   controls.forEach(control=>{control.disabled=true;});form.setAttribute('aria-busy','true');
  },
  finish(options:{keepLocked?:boolean;focus?:HTMLElement}={}){
   if(!form.isConnected)return;
   controls.forEach(control=>{control.disabled=options.keepLocked?true:baseline.get(control)===true;});
   submit.disabled=false;form.setAttribute('aria-busy','false');
   const recoverFocus=restoreFocus && (document.activeElement===document.body || document.activeElement===submit);
   if(recoverFocus && options.focus?.isConnected){options.focus.focus();return;}
   if(recoverFocus)submit.focus();
  }
 };
}
