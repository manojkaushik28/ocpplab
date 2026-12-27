import {createHash} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
export const REDACTION_REVISION='local-redaction@2';
const sensitive=(key:string)=>{const name=key.replace(/[_ -]/g,'').toLowerCase();return !['idtaginfo','idtokeninfo'].includes(name) && /idtag|authorization|credentials|username|password|secret|token|iccid|imsi|serial|privatekey|apikey|accesskey|cookie|sessionid|emaid|licenseplate|email|certificate|vin/i.test(name);};
export class EvidenceRedactor{
 private values=new Map<string,string>();private labels=new Set<string>();private bytes=0;private counter=0;private namespace:string;private cleanupMode=false;
 constructor(scope:string){this.namespace=createHash('sha256').update(scope).digest('hex').slice(0,12);}
 private alias(value:string):string{
  if(!value)return '[REDACTED]';
  const found=this.values.get(value);if(found)return found;
  if(this.values.size>=(this.cleanupMode?256:240) || this.bytes+Buffer.byteLength(value)>(this.cleanupMode?65536:49152))throw new ControlError(503,'REDACTION_CAPACITY_EXCEEDED','Evidence redaction capacity was exceeded; no payload was stored.');
  let label='[REDACTED:'+this.namespace+':'+(++this.counter)+']';if(label===value)label='[REDACTED:'+this.namespace+':'+(++this.counter)+']';this.values.set(value,label);this.labels.add(label);this.bytes+=Buffer.byteLength(value);return label;
 }
 private learn(value:any,depth=0,budget={n:0},privateValue=false):void{
  if(depth>32 || ++budget.n>20000)throw new ControlError(503,'REDACTION_CAPACITY_EXCEEDED','Evidence structure exceeds the redaction bound.');
  if(privateValue && (typeof value==='string' || typeof value==='number')){
   const raw=String(value);if(raw){this.alias(raw);const bearer=/^(?:Bearer|Basic)\s+(.+)$/i.exec(raw);if(bearer)this.alias(bearer[1]);}
  }
  if(Array.isArray(value)){for(const item of value)this.learn(item,depth+1,budget,privateValue);return;}
  if(value && typeof value==='object')for(const key of Object.keys(value))this.learn(value[key],depth+1,budget,privateValue || sensitive(key));
 }
 private chunks(value:string,clean:(text:string)=>string):string{
  const pattern=new RegExp('(\\[REDACTED:'+this.namespace+':\\d+\\])','g');
  return value.split(pattern).map(part=>this.labels.has(part)?part:clean(part)).join('');
 }
 text(value:string):string{
  let result=value;
  for(const [secret,label]of this.values){
   if(secret.length>=4)result=this.chunks(result,part=>part.split(secret).join(label));
   else {const escaped=secret.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const token=new RegExp('(^|[^A-Za-z0-9])'+escaped+'(?=$|[^A-Za-z0-9])','g');result=this.chunks(result,part=>part.replace(token,'$1'+label));}
  }
  if(/-----BEGIN [A-Z0-9 ]{1,64}-----/i.test(result))return '[REDACTED MATERIAL]';
  result=this.chunks(result,part=>part.replace(/-----BEGIN [A-Z0-9 ]{1,64}-----/g,'[REDACTED MATERIAL]')
   .replace(/\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+\/=:-]+/gi,'[REDACTED AUTHORIZATION]')
   .replace(/\b(?:evlab_[a-f0-9]{64}|sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g,'[REDACTED CREDENTIAL]')
   .replace(/\b(password|secret|token|api[_ -]?key|client[_ -]?secret)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,'$1=[REDACTED]')
   .replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+:[^\s/@]+@/gi,'$1[REDACTED]@')
   .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[REDACTED EMAIL]'));
  return result;
 }
 identifier(value:string,cleanup=false):string{const before=this.cleanupMode;this.cleanupMode=cleanup;try{return this.alias(value);}finally{this.cleanupMode=before;}}
 clean(value:any,cleanup=false):any{
  const before=this.cleanupMode;this.cleanupMode=cleanup;const size=this.values.size,bytes=this.bytes,counter=this.counter;
  try{this.learn(value);
  const copy=(item:any,depth=0):any=>{
   if(depth>32)throw new ControlError(503,'REDACTION_CAPACITY_EXCEEDED','Evidence structure exceeds the redaction bound.');
   if(typeof item==='string')return this.text(item);
   if(Array.isArray(item))return item.map(v=>copy(v,depth+1));
   if(item && typeof item==='object'){
    const result:Record<string,any>=Object.create(null);
    for(const key of Object.keys(item)){
     const raw=item[key];const outputKey=this.text(key);
     result[outputKey]=sensitive(key)?(typeof raw==='string' || typeof raw==='number'?this.alias(String(raw)):'[REDACTED]'):copy(raw,depth+1);
    }
    return result;
   }
   return item;
  };
  return copy(value);
  }catch(error){let index=0;for(const [key,label]of this.values)if(index++>=size){this.values.delete(key);this.labels.delete(label);}this.bytes=bytes;this.counter=counter;throw error;}finally{this.cleanupMode=before;}
 }
}
// Error paths may contain attacker-supplied property names. Only schema-owned
// names and bounded array indices are safe to reflect in diagnostics.
export function schemaField(property:string,schema:any):string{
 const names=new Set<string>();let budget=0;
 const visit=(node:any,depth=0)=>{
  if(!node || typeof node!=='object' || depth>32 || ++budget>10000)return;
  if(node.properties)for(const key of Object.keys(node.properties))names.add(key);
  for(const key of Object.keys(node)){const value=node[key];if(Array.isArray(value))for(const item of value)visit(item,depth+1);else if(value && typeof value==='object')visit(value,depth+1);}
 };
 visit(schema);
 const field=property.replace(/^instance\.?/,'');
 const parts=field.match(/[^.[\]]+/g) || [];
 return parts.every(p=>/^\d{1,6}$/.test(p) || names.has(p)) && /^[A-Za-z0-9_.\[\]]*$/.test(field)?field || '$':'$';
}
