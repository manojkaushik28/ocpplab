/** Controlled DOM for actual session handlers; no browser/layout/AX claim. */
const decode=(s:string)=>s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
export class Node{
 children:Node[]=[];parent:Node|null=null;attrs=new Map<string,string>();listeners=new Map<string,Function[]>();value='';initialValue='';disabled=false;hidden=false;open=false;connected=true;private text='';dataset:Record<string,string>={};
 constructor(readonly tag:string,readonly owner:DOM){this.dataset=new Proxy(this.dataset,{set:(target,key,value)=>{if(typeof key!=='string')return false;target[key]=String(value);this.attrs.set('data-'+key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),String(value));return true;}});}
 get id(){return this.attrs.get('id')||'';}set id(v:string){this.setAttribute('id',v);}
 get elements(){return{namedItem:(name:string)=>this.querySelector('[name="'+name+'"]')};}
 get type(){return this.attrs.get('type')||'';}set type(v:string){this.setAttribute('type',v);}
 set className(v:string){this.setAttribute('class',v);}get className(){return this.attrs.get('class')||'';}
 get isConnected():boolean{return this.parent?this.parent.isConnected:this.connected;}
 setAttribute(k:string,v:string){this.attrs.set(k,String(v));if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;if(k==='value')this.value=this.initialValue=decode(v);if(k==='disabled')this.disabled=true;if(k==='hidden')this.hidden=true;}
 getAttribute(k:string){return this.attrs.get(k)??null;}hasAttribute(k:string){return this.attrs.has(k);}removeAttribute(k:string){this.attrs.delete(k);}
 replaceChildren(...nodes:Node[]){this.textContent='';for(const n of nodes)this.append(n);}
 append(n:Node){n.parent=this;this.children.push(n);}after(n:Node){if(this.parent){n.parent=this.parent;this.parent.children.splice(this.parent.children.indexOf(this)+1,0,n);}}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null;this.connected=false;}
 contains(n:Node):boolean{for(let p:Node|null=n;p;p=p.parent)if(p===this)return true;return false;}
 set textContent(v:string){this.children.forEach(c=>{c.parent=null;c.connected=false;});this.children=[];this.text=String(v);}get textContent():string{return this.text+this.children.map(c=>c.textContent).join('');}
 set innerHTML(html:string){this.textContent='';const stack:Node[]=[this];for(const m of html.matchAll(/<!--[^]*?-->|<\/?([a-z0-9]+)\b([^>]*)>|([^<]+)/gi)){
  if(m[0].startsWith('<!--'))continue;if(m[3]){const n=new Node('text',this.owner);n.text=decode(m[3]);stack.at(-1)!.append(n);continue;}
  if(m[0].startsWith('</')){if(stack.length>1)stack.pop();continue;}const n=this.owner.createElement(m[1]);for(const a of m[2].matchAll(/([a-z0-9_-]+)(?:="([^"]*)")?/gi))n.setAttribute(a[1],decode(a[2]??''));stack.at(-1)!.append(n);if(!['input','br','hr','img'].includes(n.tag))stack.push(n);
 }for(const n of this.querySelectorAll('select')){const opts=n.querySelectorAll('option'),first=opts.find(o=>o.hasAttribute('selected'))||opts[0];n.value=n.initialValue=first?.getAttribute('value')??first?.textContent??'';}}
 get innerHTML(){return this.textContent;}
 matches(selector:string):boolean{return selector.split(',').some(s=>{s=s.trim().replace(/\[([^=\]]+)=([^"\]\s]+)\]/g,'[$1="$2"]');if(s.startsWith('#'))return this.id===s.slice(1);if(s.startsWith('.'))return this.className.split(' ').includes(s.slice(1));const m=/^([a-z]+)?(?:\[([^\]=]+)(?:="([^"]*)")?\])?$/.exec(s);return!!m&&(!m[1]||m[1]===this.tag)&&(!m[2]||this.hasAttribute(m[2])&&(m[3]===undefined||this.getAttribute(m[2])===m[3]));});}
 closest(selector:string):Node|null{for(let p:Node|null=this;p;p=p.parent)if(p.matches(selector))return p;return null;}
 querySelector(selector:string):Node|null{return this.querySelectorAll(selector)[0]||null;}
 querySelectorAll(selector:string):Node[]{return this.children.flatMap(c=>[...(c.matches(selector)?[c]:[]),...c.querySelectorAll(selector)]);}
 addEventListener(name:string,fn:Function,opts?:any){const list=this.listeners.get(name)||[];list.push(fn);this.listeners.set(name,list);opts?.signal?.addEventListener('abort',()=>this.listeners.set(name,(this.listeners.get(name)||[]).filter(v=>v!==fn)),{once:true});}
 dispatchEvent(event:any){if(!event.target)try{Object.defineProperty(event,'target',{value:this});}catch{};const handler=(this as any)['on'+event.type];if(typeof handler==='function')handler(event);for(const fn of this.listeners.get(event.type)||[])fn(event);if(event.bubbles&&this.parent)this.parent.dispatchEvent(event);return!event.defaultPrevented;}
 emit(type:string){this.dispatchEvent({type,target:this,bubbles:true,preventDefault(){}});}
 click(){if(this.disabled||this.closest('fieldset')?.disabled)return;this.emit('click');}
 focus(){if(!this.disabled&&!this.closest('fieldset')?.disabled)this.owner.activeElement=this;}
 reset(){for(const n of this.querySelectorAll('input,select'))n.value=n.initialValue;}
 reportValidity(){const bad=this.querySelectorAll('input').find(n=>n.hasAttribute('required')&&!n.value);if(bad){bad.emit('invalid');bad.focus();return false;}return true;}
}
export class Select extends Node{get options(){return this.querySelectorAll('option');}get selectedOptions(){return this.options.filter(option=>option.value===this.value);}add(option:Node){this.append(option);}}
export class DOM{
 root=new Node('main',this);body=this.root;activeElement:Node|null=null;
 getElementById(id:string){return this.root.querySelector('#'+id);}querySelector(s:string){return this.root.querySelector(s);}querySelectorAll(s:string){return this.root.querySelectorAll(s);}createElement(tag:string){return tag==='select'?new Select(tag,this):new Node(tag,this);}
 install(html:string){this.root.innerHTML=html;Object.defineProperty(globalThis,'document',{value:this,configurable:true});return this;}
 get(id:string){const n=this.getElementById(id);if(!n)throw Error('MISSING_CONTROL:'+id);return n;}
 edit(id:string,value:string){this.get(id).value=value;this.get(id).emit('input');}
}
