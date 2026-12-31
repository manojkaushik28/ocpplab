import {escapeHtml as e} from '../website/src/bridge.js';
import {api} from './context.js';
type Request=(path:string,init?:RequestInit)=>Promise<any>;
type Field={name:string;type:string;required:boolean;choices?:string[];maxLength?:number;format?:string;example:any};
type Action={action:string;reference:any;fields:Field[];example:any[]};
let catalog:any;
const title='<div class="console-page-heading"><div><h1>Offline playground</h1><p>Build and validate protocol input without connecting to a charger or CSMS.</p></div></div>';
export async function offlineScreen(request:Request):Promise<string>{
 catalog=null;
 try{catalog=await request(api+'/protocol/actions');}
 catch(error){return title+`<div class="alert bad" role="alert">${e(error instanceof Error?error.message:'Private schema forms are unavailable.')}</div><button class="button" id="retry-offline">Retry schema forms</button>`;}
 if(catalog.revision!=='local-offline-form@1' || !catalog.items?.length)return title+'<div class="empty-state">No compatible private action forms are available.</div>';
 return title+`<div class="alert console-alert">Offline schema check only · ${catalog.items.length} request schemas · Runtime execution supports a separate ${catalog.executionActions.length}-action internal subset. Nothing here sends a protocol message.</div><section class="card"><div class="field"><label for="offline-action">Request action</label><select id="offline-action">${catalog.items.map((a:Action)=>`<option>${e(a.action)}</option>`).join('')}</select></div><p class="muted">Selecting an action loads its original synthetic example and replaces this draft. Drafts remain in memory.</p><details><summary>Baseline and source</summary><p>${e(catalog.baseline)} · ${e(catalog.revision)}</p><p id="offline-reference" class="mono" style="overflow-wrap:anywhere"></p></details><h2 style="font-size:18px;margin-top:24px">Request fields</h2><div id="offline-fields"></div><button class="button" id="fields-to-json">Update JSON from fields</button><h2 style="font-size:18px;margin-top:24px">Full envelope</h2><label for="offline-json">Protocol frame JSON</label><textarea id="offline-json" spellcheck="false" aria-describedby="offline-hint" style="min-height:240px"></textarea><p id="offline-hint" class="hint">Edit a CALL, or a response with its original action selected above. JSON and fields update only through the explicit buttons. No target or Send action is available.</p><div class="actions"><button class="button" id="json-to-fields">Load CALL JSON into fields</button><button class="button primary" id="validate-offline">Validate JSON offline</button></div><div id="offline-result" tabindex="-1" role="status" aria-live="polite" style="margin-top:16px;overflow-wrap:anywhere"></div><details style="margin-top:24px"><summary>Save or reload a synthetic example</summary><p>Use synthetic values only. Downloaded examples contain your unredacted input. They are reusable input files, not captured evidence or a passing test result.</p><div class="actions"><button class="button" id="save-offline">Download example</button><label for="import-offline">Reload example file (JSON, up to 64 KiB)</label><input id="import-offline" type="file" accept="application/json,.json"></div></details></section>`;
}
export function bindOffline(request:Request,retry:()=>Promise<void>):void{
 document.getElementById('retry-offline')?.addEventListener('click',()=>void retry());
 const selector=document.querySelector<HTMLSelectElement>('#offline-action');if(!selector || !catalog)return;
 const editor=document.querySelector<HTMLTextAreaElement>('#offline-json')!,result=document.getElementById('offline-result')!;
 let revision=0,busy=false;
 const action=():Action=>catalog.items.find((a:Action)=>a.action===selector.value);
 const clearErrors=()=>document.querySelectorAll('#offline-fields [aria-invalid="true"], #offline-json[aria-invalid="true"]').forEach(el=>{
  el.removeAttribute('aria-invalid');
  el.removeAttribute('aria-errormessage');
 });
 const changed=()=>{revision++;clearErrors();result.className='';result.textContent='Draft changed. Validate again to obtain a current schema verdict.';};
 const message=(text:string,bad=false)=>{clearErrors();result.className=bad?'alert bad':'alert';result.textContent=text;if(bad)result.focus();};
 const diagnostics=(items:any[],json=false)=>{
  clearErrors();
  result.className='alert bad';result.innerHTML='<strong>Input needs attention</strong><ul>'+items.slice(0,32).map((d,index)=>{
   const top=String(d.field || '$').replace(/^\$\.?/,'').split(/[.\[]/)[0],field=action().fields.find(f=>f.name===top),id=!json && field?'offline-field-'+field.name:'offline-json';
   return `<li><a id="offline-error-${index}" href="#${e(id)}" data-offline-field="${e(id)}">${e(d.field || '$')}: ${e(d.message || 'Check this value.')}</a></li>`;
  }).join('')+'</ul>';result.focus();
  result.querySelectorAll<HTMLAnchorElement>('a[data-offline-field]').forEach(link=>link.addEventListener('click',event=>{
   event.preventDefault();
   const field=document.getElementById(link.dataset.offlineField!);
   if(!field)return;
   const disclosure=field.closest('details');
   if(disclosure)disclosure.open=true;
   field.setAttribute('aria-invalid','true');
   field.setAttribute('aria-errormessage',link.id);
   field.focus();
  }));
 };
 const control=(f:Field,value:any):string=>{
  const id='offline-field-'+f.name,attrs=`id="${e(id)}" data-offline-name="${e(f.name)}" aria-describedby="${e(id)}-hint"`;
  if(f.choices)return `<select ${attrs}>${f.choices.map(c=>`<option ${value===c?'selected':''}>${e(c)}</option>`).join('')}</select>`;
  if(f.type==='boolean')return `<select ${attrs}><option value="false" ${value===false?'selected':''}>false</option><option value="true" ${value===true?'selected':''}>true</option></select>`;
  if(['array','object'].includes(f.type))return `<textarea ${attrs} spellcheck="false">${e(JSON.stringify(value ?? f.example,null,2))}</textarea>`;
  return `<input ${attrs} type="${['integer','number'].includes(f.type)?'number':'text'}" ${f.type==='integer'?'step="1"':f.type==='number'?'step="any"':''} ${f.maxLength?'maxlength="'+f.maxLength+'"':''} value="${e(value ?? '')}">`;
 };
 const render=(payload:Record<string,any>)=>{
  const fieldMarkup=(f:Field)=>`<div class="field">${!f.required?`<label><input type="checkbox" data-offline-include="${e(f.name)}" ${Object.hasOwn(payload,f.name)?'checked':''}> Include optional ${e(f.name)}</label>`:''}<label for="offline-field-${e(f.name)}">${e(f.name)}${f.required?' · Required':''}</label>${control(f,payload[f.name])}<p class="hint" id="offline-field-${e(f.name)}-hint">${e(f.type)}${f.format?' · '+e(f.format):''}${f.maxLength?' · Up to '+f.maxLength+' characters':''}${['object','array'].includes(f.type)?' · Nested JSON; pinned validation identifies nested field paths.':''}</p></div>`;
  const required=action().fields.filter(f=>f.required),optional=action().fields.filter(f=>!f.required);
  document.getElementById('offline-fields')!.innerHTML=action().fields.length?required.map(fieldMarkup).join('')+(optional.length?'<details style="margin:16px 0"><summary>Optional fields ('+optional.length+')</summary>'+optional.map(fieldMarkup).join('')+'</details>':''):'<p class="empty-state">This action has no request fields. Its payload is an empty object.</p>';
  document.querySelectorAll<HTMLInputElement>('[data-offline-include]').forEach(box=>{const sync=()=>{(document.getElementById('offline-field-'+box.dataset.offlineInclude) as HTMLInputElement).disabled=!box.checked;};sync();box.addEventListener('change',sync);});
  document.getElementById('offline-reference')!.textContent=action().reference.schemaPath+' · SHA-256 '+action().reference.schemaSha256;
 };
 const load=()=>{editor.value=JSON.stringify(action().example,null,2);render(action().example[3]);changed();message('Original synthetic example loaded. It has not been executed.');};
 const parse=()=>{if(new TextEncoder().encode(editor.value).length>65536)throw new Error('Keep the frame within 64 KiB.');return JSON.parse(editor.value);};
 const callPayload=(frame:any,a:Action):Record<string,any>=>{
  let count=0;const bound=(v:any,depth=0):void=>{if(depth>16 || ++count>4096)throw new Error('Keep example nesting and item counts within the local envelope limits.');if(v && typeof v==='object')for(const x of Object.values(v))bound(x,depth+1);};bound(frame);
  if(!Array.isArray(frame) || frame.length!==4 || frame[0]!==2 || typeof frame[1]!=='string' || frame[1].length<1 || frame[1].length>36 || frame[2]!==a.action || !frame[3] || Array.isArray(frame[3]) || typeof frame[3]!=='object')throw new Error('Use a CALL matching the selected request action to load fields or save an example.');
  if(Object.keys(frame[3]).some(k=>!a.fields.some(f=>f.name===k)))throw new Error('This CALL contains unsupported fields. Keep editing in JSON; fields were not replaced.');
  return frame[3];
 };
 selector.addEventListener('change',load);editor.addEventListener('input',changed);document.getElementById('offline-fields')!.addEventListener('input',changed);document.getElementById('offline-fields')!.addEventListener('change',changed);
 document.getElementById('fields-to-json')!.addEventListener('click',()=>{
  try{
   const payload:Record<string,any>={},errors:any[]=[];
   for(const f of action().fields){if(!f.required && !document.querySelector<HTMLInputElement>('[data-offline-include="'+f.name+'"]')!.checked)continue;
    const field=document.getElementById('offline-field-'+f.name) as HTMLInputElement;
    if(field.value===''){errors.push({field:f.name,message:f.required?'This field is required.':'Provide a value or exclude this optional field.'});continue;}
    try{
     const value=['object','array','boolean','integer','number'].includes(f.type)?JSON.parse(field.value):field.value;
     if(f.type==='array' && !Array.isArray(value) || f.type==='object' && (!value || Array.isArray(value) || typeof value!=='object'))throw new Error();
     if(['integer','number'].includes(f.type) && (typeof value!=='number' || !Number.isFinite(value) || f.type==='integer' && !Number.isInteger(value)))throw new Error();
     payload[f.name]=value;
    }
    catch{errors.push({field:f.name,message:'Use valid '+f.type+' input.'});}
   }
   if(errors.length){diagnostics(errors);return;}
   editor.value=JSON.stringify([2,'synthetic-001',action().action,payload],null,2);changed();message('JSON updated from fields. Validate it before relying on its schema.');
  }catch{message('The fields could not be converted. Your JSON draft was retained.',true);}
 });
 document.getElementById('json-to-fields')!.addEventListener('click',()=>{try{const payload=callPayload(parse(),action());for(const f of action().fields)if(Object.hasOwn(payload,f.name) && (f.choices && !f.choices.includes(payload[f.name]) || (['array','object'].includes(f.type)?f.type==='array'?!Array.isArray(payload[f.name]):!payload[f.name] || Array.isArray(payload[f.name]) || typeof payload[f.name]!=='object':f.type==='integer'?!Number.isInteger(payload[f.name]):typeof payload[f.name]!==f.type)))throw new Error('A field has an incompatible type. Keep editing JSON; fields were not replaced.');render(payload);changed();message('Fields loaded from this CALL. JSON was retained.');}catch(error){message(error instanceof Error?error.message:'Use valid JSON.',true);}});
 document.getElementById('validate-offline')!.addEventListener('click',async()=>{
  if(busy)return;
  const button=document.getElementById('validate-offline')!,at=revision;
  try{
   const frame=parse();
   if(Array.isArray(frame) && frame[0]===2 && frame[2]!==action().action)throw new Error('Select the matching request action before validating this CALL.');
   if(Array.isArray(frame) && frame[0]===2 && frame[2]===action().action && frame[3] && typeof frame[3]==='object' && !Array.isArray(frame[3])){const missing=action().fields.filter(f=>f.required && !Object.hasOwn(frame[3],f.name));if(missing.length){diagnostics(missing.map(f=>({field:f.name,message:'This field is required.'})),true);return;}}
   busy=true;button.setAttribute('aria-disabled','true');message('Checking the pinned schema locally…');
   const value=await request(api+'/protocol/validate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({frame,action:action().action})});
   if(at!==revision){message('Draft changed during validation. Validate the current draft again.');return;}
   if(!value.valid){diagnostics(value.diagnostics || [{field:'$',message:'The frame does not match its supported envelope/schema.'}],true);return;}
   message(value.validationReference?.kind==='rpc-error-envelope'?'CALLERROR envelope is valid. No action payload schema or behavior was qualified.':'Envelope and pinned payload schema are valid. Offline only; no protocol message was sent and no behavior was qualified.');
  }catch(error){if(at===revision)message((error instanceof Error?error.message:'Validation unavailable.')+' Draft retained; retry explicitly.',true);}
  finally{busy=false;button.removeAttribute('aria-disabled');}
 });
 document.getElementById('save-offline')!.addEventListener('click',()=>{try{const frame=parse();callPayload(frame,action());const value={revision:'local-synthetic-example@1',baseline:catalog.baseline,formRevision:catalog.revision,source:'UserAuthoredSynthetic',action:action().action,frame};const text=JSON.stringify(value,null,2);if(new TextEncoder().encode(text).length>65536)throw new Error('Keep the complete example file within 64 KiB.');const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));try{const a=document.createElement('a');a.href=url;a.download='synthetic-'+action().action+'.json';a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}message('Example download requested. It contains your unredacted synthetic input.');}catch(error){message(error instanceof Error?error.message:'Example unavailable.',true);}});
 document.getElementById('import-offline')!.addEventListener('change',async event=>{
  const input=event.target as HTMLInputElement,file=input.files?.[0];if(!file)return;
  const at=revision;
  try{if(file.size>65536)throw new Error('Example files must be at most 64 KiB.');const value=JSON.parse(await file.text());if(at!==revision)throw new Error('The draft changed during import. Reload the file explicitly.');const a=catalog.items.find((a:Action)=>a.action===value.action);if(value.revision!=='local-synthetic-example@1' || value.formRevision!==catalog.revision || value.baseline!==catalog.baseline || value.source!=='UserAuthoredSynthetic' || !a || Object.keys(value).some(k=>!['revision','formRevision','baseline','source','action','frame'].includes(k)))throw new Error('Use a compatible synthetic example for this pinned baseline.');const payload=callPayload(value.frame,a);selector.value=a.action;editor.value=JSON.stringify(value.frame,null,2);render(payload);changed();message('Synthetic example reloaded. It has not been validated or executed.');}
  catch(error){message(error instanceof Error?error.message:'Example import failed; draft retained.',true);}finally{input.value='';}
 });
 load();
}
