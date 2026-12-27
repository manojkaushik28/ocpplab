// Terminal text is deliberately inert. JSON remains the machine-compatible default.
export type OutputMode='json'|'human';
function text(value:unknown):string{
 return String(value).replace(/evlab_[0-9a-f]{64}/gi,'[credential redacted]')
  .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ');
}
const sensitive=/^(token|access_token|refresh_token|id_token|authorization|cookie|password|secret|codeVerifier)$/i;
export function safeOutput(value:unknown,depth=0):unknown{
 if(depth>32)return '[nested value omitted]';
 if(typeof value==='string')return value.replace(/evlab_[0-9a-f]{64}/gi,'[credential redacted]');
 if(Array.isArray(value))return value.map(v=>safeOutput(v,depth+1));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,sensitive.test(key)?'[redacted]':safeOutput(item,depth+1)]));
 return value;
}
function lines(value:any,prefix:string,depth:number):string[]{
 if(value===null||typeof value!=='object')return [prefix+text(value)];
 if(depth>12)return [prefix+'[Nested result: use --output json for the complete structure]'];
 const rows:string[]=[];
 if(Array.isArray(value)){
  if(!value.length)return [prefix+'(none)'];
  if(value.every(item=>item===null||typeof item!=='object'))return value.map(item=>prefix+'- '+text(item));
  for(let i=0;i<value.length;i++){rows.push(prefix+'['+(i+1)+']');rows.push(...lines(value[i],prefix+'  ',depth+1));}
 }else for(const [key,item]of Object.entries(value)){
  if(item!==null&&typeof item==='object'){rows.push(prefix+text(key)+':');rows.push(...lines(item,prefix+'  ',depth+1));}
  else rows.push(prefix+text(key)+': '+text(item));
 }
 return rows;
}
function itemTable(value:any):string[]{
 if(!Array.isArray(value?.items)||!value.items.length||!value.items.every((item:any)=>item&&typeof item==='object'&&!Array.isArray(item)))return [];
 const names=['id','identity','name','state','status','gate','action','direction'];
 const columns=names.filter(name=>value.items.some((item:any)=>item[name]!==undefined));
 if(!columns.length)return [];
 const cell=(value:unknown)=>{const rendered=text(value===undefined?'—':value);return rendered.length>42?rendered.slice(0,41)+'…':rendered;};
 const rows:string[][]=[columns,...value.items.slice(0,20).map((item:any)=>columns.map(name=>cell(item[name])))];
 const widths=columns.map((_:string,index:number)=>Math.max(...rows.map(row=>row[index].length)));
 return ['Items (summary; full details below)',...rows.map((row,index)=>row.map((cell,index)=>cell.padEnd(widths[index])).join(' | ')),...(value.items.length>20?['[First 20 items shown in summary]']:[]),''];
}
export function humanOutput(value:unknown):string{
 const safe=safeOutput(value) as any;
 const important=['id','state','verdict','gate','cleanup','evidenceState','captureIntegrity','verification','assertionCoverage','captureGaps','unrecordedChecks'];
 const summary=safe&&typeof safe==='object'&&!Array.isArray(safe)&&('gate' in safe||'verification' in safe)?lines(Object.fromEntries(important.filter(key=>safe[key]!==undefined).map(key=>[key,safe[key]])),'',0):[];
 const result=[...(summary.length?['Result qualification',...summary,'','Details']:[]),...itemTable(safe),...lines(safe,'',0)];
 const budget=1000;
 return result.length>budget?result.slice(0,budget).join('\n')+'\n[Display truncated; use --output json for the full result.]':result.join('\n');
}
export function writeResult(value:unknown,mode:OutputMode,error=false):void{
 const safe=safeOutput(value),rendered=mode==='human'?humanOutput(safe):JSON.stringify(safe);
 if(error)console.error(rendered);else console.log(rendered);
}
