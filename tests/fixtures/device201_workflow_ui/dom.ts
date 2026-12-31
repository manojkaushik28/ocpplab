/** Minimal controlled DOM; never browser/layout/AX proof. */
import {ControlledNode,ControlledDocument} from '../ocpp201_device_journal_ui/dom';
export class Node extends ControlledNode{
 value='';checked=false;type='';required=false;maxLength=0;dataset:Record<string,string>={};
 constructor(tag:string,doc:Document){super(tag,doc as any);this.dataset=new Proxy(this.dataset,{set:(target,key,value)=>{if(typeof key!=='string')return false;target[key]=String(value);this.attributes.set('data-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),String(value));return true;}});}
 override setAttribute(key:string,value:string){super.setAttribute(key,value);if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=value;}
 override emit(event:string,target:ControlledNode=this){for(const fn of this.listeners.get(event)??[])fn({target,currentTarget:this,preventDefault(){}});}
 override set innerHTML(value:string){this.replaceChildren();const stack:ControlledNode[]=[this],voids=new Set(['input','br','hr','img','meta','link']);for(const token of value.matchAll(/<\/?([a-z0-9]+)\b([^>]*)>|([^<]+)/gi)){if(token[3]){const text=this.ownerDocument.createElement('text');text.textContent=token[3];stack.at(-1)!.append(text);continue;}if(token[0].startsWith('</')){if(stack.length>1)stack.pop();continue;}const node=this.ownerDocument.createElement(token[1]);for(const attr of token[2].matchAll(/([a-z0-9_-]+)(?:="([^"]*)")?/gi))node.setAttribute(attr[1],attr[2]??'');stack.at(-1)!.append(node);if(!voids.has(token[1]))stack.push(node);}}
 override get innerHTML(){return '';}
}
export class Document extends ControlledDocument{
 listeners=new Map<string,Function[]>();visibilityState='visible';
 constructor(){super(Node as any);const win=this.defaultView as any;win.MutationObserver=class{observe(){}disconnect(){}};win.performance={now:()=>performance.now()};win.setTimeout=setTimeout;win.clearTimeout=clearTimeout;}
 override createElement(tag:string){const value=new Node(tag,this);this.created.push(value);return value;}
 createTextNode(text:string){const value=this.createElement('text');value.textContent=text;return value;}
 addEventListener(event:string,fn:Function,options?:any){const values=this.listeners.get(event)??[];values.push(fn);this.listeners.set(event,values);options?.signal?.addEventListener('abort',()=>this.listeners.set(event,(this.listeners.get(event)??[]).filter(f=>f!==fn)),{once:true});}
}
export function fixtureDOM(html:string){const document=new Document(),root=document.createElement('main');root.innerHTML=html;return {document,root,node:(key:string)=>root.querySelector<Node>('[data-dw-'+key+']')!};}
