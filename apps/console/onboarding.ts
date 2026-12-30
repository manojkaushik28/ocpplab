import {onboardingDraftKey} from '../../packages/contracts/console_workflow.js';
import { authRequest, secureAdministrator, signOut, accountSecurity, onCurrentAuthUnavailable } from './auth.js';
import { escapeHtml as e } from '../website/src/bridge.js';
const main = document.querySelector<HTMLElement>('#platform-access')!;
const go = (item: any) => `/w/${encodeURIComponent(item.id || item.workspaceId)}/e/${encodeURIComponent(item.environmentId)}/overview`;
async function boot(): Promise<void> {
  try {
    if (location.pathname === '/invite' && /^[0-9a-f]{64}$/.test(location.hash.slice(1))) {
      sessionStorage.setItem('evlab-pending-invite',location.hash.slice(1));
      history.replaceState(null,'','/invite');
    }
    const logout = document.querySelector<HTMLButtonElement>('#setup-signout');
    if (logout) {
      logout.disabled = false;
      logout.addEventListener('click', () => void signOut().catch(() => {
        main.textContent = 'Sign out could not be confirmed. Try again.';
      }));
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
      const saved = loadDraft(onboardingDraftKey(session.identity));
      if (session.mode === 'keycloak' && (!workspaces.items.length || saved?.created)) {
        location.replace('/onboarding');
        return;
      }
      main.innerHTML = `<div class="split"><h2>Welcome, ${e(session.name)}</h2><div class="actions"><button class="button" id="account-security">Account and security</button><button class="button" id="account-logout">Sign out</button></div></div>` +
        (workspaces.items.length ? `<div class="grid2">${workspaces.items.map((item: any) => `<section class="card"><small>${e(item.organizationName || 'Developer workspace')}</small><h3>${e(item.name)}</h3><p>${e(item.role)}</p><div class="actions">${(item.environments || [{id:item.environmentId,name:item.environmentName}]).map((env:any)=>`<a class="button" href="${go({...item,environmentId:env.id})}">${e(env.name)} →</a>`).join('')}</div></section>`).join('')}</div>` : '<div class="empty-state"><h3>Create your first organization</h3><p>Your account is ready. Set up an organization and workspace to manage stations, run tests, and inspect real protocol evidence.</p></div>') + '<div class="actions" style="margin-top:24px"><a class="button primary" href="/onboarding">Create organization</a></div>';
      document.getElementById('account-security')?.addEventListener('click', () => location.assign('/account'));
      document.getElementById('account-logout')?.addEventListener('click', () => signOut());
      return;
    }
    setup(session, workspaces.items);
  } catch(error) {
    main.textContent = error instanceof Error ? error.message : 'Account access unavailable.';
    main.className = 'alert bad';
  }
}
type SetupSession = {identity: string; email?: string; mode: string; acr?: string};
type Workspace = {id: string; name: string; organizationId: string; organizationName: string; environmentId: string; environmentName?: string; role: string};
type SetupDraft = {
  key: string;
  organizationName: string;
  workspaceName: string;
  entityType: string;
  country: string;
  step: number;
  pending?: boolean;
  created?: {workspaceId: string; organizationId: string; environmentId: string};
  invitationsStarted?: boolean;
};
const steps = ['Organization', 'Workspace', 'Team', 'Finish'];

function loadDraft(key: string): SetupDraft | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (!saved || typeof saved.key !== 'string' || !saved.key ||
        !['organizationName','workspaceName','entityType','country'].every(name => typeof saved[name] === 'string')) return;
    return saved;
  } catch { return; }
}

