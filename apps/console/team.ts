import { authRequest } from './auth.js';
import { api } from './context.js';
import { escapeHtml as e } from '../website/src/bridge.js';
export async function teamScreen(): Promise<string> {
  const data = await authRequest(api + '/members');
  return `<section id="workspace-team" data-team-scope="${e(api)}" aria-labelledby="workspace-team-title"><div class="console-page-heading"><div><h1 id="workspace-team-title">Workspace team</h1><p>Membership grants access to this workspace only. Changing a role or removing access revokes that member’s existing developer credentials. Administrator invitations require the recipient to verify MFA.</p></div></div>
    <section class="card"><h2>Invite a member</h2><form id="invite-member"><div class="grid2"><div class="field"><label for="invite-email">Account email</label><input id="invite-email" name="email" type="email" required maxlength="254" autocomplete="email"></div><div class="field"><label for="invite-role">Workspace role</label><select id="invite-role" name="role"><option>Viewer</option><option>Operator</option><option>Administrator</option></select></div></div><button class="button primary">Create private invitation</button><p class="muted">A private link is generated for you to share. Invitations are not emailed automatically.</p><div id="invitation-result" role="status"></div></form></section>
    <section class="card" style="margin-top:24px"><h2>Members</h2><div class="table-scroll" tabindex="0" role="region" aria-label="Workspace members · Scrollable table"><table><caption class="sr-only">Workspace members</caption><thead><tr><th scope="col">Member</th><th scope="col">Role</th><th scope="col">Access</th><th scope="col">Action</th></tr></thead><tbody>${data.members.map((m:any)=>`<tr><td>${e(m.name || m.id)}<small>${e(m.email || '')}</small></td><td>${e(m.role)}</td><td>${m.active ? 'Active' : 'Removed'}</td><td><button class="button small member-remove" aria-label="Remove access for ${e(m.email || m.name || m.id)}" data-member-label="${e(m.email || m.name || m.id)}" data-id="${e(m.id)}" data-role="${e(m.role)}" data-revision="${m.revision}" ${m.active ? '' : 'disabled'}>Remove access</button>${m.active && m.role !== 'Administrator' ? `<button class="button small member-role" aria-label="Change ${e(m.email || m.name || m.id)} to ${m.role === 'Viewer' ? 'Operator' : 'Viewer'}" data-member-label="${e(m.email || m.name || m.id)}" data-id="${e(m.id)}" data-role="${e(m.role)}" data-revision="${m.revision}">Change to ${m.role === 'Viewer' ? 'Operator' : 'Viewer'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div><p role="status" aria-live="polite" tabindex="-1" id="membership-status" style="overflow-wrap:anywhere"></p></section>
    <section class="card" style="margin-top:24px"><h2>Recent invitations</h2>${data.invitations.length ? `<div class="table-scroll" tabindex="0" role="region" aria-label="Workspace invitations · Scrollable table"><table><caption class="sr-only">Workspace invitations</caption><thead><tr><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>${data.invitations.map((i:any)=>`<tr><td>${e(i.email)}</td><td>${e(i.role)}</td><td>${i.revokedAt ? 'Revoked' : i.acceptedAt ? 'Accepted' : new Date(i.expiresAt).getTime() < Date.now() ? 'Expired' : 'Pending'}</td><td>${!i.revokedAt && !i.acceptedAt ? `<button class="button small invitation-revoke" aria-label="Revoke invitation for ${e(i.email)}" data-recipient-label="${e(i.email)}" data-id="${e(i.id)}">Revoke</button>` : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p>No invitations yet.</p>'}</section></section>`;
}
export function bindTeam(refresh: () => Promise<void>): void {
  document.querySelector('#invite-member')?.addEventListener('submit',async event=> {
    event.preventDefault(); const form = event.target as HTMLFormElement;
    const button = form.querySelector('button')!; const status = document.querySelector<HTMLElement>('#invitation-result')!;
    button.disabled=true;
    try {
      const value = Object.fromEntries(new FormData(form).entries());
      const invitation = await authRequest(api+'/invitations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
      const url = location.origin+'/invite#'+invitation.token;
      status.innerHTML=`<p>${e(invitation.message)}</p><label for="invitation-link">Private invitation link (expires ${e(new Date(invitation.expiresAt).toLocaleString())})</label><input id="invitation-link" readonly value="${e(url)}" style="width:100%"><p><a href="${e(url)}">Open invitation</a></p>`;
    } catch(error) { status.textContent=error instanceof Error ? error.message : 'Invitation failed.'; }
    finally { button.disabled=false; }
  });
  const root=document.querySelector<HTMLElement>('#workspace-team');
  if(!root || root.dataset.teamScope!==api)return;
  root.querySelectorAll<HTMLButtonElement>('.member-remove,.member-role').forEach(button=>button.addEventListener('click',()=>{
    const remove=button.classList.contains('member-remove');
    const role=remove?button.dataset.role:button.dataset.role==='Viewer'?'Operator':'Viewer';
    const label=button.dataset.memberLabel || 'the selected member';
    return updateTeam(root,button,refresh,()=>authRequest(api+'/members/'+encodeURIComponent(button.dataset.id!),{
      method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({role,active:!remove,revision:Number(button.dataset.revision)})
    }),remove?`Access removed for ${label}.`:`Role changed to ${role} for ${label}.`);
  }));
  root.querySelectorAll<HTMLButtonElement>('.invitation-revoke').forEach(button=>button.addEventListener('click',()=>
    updateTeam(root,button,refresh,()=>authRequest(api+'/invitations/'+encodeURIComponent(button.dataset.id!)+'/revoke',{
      method:'POST',headers:{'Content-Type':'application/json'},body:'{}'
    }),`Invitation revoked for ${button.dataset.recipientLabel || 'the selected recipient'}.`)
  ));
}

function isCurrentTeam(root:HTMLElement):boolean{
  return root.isConnected && root.dataset.teamScope===api && document.querySelector('#workspace-team')===root;
}
async function updateTeam(root:HTMLElement,button:HTMLButtonElement,refresh:()=>Promise<void>,save:()=>Promise<unknown>,success:string):Promise<void>{
  if(button.disabled || !isCurrentTeam(root))return;
  let latestFocus:Element|null=document.activeElement;
  const remember=(event:FocusEvent)=>{if(event.target instanceof Element)latestFocus=event.target;};
  document.addEventListener('focusin',remember);
  button.disabled=true;
  let committed=false;
  try{
    await save();committed=true;
    if(!isCurrentTeam(root))return;
    await refresh();
    const current=document.querySelector<HTMLElement>('#workspace-team');
    if(!current || current.dataset.teamScope!==api || !current.isConnected)return;
    const message=current.querySelector<HTMLElement>('#membership-status');
    if(!message)return;
    message.setAttribute('role','status');message.textContent=success;
    const active=document.activeElement;
    if(active && active!==document.body && active!==button && active.isConnected)return;
    // A deliberate focus move during the request survives the refreshed DOM.
    // Only the nonsecret invitation authoring fields retain their edited value.
    const chosen=latestFocus as HTMLElement|null;
    if(chosen && chosen!==button && chosen.id && root.contains(chosen)){
      const replacement=document.getElementById(chosen.id);
      if(replacement instanceof HTMLElement && current.contains(replacement)){
        if(chosen.id==='invite-email' && chosen instanceof HTMLInputElement && replacement instanceof HTMLInputElement)replacement.value=chosen.value;
        if(chosen.id==='invite-role' && chosen instanceof HTMLSelectElement && replacement instanceof HTMLSelectElement)replacement.value=chosen.value;
        replacement.focus();return;
      }
    }
    message.focus();
  }catch(error){
    if(!isCurrentTeam(root))return;
    const message=root.querySelector<HTMLElement>('#membership-status');
    if(message){
      message.setAttribute('role','alert');
      message.textContent=committed?'The update completed, but the team list could not be refreshed. Refresh the page to review current access.':error instanceof Error?error.message:'Team update unavailable. Try again.';
      const active=document.activeElement;
      if(!active || active===document.body || active===button)message.focus();
    }
  }finally{
    document.removeEventListener('focusin',remember);
    if(button.isConnected)button.disabled=false;
  }
}
