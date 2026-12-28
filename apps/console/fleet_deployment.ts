import {api, base} from './context.js';
import {escapeHtml as escape} from '../website/src/bridge.js';

type Request = (path: string, options?: RequestInit) => Promise<any>;
type Choice = {id: string; name: string; revision?: number; revisionId?: string};
const endpoint = () => api + '/fleet/deployments';

export const deploymentPanel = () => `
 <details class="card" id="deployment-panel">
  <summary>Deploy virtual stations</summary>
  <p>Preview up to 10 station configurations. A separate run connects each station.</p>
  <form id="deployment-form">
   <label>Site<select name="site" required></select></label>
   <label>Model revision<select name="model" required></select></label>
   <label>Internal target<select name="target" required></select></label>
   <label>Identity prefix<input name="prefix" maxlength="61" pattern="[A-Za-z0-9][A-Za-z0-9_.\\-]*" required></label>
   <label>Stations<input name="count" type="number" min="1" max="10" value="1" required></label>
   <button type="submit">Preview identities</button>
   <button type="button" disabled id="deployment-start">Create stations</button>
  </form>
  <p id="deployment-status" role="status"></p>
  <div id="deployment-result"></div>
  <form id="deployment-open">
   <label>Deployment ID<input name="id" maxlength="128" required></label>
   <button type="submit">Open deployment</button>
  </form>
 </details>`;

export function bindDeployment(request: Request) {
  const panel = document.querySelector<HTMLDetailsElement>('#deployment-panel');
  if (!panel) return;
  const form = panel.querySelector<HTMLFormElement>('#deployment-form')!;
  const lookup = panel.querySelector<HTMLFormElement>('#deployment-open')!;
  const start = panel.querySelector<HTMLButtonElement>('#deployment-start')!;
  const status = panel.querySelector<HTMLElement>('#deployment-status')!;
  const result = panel.querySelector<HTMLElement>('#deployment-result')!;
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let preview: any = null;
  let key = '';
  let loaded = false;
  const live = (version: number) => panel.isConnected && generation === version;
  const post = (path: string, value: unknown, originalKey?: string) => request(endpoint() + path, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', ...(originalKey ? {'Idempotency-Key':originalKey} : {})},
    body: JSON.stringify(value)
  });
  const fail = () => { if (panel.isConnected) status.textContent = 'Could not load the deployment. Check your access and retry.'; };
  const fill = (name: string, options: Choice[]) => {
    const select = form.elements.namedItem(name) as HTMLSelectElement;
    select.replaceChildren(new Option('Select', ''));
    for (const choice of options) {
      const value = choice.revisionId || choice.id;
      const option = new Option(choice.name + ' · ' + value, value);
      option.dataset.revision = String(choice.revision || '');
      select.add(option);
    }
  };
  panel.ontoggle = async () => {
    if (!panel.open || loaded) return;
    try {
      const [sites, models, targets] = await Promise.all(['sites','models','targets'].map(path => request(api + '/' + path)));
      if (!panel.isConnected) return;
      fill('site', sites.items.filter((site: any) => site.archivedAt === null));
      fill('model', models.items.filter((model: any) => model.runtimeCompatible));
      fill('target', targets.items);
      loaded = true;
    } catch { fail(); }
  };
  const reset = () => {
    generation++;
    clearTimeout(timer);
    start.disabled = true;
    preview = null;
    result.replaceChildren();
  };
  form.oninput = reset;
  form.onsubmit = async event => {
    event.preventDefault();
    reset();
    const version = generation;
    const data = new FormData(form);
    const site = form.elements.namedItem('site') as HTMLSelectElement;
    try {
      const value = await post('/preview', {
        prefix: data.get('prefix'), count: Number(data.get('count')), siteId: data.get('site'),
        siteRevision: Number(site.selectedOptions[0].dataset.revision),
        modelRevisionId: data.get('model'), targetRevisionId: data.get('target')
      });
      if (!live(version)) return;
      preview = value;
      key = crypto.randomUUID();
      result.innerHTML = '<ul>' + value.items.map((item: any) =>
        '<li>' + escape(item.identity) + (item.available ? ' · Available' : ' · Already used or reserved') + '</li>').join('') + '</ul>';
      status.textContent = value.onlineSlotsAvailable + ' online slots currently available. Creating stations uses no online slots.';
      start.disabled = !value.ready;
    } catch { if (live(version)) fail(); }
  };

  const render = async (id: string, version: number) => {
    if (!live(version)) return;
    const path = '/' + encodeURIComponent(id);
    const job = await request(endpoint() + path);
    if (!live(version)) return;
    const actions: Record<string, string[]> = {
      Queued: ['pause', 'stop'], Running: ['pause', 'stop'], Paused: ['resume', 'stop'], Partial: ['retry']
    };
    status.textContent = 'Deployment ' + id + ' · ' + job.state;
    result.innerHTML = '<ul>' + job.items.map((item: any) =>
      '<li>' + escape(item.identity) + ' · ' + escape(item.state) +
      (item.errorCode ? ' · ' + escape(item.errorCode) : '') +
      (item.stationId ? ' · <a href="' + base + '/stations/' + encodeURIComponent(item.stationId) + '">Open station</a>' : '') +
      '</li>').join('') + '</ul>';
    for (const action of actions[job.state] || []) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action === 'retry' ? 'Retry failed items' : action[0].toUpperCase() + action.slice(1);
      button.onclick = async () => {
        if (!live(version)) return;
        clearTimeout(timer);
        button.disabled = true;
        try {
          await post(path + '/' + action, {revision: job.revision});
          await render(id, version);
        } catch { if (live(version)) fail(); }
      };
      result.append(button);
    }
    if (job.state === 'Queued' || job.state === 'Running') {
      timer = setTimeout(() => { void render(id, version).catch(fail); }, 1000);
    }
  };
  const open = (id: string) => {
    reset();
    (lookup.elements.namedItem('id') as HTMLInputElement).value = id;
    void render(id, generation).catch(fail);
  };
  lookup.onsubmit = event => {
    event.preventDefault();
    open(String(new FormData(lookup).get('id')));
  };
  start.onclick = async () => {
    if (!preview?.ready || !key) return;
    const version = generation;
    start.disabled = true;
    try {
      const receipt = await post('', {plan: preview.plan, fingerprint: preview.fingerprint}, key);
      if (live(version)) open(receipt.id);
    } catch {
      if (live(version)) {
        status.textContent = 'The submission is uncertain. Retry this same preview to recover the original job.';
        start.disabled = false;
      }
    }
  };
}
