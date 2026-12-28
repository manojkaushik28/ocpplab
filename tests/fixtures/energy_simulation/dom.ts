/** Controlled DOM ports for real component handlers; not browser/a11y acceptance. */
class Element{
 tag:string;owner:Map<string,Element>;local=new Map<string,Element>();children:Element[]=[];parent:Element|null=null;dataset:Record<string,string>={};value='';textContent='';disabled=false;hidden=false;tabIndex=0;focused=false;markup='';events=new Map<string,Function[]>();
 constructor(tag='div',owner=new Map<string,Element>()){this.tag=tag;this.owner=owner;}
 set innerHTML(html:string){if(this.parent===null)this.owner.clear();this.local.clear();this.markup=html;const pattern=/<([a-z]+)\b([^>]*)>/g;let m:RegExpExecArray|null;
  while((m=pattern.exec(html))){const attrs=m[2],energy=/data-energy="([^"]+)"/.exec(attrs),ev=/data-ev="([^"]+)"/.exec(attrs),remove=/data-remove\b/.test(attrs);if(!energy&&!ev&&!remove)continue;
   const e=new Element(m[1],this.owner);e.parent=this;e.value=decode(/value="([^"]*)"/.exec(attrs)?.[1]||'');if(energy)this.owner.set(energy[1],e);if(ev)this.local.set(ev[1],e);if(remove)this.local.set('remove',e);
   if(m[1]==='select'){const start=pattern.lastIndex,end=html.indexOf('</select>',start),body=html.slice(start,end),options=[...body.matchAll(/<option\s+value="([^"]+)"([^>]*)>/g)];e.value=decode((options.find(v=>v[2].includes('selected'))||options[0])?.[1]||'');}
  }
 }
 get innerHTML(){return this.markup;}
 setAttribute(_name:string,_value:string){}
 addEventListener(name:string,fn:Function){const a=this.events.get(name)||[];a.push(fn);this.events.set(name,a);}
 trigger(name:string){for(const f of this.events.get(name)||[])f({currentTarget:this,preventDefault(){}});}
 append(child:Element){child.parent=this;child.owner=this.owner;this.children.push(child);}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(v=>v!==this);}
 replaceChildren(){this.children=[];this.markup='';}
 focus(){this.focused=true;}
 querySelector(selector:string):any{const energy=/^\[data-energy="([^"]+)"\]$/.exec(selector);if(energy)return this.owner.get(energy[1]);const ev=/^\[data-ev="([^"]+)"\]$/.exec(selector);if(ev)return this.local.get(ev[1]);if(selector==='[data-remove]')return this.local.get('remove');if(selector==='input')return this.children[0]?.local.values().next().value;return null;}
 querySelectorAll(selector:string):any[]{if(selector==='[data-ev="true"]')return this.children.filter(c=>c.dataset.ev==='true');if(selector==='[data-ev="id"]')return this.children.map(c=>c.local.get('id')).filter(Boolean);if(selector==='input,button,select')return[...this.owner.values()].filter(e=>['input','button','select'].includes(e.tag));return[];}
}
const decode=(s:string)=>s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
export function controlledDOM(){const descriptor=Object.getOwnPropertyDescriptor(globalThis,'document'),root=new Element(),document={createElement:(tag:string)=>new Element(tag)};Object.defineProperty(globalThis,'document',{value:document,configurable:true});return{root:root as unknown as HTMLElement,get:(name:string)=>root.owner.get(name)!,restore(){if(descriptor)Object.defineProperty(globalThis,'document',descriptor);else Reflect.deleteProperty(globalThis,'document');}};}
