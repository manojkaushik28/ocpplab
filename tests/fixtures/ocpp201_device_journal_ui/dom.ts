/** Minimal controlled DOM semantics, not browser/AX/layout/keyboard proof. */
export class ControlledDocument{
 activeElement:ControlledNode|null=null;defaultView:ControlledNode;created:ControlledNode[]=[];
 constructor(readonly ElementClass:typeof ControlledNode=ControlledNode){this.defaultView=new ControlledNode('window',this);this.defaultView.Element=ElementClass;}
 createElement(tag:string){const n=new this.ElementClass(tag,this);this.created.push(n);return n;}
}
export class ControlledNode{
 parentElement:ControlledNode|null=null;children:ControlledNode[]=[];attributes=new Map<string,string>();listeners=new Map<string,Function[]>();style:any={};hidden=false;disabled=false;open=false;tabIndex=0;connected=true;private ownText='';replacements=0;Element?:typeof ControlledNode;focusHook:(()=>void)|null=null;
 constructor(readonly localName:string,readonly ownerDocument:ControlledDocument){}
 get tagName(){return this.localName.toUpperCase();}
 get isConnected(){return this.parentElement?this.parentElement.isConnected:this.connected;}
 set isConnected(v:boolean){this.connected=v;}
 get textContent():string{return this.ownText+this.children.map(c=>c.textContent).join('');}
 set textContent(v:string){for(const c of this.children)c.parentElement=null;this.children=[];this.ownText=String(v);}
 set innerHTML(v:string){throw Error('CONTROLLED_INNER_HTML_FORBIDDEN');}get innerHTML(){return '';}
 setAttribute(k:string,v:string){this.attributes.set(k,String(v));if(k==='tabindex')this.tabIndex=Number(v);}
 getAttribute(k:string){return this.attributes.get(k)??null;}hasAttribute(k:string){return this.attributes.has(k);}
 append(...items:ControlledNode[]){for(const n of items){if(n.parentElement)n.parentElement.children=n.parentElement.children.filter(x=>x!==n);n.parentElement=this;this.children.push(n);}}
 replaceChildren(...items:ControlledNode[]){this.replacements++;this.textContent='';this.append(...items);}
 contains(n:any):boolean{for(let p=n;p;p=p.parentElement)if(p===this)return true;return false;}
 matches(selector:string){const m=/^([a-z]+)?(?:\[([^\]=]+)(?:="([^"]*)")?\])?$/.exec(selector);return !!m&&(!m[1]||m[1]===this.localName)&&(!m[2]||this.hasAttribute(m[2])&&(m[3]===undefined||this.getAttribute(m[2])===m[3]));}
 closest<T=ControlledNode>(selector:string):T|null{let p:ControlledNode|null=this;while(p){if(p.matches(selector))return p as T;p=p.parentElement;}return null;}
 querySelector<T=ControlledNode>(selector:string):T|null{for(const child of this.children){if(child.matches(selector))return child as T;const out=child.querySelector<T>(selector);if(out)return out;}return null;}
 querySelectorAll<T=ControlledNode>(selector:string):T[]{const out:T[]=[];for(const c of this.children){if(c.matches(selector))out.push(c as T);out.push(...c.querySelectorAll<T>(selector));}return out;}
 addEventListener(event:string,fn:Function,options?:any){const list=this.listeners.get(event)??[];list.push(fn);this.listeners.set(event,list);options?.signal?.addEventListener('abort',()=>this.listeners.set(event,(this.listeners.get(event)??[]).filter(f=>f!==fn)),{once:true});}
 emit(event:string,target:ControlledNode=this){for(const fn of this.listeners.get(event)??[])fn({target,currentTarget:this});}
 click(){if(this.disabled)return;let p:ControlledNode|null=this;while(p){p.emit('click',this);p=p.parentElement;}}
 focus(){this.focusHook?.();this.ownerDocument.activeElement=this;}
}
export function dom(realm:typeof ControlledNode=ControlledNode){const document=new ControlledDocument(realm),host=document.createElement('section');host.setAttribute('data-device-journal','ownedJournal');for(const kind of ['load','status','content']){const n=document.createElement(kind==='load'?'button':kind==='status'?'p':'section');n.setAttribute('data-dj-'+kind,'');host.append(n);}const node=(kind:string)=>host.querySelector<ControlledNode>('[data-dj-'+kind+']')!;(globalThis as any).Element=ControlledNode;return {document,host,node};}
