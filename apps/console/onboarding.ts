import {onboardingDraftKey} from '../../packages/contracts/console_workflow.js';
import { authRequest, secureAdministrator, signOut, accountSecurity } from './auth.js';
import { escapeHtml as e } from '../website/src/bridge.js';
const main = document.querySelector<HTMLElement>('#platform-access')!;
const go = (item: any) => `/w/${encodeURIComponent(item.id || item.workspaceId)}/e/${encodeURIComponent(item.environmentId)}/overview`;
async function boot(): Promise<void> {
  try {
    if (location.pathname === '/invite' && /^[0-9a-f]{64}$/.test(location.hash.slice(1))) {
      sessionStorage.setItem('evlab-pending-invite',location.hash.slice(1));
      history.replaceState(null,'','/invite');
    }
    const session = await authRequest('/api/auth/session');
    if (location.pathname === '/account') {
      main.innerHTML = `<h2>Account and security</h2><p>${e(session.name)} · ${e(session.email || '')}</p>
        <section class="card"><h3>Two-factor authentication</h3><p>${session.mfaPreferred ? 'Required for all access to your account.' : 'Optional for your account. It is always required when you act as a workspace Administrator.'}</p><p>Use your authenticator app to verify this change. Removing an authenticator in Keycloak does not remove the platform requirement; you will be asked to enroll again.</p><button class="button primary" id="account-mfa">${session.acr === '2' ? session.mfaPreferred ? 'Make MFA optional for non-administrator access' : 'Require MFA for my account' : 'Verify two-factor authentication'}</button><p role="status" id="security-status"></p></section>
        <div class="actions" style="margin-top:24px"><button class="button" id="identity-console">Profile, authenticators and sessions</button><a class="button" href="/platform">Your workspaces</a><button class="button" id="account-logout">Sign out</button></div>`;
      document.getElementById('account-mfa')!.addEventListener('click',async()=>{
        try {
          if (session.acr !== '2') { await secureAdministrator(); return; }
          await authRequest('/api/auth/preferences',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({mfaPreferred:!session.mfaPreferred})}); await boot();
        } catch(error) { document.getElementById('security-status')!.textContent=error instanceof Error ? error.message : 'Security preference unavailable.'; }
      });
      document.getElementById('identity-console')!.addEventListener('click',()=>accountSecurity());
      document.getElementById('account-logout')!.addEventListener('click',()=>signOut());
      return;
    }
    const workspaces = await authRequest('/v1/workspaces');
    if (location.pathname === '/invite') {
      main.innerHTML = '<h2>Accept workspace invitation</h2><p>This invitation must match your verified account email. Administrator access requires two-factor authentication.</p><button class="button primary" id="accept-invitation">Accept invitation</button><p role="status" id="invite-status"></p>';
      document.getElementById('accept-invitation')!.addEventListener('click',async()=>{
        const button = document.getElementById('accept-invitation') as HTMLButtonElement; button.disabled = true;
        try {
          const result = await authRequest('/v1/invitations/accept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:sessionStorage.getItem('evlab-pending-invite') || ''})});
          sessionStorage.removeItem('evlab-pending-invite'); location.assign(go(result));
        } catch(error) { document.getElementById('invite-status')!.textContent = error instanceof Error ? error.message : 'Invitation unavailable.'; button.disabled=false; }
      }); return;
    }
    if (location.pathname === '/platform') {
      main.innerHTML = `<div class="split"><div><h2>Welcome, ${e(session.name)}</h2><p>Select a workspace or create your organization.</p></div><div class="actions"><button class="button" id="account-security">Account and security</button><button class="button" id="account-logout">Sign out</button></div></div>` +
        (workspaces.items.length ? `<div class="grid2">${workspaces.items.map((item: any) => `<section class="card"><small>${e(item.organizationName || 'Developer workspace')}</small><h3>${e(item.name)}</h3><p>${e(item.role)}</p><div class="actions">${(item.environments || [{id:item.environmentId,name:item.environmentName}]).map((env:any)=>`<a class="button" href="${go({...item,environmentId:env.id})}">${e(env.name)} →</a>`).join('')}</div></section>`).join('')}</div>` : '<div class="empty-state"><h3>Create your first organization</h3><p>Your account is ready. Set up an organization and workspace to manage stations, run tests, and inspect real protocol evidence.</p></div>') + '<div class="actions" style="margin-top:24px"><a class="button primary" href="/onboarding">Create organization</a></div>';
      document.getElementById('account-security')?.addEventListener('click', () => location.assign('/account'));
      document.getElementById('account-logout')?.addEventListener('click', () => signOut());
      return;
    }
    const draftKey=onboardingDraftKey(session.identity);
    let draft: any = {};
    try { draft = JSON.parse(sessionStorage.getItem(draftKey) || '{}'); } catch { /* Empty draft. */ }
    const key = draft.key || crypto.randomUUID();
    main.innerHTML = `<h2>Create your organization</h2><p>Your organization owns a private workspace. You will become its Administrator.</p>
      <form id="organization-form"><div class="grid2"><div class="field"><label for="organization-name">Organization / entity name</label><input id="organization-name" name="organizationName" required minlength="2" maxlength="120" autocomplete="organization" value="${e(draft.organizationName || '')}"></div>
      <div class="field"><label for="entity-type">Entity type</label><select id="entity-type" name="entityType"><option value="company">Company</option><option value="individual">Individual</option><option value="education">Education / research</option><option value="other">Other organization</option></select></div>
      <div class="field"><label for="country">Country code</label><input id="country" name="country" required pattern="[A-Za-z]{2}" maxlength="2" autocomplete="country" value="${e(draft.country || 'IN')}"><small>Two letters, for example IN.</small></div>
      <div class="field"><label for="workspace-name">Workspace name</label><input id="workspace-name" name="workspaceName" required minlength="2" maxlength="120" value="${e(draft.workspaceName || '')}" placeholder="Charging engineering"></div></div>
      <div class="alert">${session.acr === '2' ? 'Two-factor authentication is verified for this administrator session.' : 'Before creation, Keycloak will help you secure administrator access with an authenticator app.'}</div>
      <div class="actions" style="margin-top:24px"><button class="button primary" type="submit">${session.acr === '2' ? 'Create organization and workspace' : 'Continue to administrator security'}</button><a class="button" href="/platform">Back to workspaces</a></div><p role="status" aria-live="polite" id="onboarding-status"></p></form>`;
    (document.getElementById('entity-type') as HTMLSelectElement).value = draft.entityType || 'company';
    document.getElementById('organization-form')!.addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.target as HTMLFormElement;
      const values = Object.fromEntries(new FormData(form).entries());
      values.country = String(values.country).toUpperCase();
      sessionStorage.setItem(draftKey, JSON.stringify({ ...values, key }));
      const button = form.querySelector('button')!;
      const status = document.getElementById('onboarding-status')!;
      button.disabled = true; status.textContent = 'Preparing your workspace…';
      try {
        if (session.acr !== '2') { await secureAdministrator(); return; }
        const result = await authRequest('/v1/organizations', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(values) });
        sessionStorage.removeItem(draftKey); location.assign(go(result));
      } catch(error) { status.textContent = error instanceof Error ? error.message : 'Creation failed. Try again.'; status.className = 'alert bad'; button.disabled = false; }
    });
  } catch(error) { main.textContent = error instanceof Error ? error.message : 'Account access unavailable.'; main.className = 'alert bad'; }
}
void boot();
