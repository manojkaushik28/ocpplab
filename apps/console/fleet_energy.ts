import {onCurrentAuthUnavailable} from './auth.js';
import {api} from './context.js';
import {mountEnergySimulation, type EnergySimulationController} from './energy_simulation.js';

type Request = (path: string) => Promise<any>;
type Site = {id: string; name: string; revision: number; source: string; archivedAt: string | null};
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
  <p id="energy-source-status" role="status"></p>
  <div id="energy-workspace"></div>
</details>`;

function checkPage(page: any, revision: string, allowNext = false) {
  const scope = '/v1/workspaces/' + page.scope?.workspaceId + '/environments/' + page.scope?.environmentId;
  if (scope !== api || page.revision !== revision || page.completeness !== 'Complete' ||
      page.query?.source !== 'Simulated' || !Array.isArray(page.items) ||
      (!allowNext && (page.nextCursor !== null || page.matchedCount !== page.items.length))) {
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
  const scope = '/v1/workspaces/' + environment.workspaceId + '/environments/' + environment.environmentId;
  if (session.identity !== principal || scope !== api ||
      !['Operator', 'Administrator'].includes(environment.role)) {
    throw new Error('Sign in with current Operator access to plan a simulation.');
  }
}

async function snapshot(request: Request, principal: string, site: Site): Promise<Snapshot> {
  const filters = new URLSearchParams({siteId: site.id, source: 'Simulated', sort: 'identity-asc', limit: '10'});
  const inventory = await request(api + '/inventory/stations?' + filters);
  if (inventory.nextCursor) throw new Error('Use a virtual site with at most 10 stations for this simulation.');
  checkPage(inventory, 'local-fleet-inventory@1');
  if (inventory.query.siteId !== site.id || !inventory.items.length) {
    throw new Error('Assign virtual stations to the selected site, then refresh.');
  }
  const connectors = inventory.items.map((row: any) => connector(row, site.id));
  if (new Set(connectors.map((item: Connector) => item.id)).size !== connectors.length) {
    throw new Error('The station snapshot contains duplicate identities. Refresh the site.');
  }
  const current = await request(api + '/sites/' + encodeURIComponent(site.id));
  if (current.id !== site.id || current.revision !== site.revision || current.archivedAt !== null ||
      current.source !== 'Simulated' || current.stationCount !== connectors.length ||
      current.scope?.workspaceId !== inventory.scope.workspaceId ||
      current.scope?.environmentId !== inventory.scope.environmentId) {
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
    clear();
    const version = generation;
    status.textContent = 'Checking site access and saved configurations…';
    try {
      if (reloadSites) {
        select.disabled = true;
        more.hidden = true;
        sites = [];
        nextCursor = null;
        await verifyPlanner(request, principal);
        if (!active(version)) return;
        const query = new URLSearchParams({source:'Simulated',limit:'200',sort:'name-asc'});
        if (cursor) query.set('cursor', cursor);
        const page = await request(api + '/sites?' + query);
        if (!active(version)) return;
        checkPage(page, 'local-virtual-sites@1', true);
        nextCursor = page.nextCursor;
        more.hidden = !nextCursor;
        sites = page.items.filter((site: Site) => site.source === 'Simulated' && site.archivedAt === null);
        select.replaceChildren(new Option('Choose a site', ''));
        for (const site of sites) select.add(new Option(site.name, site.id));
        select.disabled = !sites.length;
        if (sites.some(site => site.id === selected)) select.value = selected;
      }
      const site = sites.find(item => item.id === select.value);
      if (!site) {
        status.textContent = sites.length ? 'Choose a site for the simulation.' : 'Create a virtual site and assign stations, then refresh.';
        return;
      }
      const source = await snapshot(request, principal, site);
      if (!active(version)) return;
      mounted = mountEnergySimulation(workspace, {
        scopeKey: JSON.stringify([api, principal]), access: 'Planner',
        snapshotAt: source.snapshotAt, site: {id: site.id, label: site.name, revision: site.revision},
        connectors: source.connectors
      });
      status.textContent = 'Using the saved configuration at ' + source.snapshotAt + '. Refresh to use newer changes.';
    } catch (error) {
      if (!active(version)) return;
      clear();
      status.textContent = error instanceof Error ? error.message : 'The site is unavailable. Refresh to try again.';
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
