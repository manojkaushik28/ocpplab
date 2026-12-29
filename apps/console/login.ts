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
    const providers = ['google','github'].filter(provider => config.providers.includes(provider));
    access.innerHTML = `<div class="actions">
      <button class="button primary" id="account-signin">Sign in with email</button>
      ${providers.map(provider => `<button class="button" id="account-${provider}">Continue with ${provider === 'google' ? 'Google' : 'GitHub'}</button>`).join('')}
      </div>
      <p class="access-help">Forgot your password? Select email sign-in to reset it.</p>
      <div class="access-signup"><span>New to EV Lab?</span><button class="button" id="account-signup">Create account</button></div>
      <p id="account-status" role="status"></p>`;
    const buttons = access.querySelectorAll<HTMLButtonElement>('button');
    const status = document.getElementById('account-status')!;
    const action = (id: string, options = {}) => document.getElementById(id)?.addEventListener('click', async () => {
      buttons.forEach(button => button.disabled = true);
      status.textContent = 'Opening secure sign-in…';
      try {
        await signIn(options);
      } catch {
        buttons.forEach(button => button.disabled = false);
        status.textContent = 'Sign-in is unavailable. Please try again.';
        document.getElementById(id)?.focus();
      }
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
