import { sampleFrames, sampleStages, type SampleFrame } from '../../../packages/test-fixtures/charging.js';

export function escapeHtml(value: unknown): string {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export function statusBadge(label: string, tone = ''): string {
  return `<span class="badge ${tone}">${escapeHtml(label)}</span>`;
}

const root = document.querySelector<HTMLElement>('[data-demo-root]');
const actions: number[] = [];
let playing = false;
let stage = 0;
let failure = false;
let mounted = false;
let returnFocus: HTMLElement | null = null;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function enqueue(action: number): void { if (actions.length < 32) actions.push(action); }
function pausePreview(): void { actions.length = 0; enqueue(2); }
function previewUnavailable(): void {
  if (!root || mounted) return;
  root.querySelector<HTMLElement>('[data-demo-error]')!.hidden = false;
  root.querySelectorAll<HTMLInputElement | HTMLButtonElement>('[data-demo-action], [data-failure-toggle], .finding').forEach(el => { el.disabled = true; });
}

function updateFindings(failed: boolean): void {
  document.querySelectorAll<HTMLElement>('[data-meter-finding]').forEach(finding => {
    finding.innerHTML = `${statusBadge(failed ? '✕ Fail' : '✓ Pass', failed ? 'bad' : 'good')}<span><strong>Energy matches the expected sample</strong><small>Expected ${failed ? '150' : '123'} Wh · Observed 123 Wh</small></span><span aria-hidden="true">→</span>`;
    finding.dataset.failed = String(failed);
  });
  document.querySelectorAll<HTMLAnchorElement>('[data-sample-report]').forEach(el => { el.href = failed ? '/sample-report?failure=1' : '/sample-report'; });
  document.querySelectorAll<HTMLInputElement>('[data-failure-toggle]').forEach(el => { el.checked = failed; });
}

function frameMarkup(frame: SampleFrame): string {
  const pair = sampleFrames.find(f => f.id !== frame.id && f.wire[1] === frame.wire[1]);
  return `<div class="actions" style="margin-bottom:18px">${statusBadge('Synthetic example', 'accent')}${statusBadge('OCPP 1.6J sample')}</div><dl><div class="kv"><dt>Direction</dt><dd>${escapeHtml(frame.direction)}</dd></div><div class="kv"><dt>Logical time</dt><dd>${frame.time}</dd></div><div class="kv"><dt>Correlation</dt><dd class="mono">${escapeHtml(frame.wire[1])}</dd></div></dl>${frame.action === 'MeterValues' ? `<div class="alert ${failure ? 'bad' : ''}" style="margin:18px 0">Expected ${failure ? '150' : '123'} Wh · Observed 123 Wh. ${failure ? 'The illustrative energy assertion fails.' : 'The illustrative energy assertion passes.'}</div>` : ''}<div class="code-action"><span>${escapeHtml(frame.action)} · ${frame.wire[0] === 2 ? 'CALL' : 'CALLRESULT'}</span><button class="button small" data-copy-frame="${frame.id}">Copy JSON</button></div><pre tabindex="0" aria-label="${escapeHtml(frame.action)} JSON frame">${escapeHtml(JSON.stringify(frame.wire, null, 2))}</pre>${pair ? `<h3 style="font-size:15px;margin-top:22px">Correlated ${pair.wire[0] === 2 ? 'request' : 'response'}</h3><pre tabindex="0" aria-label="Correlated JSON frame">${escapeHtml(JSON.stringify(pair.wire, null, 2))}</pre>` : ''}<p class="muted" style="font-size:11px">Original illustrative fixture · No live capture, schema verdict or certification claim.</p><p role="status" aria-live="polite" data-copy-status></p>`;
}

export function openFrame(id: string, trigger?: HTMLElement): void {
  const frame = sampleFrames.find(f => f.id === id);
  const dialog = document.querySelector<HTMLDialogElement>('#frame-dialog');
  if (!frame || !dialog) return;
  pausePreview();
  returnFocus = trigger || (document.activeElement as HTMLElement);
  document.querySelector('#frame-dialog-title')!.textContent = frame.action;
  document.querySelector('#frame-dialog-body')!.innerHTML = frameMarkup(frame);
  if (!dialog.open) dialog.showModal();
  dialog.querySelector<HTMLButtonElement>('[data-close-dialog]')?.focus();
}

function render(nextStage: number, nextPlaying: number, nextFailure: number): void {
  if (!root) return;
  root.querySelectorAll<HTMLInputElement | HTMLButtonElement>('[data-demo-action], [data-failure-toggle], .finding').forEach(el => { el.disabled = false; });
  const motionNote = root.querySelector<HTMLElement>('[data-motion-note]');
  if (motionNote) motionNote.hidden = !reducedMotion.matches;
  stage = Math.max(0, Math.min(5, Math.trunc(nextStage)));
  playing = nextPlaying === 1;
  failure = nextFailure === 1;
  const data = sampleStages[stage];
  const messageList = root.querySelector<HTMLElement>('[data-demo-messages]')!;
  const following = messageList.scrollHeight - messageList.scrollTop - messageList.clientHeight < 30;
  const text = (selector: string, value: string) => {
    const node = root.querySelector(selector); if (node) node.textContent = value;
  };
  text('[data-demo-status]', `● ${data.status}`);
  text('[data-demo-power]', data.power);
  text('[data-demo-energy]', data.energy);
  text('[data-demo-time]', data.time);
  text('[data-demo-count]', String(data.count));
  text('[data-demo-session]', data.session);
  text('[data-demo-description]', data.detail);
  const play = root.querySelector<HTMLButtonElement>('[data-play]')!;
  play.disabled = reducedMotion.matches;
  play.dataset.demoAction = playing ? '2' : '1';
  play.querySelector('span')!.textContent = playing ? 'Pause' : stage === 5 ? 'Replay workflow' : 'Play workflow';
  play.setAttribute('aria-pressed', String(playing));
  root.querySelector<HTMLButtonElement>('[data-step]')!.disabled = stage === 5;
  root.querySelectorAll<HTMLButtonElement>('.step-button').forEach((el, i) => {
    if (i === stage) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
  });
  root.querySelectorAll<HTMLElement>('[data-frame-stage]').forEach(el => { el.hidden = Number(el.dataset.frameStage) > Math.min(stage, 4); });
  if (following) messageList.scrollTop = messageList.scrollHeight;
  const reportLink = root.querySelector<HTMLAnchorElement>('.demo-explanation a');
  if (reportLink?.getAttribute('href')?.startsWith('/sample-report')) reportLink.href = failure ? '/sample-report?failure=1' : '/sample-report';
  root.querySelectorAll('.energy-bars i').forEach((el, i) => el.classList.toggle('on', stage >= 3 && i < 30));
  updateFindings(failure);
  const bootFinding = root.querySelector<HTMLButtonElement>('.finding[data-open-frame="boot-result"]');
  if (bootFinding) {
    bootFinding.querySelector('.badge')!.className = 'badge good';
    bootFinding.querySelector('.badge')!.textContent = '✓ Pass';
    bootFinding.querySelector('small')!.textContent = 'Expected Accepted · Observed Accepted';
  }
  const meterFinding = root.querySelector<HTMLButtonElement>('[data-meter-finding]');
  if (meterFinding) {
    meterFinding.disabled = stage < 3;
    if (stage < 3) {
      meterFinding.querySelector('.badge')!.className = 'badge';
      meterFinding.querySelector('.badge')!.textContent = 'Pending';
      meterFinding.querySelector('small')!.textContent = 'Step through Meter to inspect the observed energy.';
    }
  }
  const stopFinding = root.querySelector<HTMLButtonElement>('.finding[data-open-frame="stop-result"]');
  if (stopFinding) {
    stopFinding.disabled = stage < 4;
    stopFinding.querySelector('.badge')!.className = stage < 4 ? 'badge' : 'badge good';
    stopFinding.querySelector('.badge')!.textContent = stage < 4 ? 'Pending' : '✓ Pass';
    stopFinding.querySelector('small')!.textContent = stage < 4 ? 'Step through Stop to inspect the acknowledgment.' : 'Sample session completed · No live transport';
  }
  text('[data-demo-announcement]', `${data.name}. ${data.detail}${failure ? ' The sample energy check fails.' : ''}`);
  root.querySelector<HTMLElement>('[data-demo-error]')!.hidden = true;
  mounted = true;
}

function setupTheme(): void {
  try {
    const saved = localStorage.getItem('evlab-theme');
    if (saved === 'dark' || saved === 'light') document.documentElement.dataset.theme = saved;
    else if (matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.dataset.theme = 'dark';
  } catch { /* Theme remains usable with storage disabled. */ }
  const label = () => document.querySelectorAll('[data-theme-toggle]').forEach(el => el.setAttribute('aria-label', `Use ${document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'} theme`));
  label();
  document.querySelectorAll('[data-theme-toggle]').forEach(el => el.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('evlab-theme', theme); } catch { /* Preference is optional. */ }
    label();
  }));
}