function setup(session: SetupSession, workspaces: Workspace[]) {
  const key = onboardingDraftKey(session.identity);
  const draft: SetupDraft = loadDraft(key) || {
    key: crypto.randomUUID(), organizationName: '', workspaceName: '',
    entityType: 'company', country: 'IN', step: 1
  };
  let workspace: Workspace | undefined;
  let busy = false;
  let active = true;
  const links = new Map<string, {url: string; role: string}>();
  const save = () => sessionStorage.setItem(key, JSON.stringify(draft));
  const status = document.createElement('p');
  status.id = 'onboarding-status';
  status.setAttribute('role', 'status');
  status.tabIndex = -1;
  const message = (text: string, error = false) => {
    status.className = error ? 'alert bad' : '';
    status.textContent = text;
  };
  const unsubscribe = onCurrentAuthUnavailable(() => {
    active = false;
    links.clear();
    main.replaceChildren();
    const retry = document.createElement('a');
    retry.href = '/onboarding';
    retry.textContent = 'Resume setup';
    main.append('Check your sign-in to continue. ', retry);
  });
  window.addEventListener('pagehide', () => {
    unsubscribe();
    active = false;
    links.clear();
    main.replaceChildren();
  }, {once: true});
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });

  function show(step: number, title: string, description: string, html: string) {
    draft.step = step;
    main.innerHTML = `<ol class="setup-steps" aria-label="Workspace setup">
      ${steps.map((name, index) => `<li ${index + 1 === step ? 'aria-current="step"' : index + 1 < step ? 'class="complete"' : ''}>
        <span class="sr-only">${index + 1 < step ? 'Complete. ' : ''}Step ${index + 1} of 4. </span>${name}</li>`).join('')}
      </ol><h1 tabindex="-1">${title}</h1><p>${description}</p>${html}`;
    message('');
    main.append(status);
    main.querySelector('h1')!.focus();
  }

  function confirmWorkspace(items: Workspace[]) {
    const saved = draft.created;
    workspace = items.find(item => item.id === saved?.workspaceId && item.organizationId === saved.organizationId &&
      item.environmentId === saved.environmentId && item.role === 'Administrator');
    if (!workspace) throw new Error('Your workspace could not be verified. Check your current access and try again.');
  }

  function finish() {
    const item = workspace!;
    draft.step = 4;
    save();
    const path = go(item);
    show(4, 'Your lab is ready', 'Start with a virtual station in your private workspace.', `
      <dl class="setup-summary">
        <dt>Organization</dt><dd>${e(item.organizationName)}</dd>
        <dt>Workspace</dt><dd>${e(item.name)}</dd>
        <dt>Environment</dt><dd>${e(item.environmentName || 'Local lab')}</dd>
        <dt>Workspace address</dt><dd><a href="${e(path)}">${e(location.origin + path)}</a></dd>
      </dl>
      <a class="button primary" id="setup-open" href="${e(path)}">Open workspace</a>
      <div class="setup-actions"><button class="button quiet" id="setup-back">Back to team</button>
        <a class="button quiet" href="${e(path.replace(/overview$/, 'team'))}">Manage team</a></div>`);
    main.querySelector('#setup-back')!.addEventListener('click', team);
    main.querySelectorAll('a').forEach(link => link.addEventListener('click', () => sessionStorage.removeItem(key)));
  }

  function team() {
    draft.step = 3;
    save();
    show(3, 'Invite your team', 'Create private links for colleagues. You can also invite people later from Team.', `
      <form id="setup-invitations" novalidate>
        <div id="setup-recipients"></div>
        <button type="button" class="button" id="setup-add">+ Add another</button>
        <p>Copy each link and share it privately with its recipient. Links expire after seven days.</p>
        <button type="submit" class="button primary" id="setup-invite">Create invitation links</button>
        <div class="setup-actions"><button type="button" class="button quiet" id="setup-skip">Skip for now</button>
          <button type="button" class="button quiet" id="setup-finish" hidden>Continue to workspace</button></div>
      </form>`);
    const form = main.querySelector<HTMLFormElement>('form')!;
    const rows = form.querySelector<HTMLElement>('#setup-recipients')!;
    const add = form.querySelector<HTMLButtonElement>('#setup-add')!;
    const invite = form.querySelector<HTMLButtonElement>('#setup-invite')!;
    const skip = form.querySelector<HTMLButtonElement>('#setup-skip')!;
    const next = form.querySelector<HTMLButtonElement>('#setup-finish')!;
    let index = 0;
    function update() {
      const remaining = rows.querySelectorAll('input[name=email]:enabled').length;
      invite.hidden = !remaining;
      skip.hidden = links.size > 0 || !!draft.invitationsStarted;
      next.hidden = !skip.hidden;
      add.disabled = rows.children.length >= 10;
    }
    function addRow(email = '', saved?: {url: string; role: string}) {
      const id = ++index;
      const row = document.createElement('div');
      row.className = 'setup-invite-row';
      row.innerHTML = `<div class="field"><label for="setup-email-${id}">Email address ${id}</label>
        <input type="email" name="email" id="setup-email-${id}" required maxlength="254" autocomplete="off"
          placeholder="colleague@example.com" aria-describedby="setup-email-error-${id}"></div>
        <div class="field"><label for="setup-role-${id}">Access</label>
          <select id="setup-role-${id}" name="role"><option>Viewer</option><option>Operator</option></select></div>
        <span class="field-error" id="setup-email-error-${id}"></span>
        <button type="button" class="button quiet setup-remove" aria-label="Remove email address ${id}">Remove</button>`;
      rows.append(row);
      const input = row.querySelector('input')!;
      input.value = email;
      input.addEventListener('input', () => {
        input.removeAttribute('aria-invalid');
        row.querySelector('.field-error')!.textContent = '';
      });
      row.querySelector('.setup-remove')!.addEventListener('click', () => {
        row.remove();
        update();
        add.focus();
      });
      if (saved) {
        row.querySelector('select')!.value = saved.role;
        showLink(row, saved.url);
      }
      update();
      return input;
    }
    function showLink(row: HTMLElement, url: string) {
      row.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select').forEach(field => field.disabled = true);
      row.querySelector('.setup-remove')!.remove();
      const result = document.createElement('div');
      result.className = 'setup-link';
      result.innerHTML = `<label>Private invitation link<input readonly></label>
        <button type="button" class="button" ${rows.querySelector('#setup-copy') ? '' : 'id="setup-copy"'}>Copy link</button>`;
      const field = result.querySelector('input')!;
      field.value = url;
      result.querySelector('button')!.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(url);
          message('Invitation link copied.');
        } catch {
          field.select();
          message('Copy the selected link manually.');
        }
      });
      row.append(result);
    }
    for (const [email, saved] of links) addRow(email, saved);
    if (!links.size) addRow();
    if (draft.invitationsStarted && !links.size) {
      message('Check Team for existing invitations before creating another link. A new link replaces the earlier one.');
    }
    add.addEventListener('click', () => addRow().focus());
    skip.addEventListener('click', finish);
    next.addEventListener('click', finish);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || !active) return;
      const inputs = [...rows.querySelectorAll<HTMLInputElement>('input[name=email]:enabled')];
      const seen = new Set([...links.keys(), session.email?.toLowerCase() || '']);
      for (const input of inputs) {
        const email = input.value.trim().toLowerCase();
        const error = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
          ? 'Enter a valid email address.' : seen.has(email) ? 'Choose a different email address.' : '';
        input.closest('.setup-invite-row')!.querySelector('.field-error')!.textContent = error;
        if (error) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
        seen.add(email);
      }
      const invalid = inputs.find(input => input.hasAttribute('aria-invalid'));
      if (invalid) return invalid.focus();
      busy = true;
      const controls = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('button:enabled,input:enabled,select:enabled')];
      controls.forEach(control => control.disabled = true);
      message('Creating private links…');
      try {
        const item = workspace!;
        const path = '/v1/workspaces/' + encodeURIComponent(item.id) + '/environments/' + encodeURIComponent(item.environmentId);
        draft.invitationsStarted = true;
        save();
        for (const input of inputs) {
          const row = input.closest<HTMLElement>('.setup-invite-row')!;
          const email = input.value.trim().toLowerCase();
          const role = row.querySelector('select')!.value;
          const result = await authRequest(path + '/invitations', {
            method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email, role})
          });
          if (!active) return;
          if (result.email !== email || result.role !== role || result.delivery !== 'link-only' || !/^[0-9a-f]{64}$/.test(result.token)) {
            throw new Error('The invitation could not be confirmed.');
          }
          const url = location.origin + '/invite#' + result.token;
          links.set(email, {url, role});
          showLink(row, url);
        }
        message('Your links are ready. Copy them before leaving this page.');
      } catch (error) {
        if (!active) return;
        message((error instanceof Error ? error.message : 'Invitation unavailable.') + ' Check Team before replacing a link.', true);
      } finally {
        busy = false;
        if (active) {
          controls.forEach(control => {
            if (!control.closest('.setup-invite-row')?.querySelector('.setup-link')) control.disabled = false;
          });
          update();
          status.focus();
        }
      }
    });
  }

  if (draft.created) {
    confirmWorkspace(workspaces);
    if (draft.step === 4) finish();
    else team();
    return;
  }
  setupOrganization();

  function setupOrganization() {
    const fields = [
      ['organizationName', 'organization-name', 'Organization name'],
      ['entityType', 'entity-type', 'Entity type'],
      ['country', 'country', 'Country code'],
      ['workspaceName', 'workspace-name', 'Workspace name']
    ] as const;
    const second = draft.step === 2 || draft.pending;
    const markup = fields.map(([name, id, label]) => {
      const type = name === 'entityType'
        ? '<select id="entity-type" name="entityType" aria-describedby="entity-type-error"><option value="company">Company</option><option value="individual">Individual</option><option value="education">Education / research</option><option value="other">Other organization</option></select>'
        : `<input id="${id}" name="${name}" required aria-describedby="${id}-error" value="${e(draft[name])}" ${name === 'country'
          ? 'maxlength="2" autocomplete="country" placeholder="IN"'
          : 'minlength="2" maxlength="120" ' + (name === 'organizationName' ? 'autocomplete="organization" placeholder="Example Charging"' : 'placeholder="Engineering lab"')}>`;
      return `<div class="field"><label for="${id}">${label}</label>${type}
        <span class="field-error" id="${id}-error"></span></div>`;
    });
    const security = session.mode === 'development' || session.acr === '2';
    show(second ? 2 : 1, second ? 'Name your workspace' : 'Set up your organization',
      second ? 'Your team will use this workspace to test virtual stations and review results.' :
        'Enter the details for the organization that will own your lab.', `
        <form id="organization-form" novalidate>
          ${second ? `<p>Organization · ${e(draft.organizationName)}</p>${markup[3]}
            <p>${security ? 'You’ll be the first workspace administrator.' : 'Verify two-factor authentication before creating the workspace.'}</p>
            <button class="button primary" type="submit" id="setup-create">${draft.pending ? 'Retry original setup' : security ? 'Create workspace' : 'Verify administrator access'}</button>
            <div class="setup-actions"><button class="button quiet" type="button" id="setup-back" ${draft.pending ? 'disabled' : ''}>Back</button></div>`
          : `${markup.slice(0,3).join('')}<p>Use a two-letter country code, such as IN.</p>
            <button class="button primary" type="submit" id="setup-next">Continue to workspace</button>
            <div class="setup-actions">${workspaces.length ? '<a href="/platform">Back to workspaces</a>' : '<a href="/account">Account and security</a>'}</div>`}
        </form>`);
    const form = main.querySelector<HTMLFormElement>('form')!;
    const controls = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')];
    const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    const entity = form.querySelector<HTMLSelectElement>('select');
    if (entity) entity.value = draft.entityType;
    const setError = (field: HTMLInputElement | HTMLSelectElement, text: string) => {
      document.getElementById(field.id + '-error')!.textContent = text;
      if (text) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
    };
    const lock = (locked: boolean) => {
      controls.forEach(field => field.disabled = locked);
      const back = form.querySelector<HTMLButtonElement>('#setup-back');
      if (back) back.disabled = locked;
    };
    if (draft.pending) {
      lock(true);
      message('Creation is unconfirmed. Retry with the original details to avoid creating another workspace.');
    }
    form.addEventListener('input', event => {
      const field = event.target as HTMLInputElement | HTMLSelectElement;
      setError(field, '');
      Object.assign(draft, {[field.name]: field.value});
      save();
    });
    form.querySelector('#setup-back')?.addEventListener('click', () => {
      draft.step = 1;
      save();
      setupOrganization();
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || !active) return;
      for (const field of controls) {
        const value = field.value.trim();
        let error = '';
        if (field.name === 'country') error = /^[A-Za-z]{2}$/.test(value) ? '' : 'Enter two letters, such as IN.';
        else if (field.name === 'entityType') error = value ? '' : 'Choose an entity type.';
        else if (!value) error = second ? 'Enter a workspace name.' : 'Enter your organization name.';
        else if (value.length < 2 || value.length > 120) error = 'Use 2–120 characters.';
        setError(field, error);
        Object.assign(draft, {[field.name]: field.name === 'country' ? value.toUpperCase() : value});
      }
      const invalid = controls.find(field => field.hasAttribute('aria-invalid'));
      if (invalid) return invalid.focus();
      if (!second) {
        draft.step = 2;
        save();
        setupOrganization();
        return;
      }
      busy = true;
      lock(true);
      button.disabled = true;
      message('Preparing your workspace…');
      try {
        save();
        if (!security) { await secureAdministrator(); return; }
        const {organizationName, entityType, country, workspaceName} = draft;
        draft.pending = true;
        save();
        const result = await authRequest('/v1/organizations', {
          method: 'POST', headers: {'Content-Type': 'application/json', 'Idempotency-Key': draft.key},
          body: JSON.stringify({organizationName, entityType, country, workspaceName})
        });
        if (!active) return;
        if (!result.workspaceId || !result.organizationId || result.environmentId !== 'local' || result.role !== 'Administrator') {
          throw new Error('The workspace receipt could not be verified.');
        }
        draft.created = result;
        draft.pending = false;
        draft.step = 3;
        save();
        confirmWorkspace((await authRequest('/v1/workspaces')).items);
        if (active) team();
      } catch (error) {
        if (!active) return;
        const failure = error as {status?: number; fieldErrors?: Record<string, string>; message?: string};
        if (draft.created) {
          message('Your workspace was created. Reload this page to confirm access.', true);
          button.textContent = 'Check workspace access';
          button.type = 'button';
          button.addEventListener('click', () => location.reload());
        } else if (failure.status === 400) {
          draft.pending = false;
          save();
          const details = failure.fieldErrors || {};
          if (details.organizationName || details.entityType || details.country) {
            draft.step = 1;
            setupOrganization();
          }
          const fields = [...main.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')];
          fields.forEach(field => setError(field, details[field.name] || ''));
          fields.find(field => field.hasAttribute('aria-invalid'))?.focus();
          message(failure.message || 'Check your details.', true);
        } else {
          message(failure.message || 'Setup could not be confirmed.', true);
          if (draft.pending) button.textContent = 'Retry original setup';
        }
        if (!draft.pending && !draft.created) lock(false);
        button.disabled = false;
      } finally { busy = false; }
    });
  }
}

void boot();
