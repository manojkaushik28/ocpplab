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
      main.innerHTML = `<section class="account-section" aria-labelledby="profile-heading">
        <h2 id="profile-heading">Details</h2>
        <dl class="account-details">
          <div class="account-row"><dt>Name</dt><dd>${e(session.name)}</dd></div>
          <div class="account-row"><dt>Email</dt><dd>${e(session.email || 'Unavailable')}</dd></div>
        </dl>
        <button class="button" id="identity-console">Profile, authenticators and sessions</button>
      </section>
      <section class="account-section" aria-labelledby="security-heading">
        <h2 id="security-heading">Security</h2>
        <div class="account-row">
          <div><h3>Two-factor authentication</h3>
          <p>${session.mfaPreferred ? 'Required for all account access.' : 'Optional for personal access. Workspace administrators always need two-factor authentication.'}</p></div>
          <button class="button" id="account-mfa">${session.acr !== '2' ? 'Verify two-factor authentication' : session.mfaPreferred ? 'Make MFA optional for non-administrator access' : 'Require MFA for my account'}</button>
        </div>
        <p role="status" id="security-status"></p>
      </section>
      <div class="actions"><a class="button primary" href="/platform">Your workspaces</a><button class="button" id="account-logout">Sign out</button></div>`;
      const mfa = document.querySelector<HTMLButtonElement>('#account-mfa')!;
      const status = document.getElementById('security-status')!;
      mfa.addEventListener('click',async()=>{
        mfa.disabled = true;
        status.textContent = 'Updating account security…';
        try {
          if (session.acr !== '2') { await secureAdministrator(); return; }
          await authRequest('/api/auth/preferences',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({mfaPreferred:!session.mfaPreferred})});
          await boot();
          document.getElementById('account-mfa')?.focus();
          const updated = document.getElementById('security-status');
          if (updated) updated.textContent = 'Security preference saved.';
        } catch(error) {
          status.textContent=error instanceof Error ? error.message : 'Security preference unavailable.';
          mfa.disabled = false;
        }
      });
      document.getElementById('identity-console')!.addEventListener('click',()=>accountSecurity());
      document.getElementById('account-logout')!.addEventListener('click',()=>signOut());
      return;
    }
    const workspaces = await authRequest('/v1/workspaces');
    if (location.pathname === '/invite') {
      main.innerHTML = '<p>This invitation must match your verified account email. Administrator access requires two-factor authentication.</p><button class="button primary" id="accept-invitation">Accept invitation</button><p role="status" id="invite-status"></p>';
      document.getElementById('accept-invitation')!.addEventListener('click',async()=>{
        const button = document.getElementById('accept-invitation') as HTMLButtonElement; button.disabled = true;
        try {
          const result = await authRequest('/v1/invitations/accept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:sessionStorage.getItem('evlab-pending-invite') || ''})});
          sessionStorage.removeItem('evlab-pending-invite'); location.assign(go(result));
        } catch(error) { document.getElementById('invite-status')!.textContent = error instanceof Error ? error.message : 'Invitation unavailable.'; button.disabled=false; }
      }); return;
    }
    if (location.pathname === '/platform') {
      main.innerHTML = `<div class="split"><h2>Welcome, ${e(session.name)}</h2><div class="actions"><button class="button" id="account-security">Account and security</button><button class="button" id="account-logout">Sign out</button></div></div>` +
        (workspaces.items.length ? `<div class="grid2">${workspaces.items.map((item: any) => `<section class="card"><small>${e(item.organizationName || 'Developer workspace')}</small><h3>${e(item.name)}</h3><p>${e(item.role)}</p><div class="actions">${(item.environments || [{id:item.environmentId,name:item.environmentName}]).map((env:any)=>`<a class="button" href="${go({...item,environmentId:env.id})}">${e(env.name)} →</a>`).join('')}</div></section>`).join('')}</div>` : '<div class="empty-state"><h3>Create your first organization</h3><p>Your account is ready. Set up an organization and workspace to manage stations, run tests, and inspect real protocol evidence.</p></div>') + '<div class="actions" style="margin-top:24px"><a class="button primary" href="/onboarding">Create organization</a></div>';
      document.getElementById('account-security')?.addEventListener('click', () => location.assign('/account'));
      document.getElementById('account-logout')?.addEventListener('click', () => signOut());
      return;
    }
    const draftKey=onboardingDraftKey(session.identity);
    let draft: any = {};
    try { draft = JSON.parse(sessionStorage.getItem(draftKey) || '{}'); } catch { /* Empty draft. */ }
    const key = draft.key || crypto.randomUUID();
    main.innerHTML = `<form id="organization-form" novalidate><div class="grid2"><div class="field"><label for="organization-name">Organization / entity name</label><input id="organization-name" name="organizationName" aria-describedby="organization-name-error" required minlength="2" maxlength="120" autocomplete="organization" value="${e(draft.organizationName || '')}"><span class="field-error" id="organization-name-error"></span></div>
      <div class="field"><label for="entity-type">Entity type</label><select id="entity-type" name="entityType" aria-describedby="entity-type-error"><option value="company">Company</option><option value="individual">Individual</option><option value="education">Education / research</option><option value="other">Other organization</option></select><span class="field-error" id="entity-type-error"></span></div>
      <div class="field"><label for="country">Country code</label><input id="country" name="country" aria-describedby="country-error country-help" required pattern="[A-Za-z]{2}" maxlength="2" autocomplete="country" value="${e(draft.country || 'IN')}"><small id="country-help">Two letters, for example IN.</small><span class="field-error" id="country-error"></span></div>
      <div class="field"><label for="workspace-name">Workspace name</label><input id="workspace-name" name="workspaceName" aria-describedby="workspace-name-error" required minlength="2" maxlength="120" value="${e(draft.workspaceName || '')}" placeholder="Charging engineering"><span class="field-error" id="workspace-name-error"></span></div></div>
      <div class="alert">${session.acr === '2' ? 'Two-factor authentication is verified for this administrator session.' : 'Before creation, Keycloak will help you secure administrator access with an authenticator app.'}</div>
      <div class="actions" style="margin-top:24px"><button class="button primary" type="submit">${session.acr === '2' ? 'Create organization and workspace' : 'Continue to administrator security'}</button><a class="button" href="/platform">Back to workspaces</a></div><p role="status" aria-live="polite" id="onboarding-status"></p></form>`;
    (document.getElementById('entity-type') as HTMLSelectElement).value = draft.entityType || 'company';
    const form = document.querySelector<HTMLFormElement>('#organization-form')!;
    const fields = Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select'));
    const status = document.getElementById('onboarding-status')!;
    function setError(field: HTMLInputElement | HTMLSelectElement, message: string) {
      document.getElementById(field.id + '-error')!.textContent = message;
      if (message) field.setAttribute('aria-invalid','true');
      else field.removeAttribute('aria-invalid');
    }
    function showErrors(errors: Record<string,string>) {
      for (const field of fields) setError(field, errors[field.name] || '');
      const invalid = fields.find(field => field.hasAttribute('aria-invalid'));
      invalid?.focus();
      return Boolean(invalid);
    }
    form.addEventListener('input', event => {
      const field = event.target;
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) setError(field,'');
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('button')!;
      if (button.disabled) return;
      status.textContent = '';
      status.className = '';
      const values = Object.fromEntries(new FormData(form).entries());
      const errors: Record<string,string> = {};
      for (const name of ['organizationName','workspaceName']) {
        const value = String(values[name]).trim();
        if (!value) errors[name] = name === 'organizationName' ? 'Enter your organization name.' : 'Enter a workspace name.';
        else if (value.length < 2 || value.length > 120) errors[name] = 'Use 2–120 characters.';
      }
      if (!/^[A-Za-z]{2}$/.test(String(values.country))) errors.country = 'Use two letters, such as IN.';
      if (!values.entityType) errors.entityType = 'Choose an entity type.';
      if (showErrors(errors)) return;
      values.country = String(values.country).toUpperCase();
      sessionStorage.setItem(draftKey, JSON.stringify({ ...values, key }));
      fields.forEach(field => field.disabled = true);
      button.disabled = true; status.textContent = 'Preparing your workspace…';
      try {
        if (session.acr !== '2') { await secureAdministrator(); return; }
        const result = await authRequest('/v1/organizations', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(values) });
        sessionStorage.removeItem(draftKey); location.assign(go(result));
      } catch(error) {
        fields.forEach(field => field.disabled = false);
        button.disabled = false;
        const details = (error as { fieldErrors?: Record<string,string> }).fieldErrors;
        if (details && showErrors(details)) {
          status.textContent = 'Check the highlighted fields.';
          return;
        }
        status.textContent = error instanceof Error ? error.message : 'Creation failed. Try again.';
        status.className = 'alert bad';
      }
    });
  } catch(error) { main.textContent = error instanceof Error ? error.message : 'Account access unavailable.'; main.className = 'alert bad'; }
}
void boot();