async function login(identity: string, trigger: HTMLButtonElement): Promise<void> {
  const status = document.querySelector<HTMLElement>('#login-status')!;
  document.querySelectorAll<HTMLButtonElement>('[data-identity]').forEach(b => { b.disabled = true; });
  status.textContent = 'Opening your local workspace…';
  try {
    const response = await fetch('/api/dev/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identity }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Local access is unavailable.');
    const intent = new URLSearchParams(location.search).get('intent');
    location.assign(`/w/pilot/e/local/${intent === 'new-station' ? 'stations/new' : 'overview'}`);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'The local service could not be reached. Try again.';
    status.className = 'alert bad';
    document.querySelectorAll<HTMLButtonElement>('[data-identity]').forEach(b => { b.disabled = false; });
    trigger.focus();
  }
}

// Customer examples remain selectable without JavaScript or clipboard permission.
for (const copy of document.querySelectorAll<HTMLButtonElement>('[data-copy-example]')) {
  const source = document.getElementById(copy.dataset.copyExample || '');
  if (!source || typeof navigator.clipboard?.writeText !== 'function') continue;
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    const status = copy.parentElement?.querySelector<HTMLElement>('[data-example-status]');
    copy.disabled = true;
    if (status) status.textContent = 'Copying…';
    try {
      await navigator.clipboard.writeText(source.textContent || '');
      if (status) status.textContent = 'Example copied.';
    } catch {
      if (status) status.textContent = 'Copy is unavailable. Select and copy the example above.';
    } finally { copy.disabled = false; }
  });
}

