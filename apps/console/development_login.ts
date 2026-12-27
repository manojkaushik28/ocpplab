const access = document.querySelector<HTMLElement>('#local-access');

async function loadLocalAccess(): Promise<void> {
  if (!access) return;
  try {
    const response = await fetch('/api/status');
    const status = await response.json();
    if (!response.ok || status.controlApi !== 'available') {
      access.innerHTML = '<div class="alert warn">The native local API is not connected to this preview. Start the local development stack to use persisted station records.</div><p><a class="button" href="/demo/workspace/overview">Explore the synthetic workspace</a></p>';
      return;
    }
    access.innerHTML = `<div class="alert warn">Local development identities only. This does not create a customer account.</div>
      <form id="local-login-form" style="margin-top:24px">
        <div class="field"><label for="local-identity">Development identity</label>
        <select id="local-identity"><option value="engineer">Engineer · Operator</option><option value="admin">Admin · Administrator</option><option value="viewer">Viewer · Read only</option></select></div>
        <button class="button primary" type="submit">Enter local workspace</button>
        <p id="login-status" role="status" aria-live="polite"></p>
      </form>`;
    document.querySelector('#local-login-form')?.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = document.querySelector<HTMLButtonElement>('#local-login-form button')!;
      const message = document.querySelector<HTMLElement>('#login-status')!;
      submit.disabled = true;
      message.textContent = 'Opening the local workspace…';
      try {
        const result = await fetch('/api/dev/session', { method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identity: document.querySelector<HTMLSelectElement>('#local-identity')!.value }) });
        const data = await result.json();
        if (!result.ok) throw new Error(data.error?.message || 'Local access could not be created.');
        location.assign('/w/pilot/e/local/overview');
      } catch (error) {
        message.textContent = error instanceof Error ? error.message : 'The local service is unavailable.';
        message.className = 'alert bad';
        submit.disabled = false;
      }
    });
  } catch {
    access.textContent = 'The local service is unavailable. Refresh after starting the local stack.';
    access.className = 'alert bad';
  }
}

void loadLocalAccess();
