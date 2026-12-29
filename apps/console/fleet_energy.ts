import {onCurrentAuthUnavailable} from './auth.js';
import {api} from './context.js';
import {mountEnergySimulation, type EnergySimulationController} from './energy_simulation.js';

type Request = (path: string) => Promise<any>;
type Site = {id: string; name: string; revision: number; source: string; archivedAt: string | null; stationCount: number};
type Connector = {id: string; label: string; limitW: number};
type Snapshot = {site: Site; connectors: Connector[]; snapshotAt: string};

export const energyPanel = () => `
<details class="card" id="fleet-energy">
  <summary>Simulate EV arrivals and site power</summary>
  <p>Plan with saved virtual connector ratings. The timeline stays in this tab and sends no charging commands.</p>
  <div class="field"><label for="energy-site">Virtual site</label>
    <select id="energy-site" disabled><option value="">Choose a site</option></select>
  </div>
  <div class="actions">
    <button type="button" class="button" id="energy-refresh">Refresh site snapshot</button>
    <button type="button" class="button" id="energy-more" hidden>More sites</button>
  </div>
  <p id="energy-source-status" role="status" tabindex="-1"></p>
  <div id="energy-workspace"></div>
</details>`;

class PlanningAccessError extends Error {}

function checkPage(page: any, revision: string, allowNext = false) {
  const scope = '/v1/workspaces/' + page?.scope?.workspaceId + '/environments/' + page?.scope?.environmentId;
  if (scope !== api) throw new PlanningAccessError('This inventory is outside the current workspace. Refresh site access.');
  const source = Array.isArray(page.sources) && page.sources.length === 1 ? page.sources[0] : null;
  const next = typeof page.nextCursor === 'string' && page.nextCursor.length > 0 && page.nextCursor.length <= 64;
  if (page.revision !== revision || page.completeness !== 'Complete' ||
      page.query?.source !== 'Simulated' || source?.source !== 'Simulated' || source.status !== 'Available' ||
      source.matchedCount !== page.matchedCount || !Number.isSafeInteger(page.matchedCount) ||
      !Array.isArray(page.items) || page.matchedCount < page.items.length ||
      (page.nextCursor !== null && (!allowNext || !next || page.matchedCount <= page.items.length)) ||
      (!allowNext && (page.returnedCount !== page.items.length || page.matchedCount !== page.items.length))) {
    throw new Error('A complete virtual inventory is required. Refresh the site snapshot.');
  }
}

function connector(row: any, siteId: string): Connector {
  const evse = row.topology?.evses?.[0];
  const port = evse?.connectors?.[0];
  const limitW = Math.floor(port?.maxPowerKw * 1000);
  if (row.source !== 'Simulated' || row.siteId !== siteId || row.archivedAt !== null ||
      row.definitionState !== 'Available' || row.topology?.state !== 'SavedDefinition' ||
      row.protocol !== 'OCPP 1.6J' || !row.targetName || !row.targetRevisionId ||
      row.topology.evses.length !== 1 || evse.evseId !== 1 || evse.connectors.length !== 1 ||
      port.connectorId !== 1 || port.powerUnit !== 'kW' || typeof port.maxPowerKw !== 'number' ||
      !Number.isInteger(limitW) || limitW < 1 || limitW > 1000000 ||
      typeof row.id !== 'string' || !row.id || typeof row.identity !== 'string') {
    throw new Error('Check the saved virtual model and internal target for each station at this site.');
  }
  return {id: row.id, label: row.identity + ' · ' + row.connectionState, limitW};
}

async function verifyPlanner(request: Request, principal: string) {
  const [session, environment] = await Promise.all([request('/api/auth/session'), request(api)]);
  const scope = '/v1/workspaces/' + environment?.workspaceId + '/environments/' + environment?.environmentId;
  if (session?.identity !== principal || scope !== api ||
      !['Operator', 'Administrator'].includes(environment?.role)) {
    throw new PlanningAccessError('Sign in with current Operator or Administrator access to plan a simulation.');
  }
}

async function snapshot(request: Request, principal: string, site: Site, isCurrent: () => boolean): Promise<Snapshot | undefined> {
  const filters = new URLSearchParams({siteId: site.id, source: 'Simulated', sort: 'identity-asc', limit: '10'});
  const inventory = await request(api + '/inventory/stations?' + filters);
  if (!isCurrent()) return;
  if (inventory?.nextCursor) throw new Error('Use a virtual site with at most 10 stations for this simulation.');
  checkPage(inventory, 'local-fleet-inventory@1');
  if (inventory.query.siteId !== site.id || inventory.query.sort !== 'identity-asc' ||
      inventory.query.limit !== 10 || ['q', 'connection', 'tag', 'targetRevisionId', 'modelRevisionId'].some(key => inventory.query[key])) {
    throw new Error('The virtual inventory does not match this site query. Refresh the site snapshot.');
  }
  if (!inventory.items.length) {
    throw new Error('Assign virtual stations to the selected site, then refresh.');
  }
  if (inventory.items.length > 10 || inventory.items.length !== site.stationCount) {
    throw new Error('The station count changed. Refresh the site snapshot.');
  }
  const connectors = inventory.items.map((row: any) => connector(row, site.id));
  if (new Set(connectors.map((item: Connector) => item.id)).size !== connectors.length) {
    throw new Error('The station snapshot contains duplicate identities. Refresh the site.');
  }
  const current = await request(api + '/sites/' + encodeURIComponent(site.id));
  if (!isCurrent()) return;
  if (current?.id !== site.id || current.scope?.workspaceId !== inventory.scope.workspaceId ||
      current.scope?.environmentId !== inventory.scope.environmentId) {
    throw new PlanningAccessError('This site is outside the current scope. Refresh site access.');
  }
  if (current.revision !== site.revision || current.archivedAt !== null ||
      current.source !== 'Simulated' || current.stationCount !== connectors.length) {
    throw new Error('The site changed while loading. Refresh the site snapshot.');
  }
  await verifyPlanner(request, principal);
  return {site, connectors, snapshotAt: inventory.evaluatedAt};
}

