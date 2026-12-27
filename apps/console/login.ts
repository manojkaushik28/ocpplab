import { auth, finishSignIn, signIn } from './auth.js';
const access = document.querySelector<HTMLElement>('#account-access');
async function boot(): Promise<void> {
  if (!access) return;
  try {
    if (location.pathname === '/auth/callback') { await finishSignIn(); return; }
    const config = await auth();
    if (config.mode === 'development') {
      access.innerHTML = '<div class="alert warn">Developer fixture mode is enabled. Real account login is disabled in this explicit test mode.</div><a class="button" href="/dev-login">Open developer identities</a>';
      return;
    }
    access.innerHTML = `<h2>Welcome to EV Charging Lab</h2><p>Sign in to your organization or create your account to start a new workspace.</p>
      <div class="actions"><button class="button primary" id="account-signin">Sign in with email</button><button class="button" id="account-signup">Create account</button></div>
      <hr style="margin:28px 0;border:0;border-top:1px solid var(--border)"><div class="actions">${['google','github'].map(provider => `<button class="button" id="account-${provider}" ${config.providers.includes(provider) ? '' : 'disabled aria-describedby="provider-setup"'}>Continue with ${provider === 'google' ? 'Google' : 'GitHub'}</button>`).join('')}</div>
      ${config.providers.length < 2 ? '<p class="muted" id="provider-setup">Some social providers need their OAuth app credentials before they can be used.</p>' : ''}
      <p class="muted">Email verification protects your account. Administrators set up two-factor authentication before creating or opening their workspace. Password recovery is available on the secure sign-in page.</p><p id="account-status" role="status"></p>`;
    const action = (id: string, options = {}) => document.getElementById(id)?.addEventListener('click', () => {
      signIn(options).catch(() => { document.getElementById('account-status')!.textContent = 'Sign-in is unavailable. Please try again.'; });
    });
    action('account-signin'); action('account-signup', { register: true });
    for (const provider of config.providers) action('account-' + provider, { provider });
  } catch(error) {
    access.textContent = error instanceof Error ? error.message : 'Sign-in is unavailable.';
    access.className = 'alert bad';
    const link = document.createElement('a'); link.href = '/login'; link.textContent = ' Return to sign in'; access.append(link);
  }
}
void boot();
