import {auth,authRequest,secureAdministrator} from './auth.js';
import {escapeHtml as e} from '../website/src/bridge.js';
import {safeConsoleReturn} from '../../packages/contracts/console_workflow.js';
const root=document.querySelector<HTMLElement>('#developer-consent');
const requestId=new URLSearchParams(location.search).get('request')||'';
async function boot(focus=false):Promise<void>{
 if(!root)return;root.setAttribute('aria-busy','true');
 try{
  if(safeConsoleReturn(location.pathname+location.search)!==location.pathname+location.search)throw new Error('Open the exact authorization link from your local CLI.');
  const config=await auth();if(config.mode==='development')throw new Error('CLI browser authorization requires real local accounts.');
  const data=await authRequest('/api/developer/requests/'+requestId);
  if(data.status!=='Pending'){
   root.innerHTML=`<h2 tabindex="-1">${data.status==='Consumed'?'CLI authorization completed':data.status==='Denied'?'CLI access denied':'Request already approved'}</h2><p>${data.status==='Approved'?'Return to the original CLI. A lost authorization response cannot be replayed automatically.':'This request cannot issue another credential.'}</p><a href="/w/${e(data.workspaceId)}/e/${e(data.environmentId)}/developer-access">Inspect connected credentials</a>`;
   if(focus)root.querySelector<HTMLElement>('h2')?.focus();return;
  }
  root.innerHTML=`<h2 tabindex="-1">Review local CLI access</h2><p><strong>${e(data.clientName)}</strong> requests access as your current account. Authorize only the CLI you started.</p><dl><div class="kv"><dt>Workspace</dt><dd>${e(data.workspaceName)}</dd></div><div class="kv"><dt>Environment</dt><dd>${e(data.environmentName)}</dd></div><div class="kv"><dt>Credential name</dt><dd>${e(data.name)}</dd></div><div class="kv"><dt>Permissions</dt><dd>${data.scopes.map(e).join(', ')}</dd></div><div class="kv"><dt>Credential expires</dt><dd>${e(data.credentialExpiresAt)}</dd></div><div class="kv"><dt>Local callback</dt><dd><code style="overflow-wrap:anywhere">${e(data.redirectUri)}</code></dd></div></dl><details open><summary>Review ${data.operations.length} exact requested operations</summary><ul>${data.operations.map((id:string)=>`<li><code>${e(id)}</code></li>`).join('')}</ul></details><p class="muted">This exact operation list is frozen for this request. The grant remains restricted to this environment and current membership. It cannot administer your account or workspace. You can revoke it in Developer access.</p><div class="actions"><button class="button primary" data-decision="approve">${data.requiresMfa?'Verify MFA to authorize':'Authorize local CLI'}</button><button class="button" data-decision="deny">${data.requiresMfa?'Verify MFA to deny':'Deny access'}</button></div><p role="status" tabindex="-1" id="consent-status"></p>`;
  root.querySelectorAll<HTMLButtonElement>('[data-decision]').forEach(button=>button.addEventListener('click',async()=>{
   if(data.requiresMfa){await secureAdministrator();return;}
   const controls=root.querySelectorAll<HTMLButtonElement>('[data-decision]');controls.forEach(b=>{b.disabled=true;});
   const status=root.querySelector<HTMLElement>('#consent-status')!;status.textContent='Recording your decision…';root.setAttribute('aria-busy','true');
   try{
    const result=await authRequest('/api/developer/requests/'+requestId,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({decision:button.dataset.decision})});
    const redirect=new URL(result.redirectUri),original=new URL(data.redirectUri);
    if(redirect.origin!==original.origin || redirect.pathname!==original.pathname || redirect.username || redirect.password || redirect.hash)throw new Error('The local CLI callback could not be verified. Inspect connected credentials.');
    status.textContent=result.status==='Denied'?'Access denied. Returning to the CLI…':'Authorization approved. Returning to the CLI…';location.assign(redirect.href);
   }catch(error){
    status.textContent=(error instanceof Error?error.message:'Decision could not be confirmed.')+' Check the original request before trying again.';
    const retry=document.createElement('button');retry.className='button';retry.textContent='Check request status';retry.addEventListener('click',()=>void boot(true));status.append(' ',retry);retry.focus();
   }finally{root.setAttribute('aria-busy','false');}
  }));
  if(focus)root.querySelector<HTMLElement>('h2')?.focus();
 }catch(error){
  root.innerHTML=`<div class="alert bad" role="alert">${e(error instanceof Error?error.message:'Authorization request is unavailable.')}</div><div class="actions"><button class="button" id="retry-consent">Check again</button><a class="button" href="/platform">Open Platform</a></div>`;
  root.querySelector('#retry-consent')?.addEventListener('click',()=>void boot(true));if(focus)root.querySelector<HTMLButtonElement>('button')?.focus();
 }finally{root.setAttribute('aria-busy','false');}
}
void boot();