export function bindFleetEnergy(request: Request, principal: string) {
  const panel = document.querySelector<HTMLDetailsElement>('#fleet-energy');
  if (!panel || !principal) return;
  const select = panel.querySelector<HTMLSelectElement>('#energy-site')!;
  const more = panel.querySelector<HTMLButtonElement>('#energy-more')!;
  const refresh = panel.querySelector<HTMLButtonElement>('#energy-refresh')!;
  const status = panel.querySelector<HTMLElement>('#energy-source-status')!;
  const workspace = panel.querySelector<HTMLElement>('#energy-workspace')!;
  let sites: Site[] = [];
  let nextCursor: string | null = null;
  let generation = 0;
  let mounted: EnergySimulationController | undefined;
  const clear = () => {
    generation++;
    mounted?.dispose();
    mounted = undefined;
    workspace.replaceChildren();
    status.textContent = '';
  };
  const active = (version: number) => version === generation && panel.open && panel.isConnected;
  const load = async (reloadSites: boolean, cursor: string | null = null) => {
    const selected = select.value;
    const trigger = document.activeElement;
    clear();
    const version = generation;
    status.textContent = 'Checking site access and saved configurations…';
    try {
      if (reloadSites) {
        select.disabled = true;
        more.hidden = true;
        select.replaceChildren(new Option('Choose a site', ''));
        sites = [];
        nextCursor = null;
        await verifyPlanner(request, principal);
        if (!active(version)) return;
        const query = new URLSearchParams({source:'Simulated',limit:'200',sort:'name-asc'});
        if (cursor) query.set('cursor', cursor);
        const page = await request(api + '/sites?' + query);
        if (!active(version)) return;
        checkPage(page, 'local-virtual-sites@1', true);
        if (page.query.sort !== 'name-asc' || page.query.limit !== 200 || page.query.favoritesOnly ||
            page.query.includeArchived || page.query.hasCoordinates != null ||
            ['q', 'connection', 'countryCode', 'operatorLabel'].some(key => page.query[key]) ||
            (!cursor && !page.nextCursor && page.matchedCount !== page.items.length) ||
            page.items.length > 200 || page.items.some((site: Site) => !site || site.source !== 'Simulated' ||
            site.archivedAt !== null || typeof site.id !== 'string' || !site.id || typeof site.name !== 'string' ||
            !Number.isSafeInteger(site.revision) || site.revision < 1 ||
            !Number.isSafeInteger(site.stationCount) || site.stationCount < 0) ||
            new Set(page.items.map((site: Site) => site.id)).size !== page.items.length) {
          throw new Error('The virtual site list is inconsistent. Refresh the site snapshot.');
        }
        nextCursor = page.nextCursor;
        more.hidden = !nextCursor;
        sites = page.items;
        for (const site of sites) select.add(new Option(site.name, site.id));
        select.disabled = !sites.length;
        if (sites.some(site => site.id === selected)) select.value = selected;
      } else {
        await verifyPlanner(request, principal);
        if (!active(version)) return;
      }
      const site = sites.find(item => item.id === select.value);
      if (!site) {
        status.textContent = sites.length ? 'Choose a site for the simulation.' : 'Create a virtual site and assign stations, then refresh.';
        return;
      }
      const source = await snapshot(request, principal, site, () => active(version));
      if (!active(version) || !source) return;
      mounted = mountEnergySimulation(workspace, {
        scopeKey: JSON.stringify([api, principal]), access: 'Planner',
        snapshotAt: source.snapshotAt, site: {id: site.id, label: site.name, revision: site.revision},
        connectors: source.connectors
      });
      status.textContent = 'Using the saved configuration at ' + source.snapshotAt + '. Refresh to use newer changes.';
    } catch (error) {
      if (!active(version)) return;
      const code = (error as {status?: number})?.status;
      const denied = error instanceof PlanningAccessError || code === 401 || code === 403 || code === 404;
      if (denied) reset();
      else clear();
      status.textContent = denied && !(error instanceof PlanningAccessError)
        ? 'Current site access is unavailable. Refresh the site snapshot after access is restored.'
        : error instanceof Error ? error.message : 'The site is unavailable. Refresh to try again.';
      if (document.activeElement === trigger || document.activeElement === document.body) status.focus();
    }
  };
  const reset = () => {
    clear();
    sites = [];
    nextCursor = null;
    more.hidden = true;
    select.replaceChildren(new Option('Choose a site', ''));
    select.disabled = true;
  };
  const unsubscribe = onCurrentAuthUnavailable(reset);
  window.addEventListener('pagehide', () => { unsubscribe(); reset(); }, {once: true});
  panel.ontoggle = () => { if (panel.open) void load(true); else reset(); };
  select.onchange = () => void load(false);
  refresh.onclick = () => void load(true);
  more.onclick = () => { if (nextCursor) void load(true, nextCursor); };
}