setupTheme();
const menuButton = document.querySelector<HTMLButtonElement>('#menu-toggle');
const navigation = document.querySelector<HTMLElement>('#public-navigation');
const collapsedNavigation = matchMedia('(max-width: 800px)');
const navigationSlot = document.createComment('Public navigation desktop position');
navigation?.before(navigationSlot);
function setNavigationOpen(open: boolean): void {
  if (!menuButton || !navigation) return;
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  navigation.classList.toggle('open', open);
}
function arrangeNavigation(): void {
  if (!menuButton || !navigation) return;
  const navigationHadFocus = navigation.contains(document.activeElement);
  const triggerHadFocus = document.activeElement === menuButton;
  setNavigationOpen(false);
  // Keep the disclosure links immediately after their trigger in mobile tab order.
  // The desktop slot preserves the existing inline layout and navigation order.
  if (collapsedNavigation.matches) {
    menuButton.after(navigation);
    if (navigationHadFocus) menuButton.focus();
  } else {
    navigationSlot.after(navigation);
    if (triggerHadFocus) navigation.querySelector<HTMLAnchorElement>('a[href]')?.focus();
  }
}
arrangeNavigation();
collapsedNavigation.addEventListener('change', arrangeNavigation);
menuButton?.addEventListener('click', () => {
  if (collapsedNavigation.matches) setNavigationOpen(menuButton.getAttribute('aria-expanded') !== 'true');
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuButton?.getAttribute('aria-expanded') === 'true') {
    setNavigationOpen(false); menuButton.focus();
  }
});
document.querySelector<HTMLDialogElement>('#frame-dialog')?.addEventListener('close', () => { if (returnFocus?.isConnected) returnFocus.focus(); });
document.addEventListener('click', async event => {
  const target = (event.target as Element).closest<HTMLElement>('button,a');
  if (!target) return;
  if (target.dataset.demoAction) enqueue(Number(target.dataset.demoAction));
  if (target.dataset.openFrame) openFrame(target.dataset.openFrame, target);
  if (target.hasAttribute('data-close-dialog')) document.querySelector<HTMLDialogElement>('#frame-dialog')?.close();
  if (target.hasAttribute('data-print')) window.print();
  if (target.dataset.identity) await login(target.dataset.identity, target as HTMLButtonElement);
  if (target.dataset.copyFrame) {
    const frame = sampleFrames.find(f => f.id === target.dataset.copyFrame);
    if (frame) {
      try { await navigator.clipboard.writeText(JSON.stringify(frame.wire, null, 2)); document.querySelector('[data-copy-status]')!.textContent = 'JSON copied.'; }
      catch { document.querySelector('[data-copy-status]')!.textContent = 'Copy is unavailable. Select and copy the JSON above.'; }
    }
  }
});
document.addEventListener('change', event => {
  const el = event.target as HTMLInputElement;
  if (!el.matches('[data-failure-toggle]')) return;
  if (root) enqueue(5); else { failure = el.checked; updateFindings(failure); }
});
if (new URLSearchParams(location.search).get('failure') === '1' && !root) { failure = true; updateFindings(true); }
document.addEventListener('visibilitychange', () => { if (document.hidden) pausePreview(); });
reducedMotion.addEventListener('change', () => { pausePreview(); });

