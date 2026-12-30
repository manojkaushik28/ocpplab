import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
export type ScheduleScope = {workspaceId: string; environmentId: string};
export type TickReference = {scheduleId: string; tickAt: string; schedulePresence: 'Returned' | 'OutsideReturnedInventory'; runId: string | null; runHref: string | null};
export type ScheduleRead = {selectedScope: ScheduleScope; observation: JsonRecord; bounds: {scheduleLimit: 100; tickLimit: 100; scheduleBoundaryReached: boolean; tickBoundaryReached: boolean}; tickReferences: TickReference[]};
const states = ['Pending', 'Admitted', 'Skipped', 'Failed'];
const fields = ['id', 'name', 'stationId', 'suiteRevisionId', 'credentialId', 'intervalSeconds', 'enabled', 'revision', 'nextAt', 'lastState', 'lastReason'];
const object = (v: unknown): v is JsonRecord => !!v && typeof v === 'object' && !Array.isArray(v);
const full = (v: string, regex: RegExp) => regex.exec(v)?.[0] === v;
const id = (v: unknown): v is string => typeof v === 'string' && full(v, /^[A-Za-z0-9-]{1,64}$/);
const revision = (v: unknown): v is string => typeof v === 'string' && full(v, /^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/);
const text = (v: unknown, maximum = 2000): v is string => typeof v === 'string' && v.length > 0 && v.length <= maximum;
const keys = (v: JsonRecord, expected: string[]) => Object.keys(v).sort().join(',') === [...expected].sort().join(',');
function requireValue(value: unknown, code = 'INVALID_RESPONSE'): asserts value {
  if (!value) throw new LabError(code, 'Use the scoped bounded schedule observation; admission metadata is not a current run outcome.');
}
function scope(value: unknown): ScheduleScope {
  requireValue(object(value) && keys(value, ['workspaceId', 'environmentId']) && Object.values(value).every(v => typeof v === 'string' && full(v, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  return {...value} as ScheduleScope;
}
function instant(value: unknown): bigint | null {
  if (typeof value !== 'string' || !full(value, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$/)
    || !Number.isFinite(Date.parse(value)) || new Date(value.slice(0, 19) + 'Z').toISOString().slice(0, 19) !== value.slice(0, 19)) return null;
  return BigInt(Date.parse(value)) * 1000n + BigInt((/^\.([0-9]{1,6})/.exec(value.slice(19))?.[1] || '').padEnd(6, '0').slice(3));
}
function checked(value: unknown, selected: ScheduleScope): ScheduleRead {
  requireValue(object(value) && keys(value, ['items', 'ticks', 'misfirePolicy', 'overlapPolicy']) && Array.isArray(value.items) && value.items.length <= 100
    && Array.isArray(value.ticks) && value.ticks.length <= 100 && value.misfirePolicy === 'Skip missed intervals; never catch up in a burst.'
    && value.overlapPolicy === 'Skip while an earlier run of this schedule is queued or running.');
  const seen = new Set<string>();
  for (const row of value.items) {
    requireValue(object(row) && keys(row, fields) && id(row.id) && !seen.has(row.id) && text(row.name, 100) && !!row.name.trim()
      && id(row.stationId) && revision(row.suiteRevisionId) && id(row.credentialId) && Number.isInteger(row.intervalSeconds) && row.intervalSeconds >= 60 && row.intervalSeconds <= 86400
      && typeof row.enabled === 'boolean' && Number.isInteger(row.revision) && row.revision >= 1 && row.revision <= 2147483647 && instant(row.nextAt) !== null
      && (row.lastState === null || states.includes(row.lastState)) && (row.lastReason === null || text(row.lastReason)));
    seen.add(row.id);
  }
  const refs: TickReference[] = []; let prior: bigint | null = null;
  for (const tick of value.ticks) {
    requireValue(object(tick) && keys(tick, ['scheduleId', 'tickAt', 'state', 'runId', 'reason']) && id(tick.scheduleId) && instant(tick.tickAt) !== null
      && states.includes(tick.state) && (tick.runId === null || id(tick.runId)) && (tick.reason === null || text(tick.reason))
      && (tick.state !== 'Admitted' || tick.runId !== null));
    const stamp = instant(tick.tickAt)!; requireValue(prior === null || stamp <= prior); prior = stamp;
    const href = tick.runId === null ? null : `/w/${encodeURIComponent(selected.workspaceId)}/e/${encodeURIComponent(selected.environmentId)}/runs/${encodeURIComponent(tick.runId)}`;
    refs.push({scheduleId: tick.scheduleId, tickAt: tick.tickAt, schedulePresence: seen.has(tick.scheduleId) ? 'Returned' : 'OutsideReturnedInventory', runId: tick.runId, runHref: href});
  }
  return {selectedScope: selected, observation: value, bounds: {scheduleLimit: 100, tickLimit: 100, scheduleBoundaryReached: value.items.length === 100, tickBoundaryReached: value.ticks.length === 100}, tickReferences: refs};
}
export async function readSchedules(lab: Client, selectedScope: ScheduleScope, signal?: AbortSignal): Promise<ScheduleRead> {
  const selected = scope(selectedScope);
  return checked(await lab.call('schedules.list', {signal}), selected);
}
