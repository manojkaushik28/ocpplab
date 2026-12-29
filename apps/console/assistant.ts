import {api,base} from './context.js';
import {onCurrentAuthUnavailable} from './auth.js';
import {historyScreen,bindHistory} from './assistant_history.js';
type Request=(path:string,options?:RequestInit)=>Promise<any>;
let dispose:(()=>void)|undefined;
export async function assistantScreen(request:Request):Promise<string>{return '<div class="console-page-heading"><h1>Fleet insight</h1><p>Owner-only history; current evidence and independently configured native provider.</p></div>'+await historyScreen(request,api);}
export function disposeAssistant():void{dispose?.();dispose=undefined;}
export function bindAssistant(request:Request):void{
 disposeAssistant();
 const unbind = bindHistory(request,api,api,base);
 const volatile = document.querySelector<HTMLTextAreaElement>('#history-volatile-draft');
 const unsubscribe = onCurrentAuthUnavailable(disposeAssistant);
 window.addEventListener('pagehide',disposeAssistant);
 dispose = () => {
  unsubscribe();
  window.removeEventListener('pagehide',disposeAssistant);
  unbind();
  if (volatile) {
   volatile.value = '';
   volatile.disabled = true;
  }
 };
}