if (root) {
  const list = root.querySelector<HTMLElement>('[data-demo-messages]')!;
  list.innerHTML = sampleFrames.map(f => `<button class="message-row" data-open-frame="${f.id}" data-frame-stage="${f.stage}"${f.stage ? ' hidden' : ''}><span>${f.time}</span><span><strong>${f.action}</strong><small>${escapeHtml(f.summary)}</small></span><span aria-hidden="true">↗</span></button>`).join('');
  (window as unknown as { __ffiImports: Record<string, unknown> }).__ffiImports = {
    labInitialStage: () => reducedMotion.matches ? 5 : 0,
    labAction: () => actions.shift() || 0,
    labRender: render
  };
  const engine = document.createElement('script');
  engine.src = '/assets/perry-demo.js';
  engine.addEventListener('error', previewUnavailable);
  document.head.append(engine);
  if (new URLSearchParams(location.search).get('failure') === '1') enqueue(5);
  setTimeout(previewUnavailable, 5000);
}

// The reference is useful without JavaScript; enhancement only filters its original DTOs.
const referenceFilter=document.querySelector<HTMLInputElement>('#api-operation-filter');
if(referenceFilter){
 const operations=Array.from(document.querySelectorAll<HTMLDetailsElement>('[data-api-operation]'));
 const groups=Array.from(document.querySelectorAll<HTMLElement>('.api-reference-group'));
 const count=document.querySelector<HTMLElement>('#api-operation-count')!;
 const filter=()=>{
  const query=referenceFilter.value.trim().toLowerCase();let visible=0;
  for(const operation of operations){operation.hidden=!(operation.dataset.search||'').includes(query);if(!operation.hidden)visible++;}
  for(const group of groups)group.hidden=!Array.from(group.querySelectorAll<HTMLElement>('[data-api-operation]')).some(operation=>!operation.hidden);
  count.textContent=`Showing ${visible} of ${operations.length} operations.`;
 };
 const revealTarget=()=>{
  let id:string;try{id=decodeURIComponent(location.hash.slice(1));}catch{return;}
  if(!/^(operation|group)-[a-z0-9-]+$/.test(id))return;
  const target=document.getElementById(id);if(!target)return;
  referenceFilter.value='';filter();
  if(target instanceof HTMLDetailsElement){target.open=true;target.querySelector('summary')?.focus({preventScroll:true});}
  target.scrollIntoView({block:'start',behavior:reducedMotion.matches?'instant':'smooth'});
 };
 document.querySelector<HTMLElement>('[data-api-reference-filter]')!.hidden=false;
 referenceFilter.addEventListener('input',filter);window.addEventListener('hashchange',revealTarget);filter();revealTarget();
}
