import {api,base} from './context.js';
import {escapeHtml as e} from '../website/src/bridge.js';
type Request=(path:string,options?:RequestInit)=>Promise<any>;
const root=()=>api.replace(/\/environments\/[^/]+$/,'');
const envUrl=(id:string,path='overview')=>base.replace(/\/e\/[^/]+$/,'/e/'+encodeURIComponent(id))+'/'+path;
let outcome:{message:string;path?:string;projectId?:string;focusId?:string}|undefined;

export async function environmentSwitcher(request:Request):Promise<void>{
 const inventory=await request(root()+'/environments');
 const current=api.split('/').pop();
 document.querySelectorAll('[data-environment-name]').forEach(host=>{
  host.innerHTML='<label class="sr-only" for="environment-switch">Environment</label><select id="environment-switch" aria-label="Environment">'+inventory.environments.filter((item:any)=>!item.archivedAt && !inventory.projects.find((p:any)=>p.id===item.projectId)?.archivedAt).map((item:any)=>`<option value="${e(item.id)}" ${item.id===current?'selected':''}>${e(item.projectName)} / ${e(item.name)}</option>`).join('')+'</select>';
  host.querySelector('select')!.addEventListener('change',event=>location.assign(envUrl((event.target as HTMLSelectElement).value)));
 });
}
export async function workspaceSettings(request:Request):Promise<string>{
 const data=await request(root()+'/environments');
 const forms=data.canManage?`<div class="grid2"><form data-create-scope="projects"><h3>Create project</h3><div class="field"><label for="new-project-name">Project name</label><input id="new-project-name" name="name" required minlength="2" maxlength="120"></div><button class="button" type="submit">Create project</button><p role="status"></p></form><form data-create-scope="environments"><h3>Create environment</h3><div class="field"><label for="new-environment-name">Environment name</label><input id="new-environment-name" name="name" required minlength="2" maxlength="120"></div><div class="field"><label for="new-environment-project">Project</label><select id="new-environment-project" name="projectId" required>${data.projects.filter((p:any)=>!p.archivedAt).map((p:any)=>`<option value="${e(p.id)}">${e(p.name)}</option>`).join('')}</select></div><button class="button" type="submit">Create environment</button><p role="status"></p></form></div>`:'<p>Workspace Administrators manage projects and environments.</p>';
 const rows=(kind:string,items:any[])=>`<h3>${kind==='projects'?'Projects':'Environments'}</h3><div class="table-scroll"><table><caption class="sr-only">Workspace ${kind}</caption><thead><tr><th scope="col">Name</th><th scope="col">Status</th><th scope="col">Revision</th><th scope="col">Actions</th></tr></thead><tbody>${items.map(item=>{
  const recovery=kind==='environments' && item.id===data.recoveryEnvironmentId;
  const children=kind==='projects' && !item.archivedAt && data.environments.some((env:any)=>env.projectId===item.id && !env.archivedAt);
  const inputId=`rename-${kind}-${item.id}`;
  return `<tr><th scope="row">${e(item.name)}${item.projectName?`<small>${e(item.projectName)}</small>`:''}</th><td>${item.archivedAt?'Archived':'Active'}${recovery?' · Recovery environment':''}</td><td>${item.revision}</td><td>${kind==='environments' && !item.archivedAt?`<a class="button small" href="${envUrl(item.id)}" aria-label="Open environment ${e(item.name)}">Open</a> `:''}${data.canManage?`<form data-edit-scope="${kind}" data-id="${e(item.id)}" data-revision="${item.revision}" data-archived="${Boolean(item.archivedAt)}"><label class="sr-only" for="${inputId}">New name for ${e(item.name)}</label><input id="${inputId}" name="name" value="${e(item.name)}" required minlength="2" maxlength="120"><div class="actions"><button class="button small" type="submit" aria-label="Rename ${e(item.name)}">Rename</button>${!recovery?`<button class="button small" type="button" data-toggle-scope ${children?'disabled aria-describedby="'+inputId+'-archive-hint"':''} aria-label="${item.archivedAt?'Restore':'Archive'} ${e(item.name)}">${item.archivedAt?'Restore':'Archive'}</button>`:''}</div>${children?`<small id="${inputId}-archive-hint">Archive this project's active environments first. The recovery environment stays available.</small>`:''}<p role="status" tabindex="-1"></p></form>`:''}</td></tr>`;
 }).join('')}</tbody></table></div>`;
 return `<section class="card" style="margin-top:24px" aria-labelledby="workspace-settings-title"><h2 id="workspace-settings-title">Projects and environments</h2><p>Each environment has separate stations, runs, suites and evidence. New environments start with an original model, internal target and charging suite. Archiving preserves records and disables scoped access; active work must finish first. Keep the local recovery environment available.</p><p id="workspace-feedback" role="status" aria-live="polite" tabindex="-1">${outcome?e(outcome.message):''}${outcome?.path?` <a href="${e(outcome.path)}">Open environment</a>`:''}</p>${forms}${rows('projects',data.projects)}${rows('environments',data.environments)}</section>`;
}
function lock(form:HTMLFormElement):()=>void{
 const controls=Array.from(form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button')).map(control=>({control,disabled:control.disabled}));
 controls.forEach(({control})=>{control.disabled=true;});form.setAttribute('aria-busy','true');
 return ()=>{controls.forEach(({control,disabled})=>{control.disabled=disabled;});form.removeAttribute('aria-busy');};
}
function failure(form:HTMLFormElement,error:unknown):void{
 const message=form.querySelector<HTMLElement>('[role="status"]')!;message.setAttribute('role','alert');message.tabIndex=-1;
 message.textContent=error instanceof Error?error.message:'Update unavailable. Try again.';
 const fields=(error as {fieldErrors?:Record<string,string>})?.fieldErrors || {};
 let first:HTMLElement|undefined;
 for(const [name,text] of Object.entries(fields)){
  const input=form.elements.namedItem(name);if(!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement))continue;
  const hint=document.createElement('small');hint.id=input.id+'-error';hint.textContent=text;hint.dataset.scopeError='true';input.after(hint);
  input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',hint.id);first ||= input;
 }
 (first || message).focus();
}
function pending(form:HTMLFormElement,text:string):void{
 outcome=undefined;document.querySelector('#workspace-feedback')?.replaceChildren();
 form.querySelectorAll('[data-scope-error]').forEach(el=>el.remove());
 form.querySelectorAll('[aria-invalid]').forEach(el=>{el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');});
 const message=form.querySelector<HTMLElement>('[role="status"],[role="alert"]')!;message.setAttribute('role','status');message.textContent=text;
}
export function bindWorkspaceSettings(request:Request,refresh:()=>Promise<void>):void{
 if(outcome){
  if(outcome.projectId){const select=document.querySelector<HTMLSelectElement>('#new-environment-project');if(select)select.value=outcome.projectId;}
  (outcome.focusId?document.getElementById(outcome.focusId):document.getElementById('workspace-feedback'))?.focus();
 }
 document.querySelectorAll<HTMLFormElement>('form[data-create-scope]').forEach(form=>{
  let key=crypto.randomUUID();
  form.addEventListener('input',()=>{key=crypto.randomUUID();});
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(form.getAttribute('aria-busy')==='true')return;
   const body=JSON.stringify(Object.fromEntries(new FormData(form).entries()));pending(form,'Creating…');const unlock=lock(form);
   try{
    const result=await request(root()+'/'+form.dataset.createScope,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body});
    outcome=form.dataset.createScope==='projects'?{message:`Project “${result.name}” created. Create an environment in this project.`,projectId:result.id,focusId:'new-environment-name'}:{message:`Environment “${result.name}” created.`,path:envUrl(result.id)};await refresh();
   }catch(error){unlock();failure(form,error);}
  });
 });
 document.querySelectorAll<HTMLFormElement>('form[data-edit-scope]').forEach(form=>{
  async function save(toggle:boolean){
   if(form.getAttribute('aria-busy')==='true')return;
   const body=JSON.stringify({revision:Number(form.dataset.revision),...(toggle?{archived:form.dataset.archived!=='true'}:{name:new FormData(form).get('name')})});pending(form,'Saving…');const unlock=lock(form);
   try{
    const result=await request(root()+'/'+form.dataset.editScope+'/'+encodeURIComponent(form.dataset.id!),{method:'PATCH',headers:{'Content-Type':'application/json'},body});
    outcome={message:`${form.dataset.editScope==='projects'?'Project':'Environment'} “${result.name}” ${toggle?(result.archivedAt?'archived. Existing records are retained.':'restored.'):'renamed.'}`};
    if(toggle && form.dataset.archived!=='true' && form.dataset.editScope==='environments' && form.dataset.id===api.split('/').pop())location.assign(envUrl('local','settings'));else await refresh();
   }catch(error){unlock();failure(form,error);}
  }
  form.addEventListener('submit',event=>{event.preventDefault();void save(false);});
  form.querySelector('[data-toggle-scope]')?.addEventListener('click',()=>void save(true));
 });
}
