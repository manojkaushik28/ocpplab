import {LabError, type Client, type JsonRecord} from '@ev-lab/client';
export type RunEventScope = {workspaceId: string; environmentId: string};
export type RunEventRead = {selectedScope: RunEventScope; runId: string; limit: number; page: JsonRecord; lastRunSequence: string | null; lastEventId: string | null};
const types = ['run.created', 'run.queued', 'run.changed', 'run.cancelling', 'run.started', 'run.finished', 'cleanup.finished', 'evidence.gap', 'frame.captured', 'case.finished'];
const states = ['Queued', 'Running', 'Passed', 'Failed', 'TimedOut', 'Cancelled', 'InfrastructureError', 'Skipped'];
const object = (v: unknown): v is JsonRecord => !!v && typeof v === 'object' && !Array.isArray(v);
const full = (v: string, regex: RegExp) => regex.exec(v)?.[0] === v;
const id = (v: unknown): v is string => typeof v === 'string' && full(v, /^[A-Za-z0-9-]{1,64}$/);
const cursor = (v: unknown): v is string => typeof v === 'string' && full(v, /^[a-f0-9-]{36}$/);
const sequence = (v: unknown): v is string => typeof v === 'string' && full(v, /^[1-9][0-9]{0,18}$/) && BigInt(v) <= 9223372036854775807n;
const time = (v: unknown): v is string => typeof v === 'string' && full(v, /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])$/)
  && Number.isFinite(Date.parse(v)) && new Date(v.slice(0, 19) + 'Z').toISOString().slice(0, 19) === v.slice(0, 19);
function requireValue(condition: unknown, code = 'INVALID_RESPONSE'): asserts condition {
  if (!condition) throw new LabError(code, 'Use the original run, scope and opaque event resume cursor; refresh the current run after a gap.');
}
function scope(value: unknown): RunEventScope {
  requireValue(object(value) && Object.keys(value).sort().join(',') === 'environmentId,workspaceId'
    && Object.values(value).every(v => typeof v === 'string' && full(v, /^[A-Za-z0-9_.-]{1,64}$/)), 'VALIDATION_FAILED');
  return {...value} as RunEventScope;
}
function checked(value: unknown, selected: RunEventScope, runId: string, limit: number, requestedCursor: string | null = null,
  previousSequence: string | null = null, previousEvent: string | null = null, bootstrap = false): RunEventRead {
  requireValue(object(value) && Array.isArray(value.items) && value.items.length <= limit && cursor(value.nextCursor)
    && value.nextAfter === value.nextCursor && value.nextCursor !== requestedCursor && value.retentionDays === 7
    && value.delivery === 'poll or bounded SSE batch' && value.ordering === 'Per-run sequence; no cross-run commit order promised'
    && typeof value.gap === 'boolean' && typeof value.snapshotRequired === 'boolean' && value.snapshotRequired === (value.gap || bootstrap)
    && value.historical === true && typeof value.notice === 'string' && value.notice.length > 0 && value.notice.length <= 1000);
  const snapshotUrl = `/v1/workspaces/${encodeURIComponent(selected.workspaceId)}/environments/${encodeURIComponent(selected.environmentId)}/runs/${encodeURIComponent(runId)}`;
  requireValue(value.snapshotUrl === snapshotUrl && (!bootstrap || value.items.length === 0));
  let seq = previousSequence, eventId = previousEvent;
  for (const event of value.items) {
    requireValue(object(event) && event.workspaceId === selected.workspaceId && event.environmentId === selected.environmentId
      && event.runId === runId && event.resourceId === runId && types.includes(event.type) && event.version === 1
      && sequence(event.eventId) && event.sequence === event.eventId && sequence(event.runSequence) && time(event.capturedAt));
    requireValue((seq === null || BigInt(event.runSequence) > BigInt(seq)) && (eventId === null || BigInt(event.eventId) > BigInt(eventId))
      && (seq === null || value.gap || BigInt(event.runSequence) === BigInt(seq) + 1n));
    const payload = event.payload;
    requireValue(object(payload) && payload.runId === runId && object(event.data) && JSON.stringify(event.data) === JSON.stringify(payload)
      && event.kind === (event.type === 'run.queued' ? 'run.created' : event.type.startsWith('run.') ? 'run.changed' : event.type)
      && (!Object.hasOwn(payload, 'state') || states.includes(payload.state)));
    seq = event.runSequence; eventId = event.eventId;
  }
  return {selectedScope: selected, runId, limit, page: value, lastRunSequence: seq, lastEventId: eventId};
}
export async function readRunEvents(lab: Client, selectedScope: RunEventScope, originalRunId: string,
  options: {limit?: number; start?: 'retained' | 'now'; signal?: AbortSignal} = {}): Promise<RunEventRead> {
  const selected = scope(selectedScope), limit = options.limit ?? 100, start = options.start ?? 'retained';
  requireValue(id(originalRunId) && Number.isInteger(limit) && limit >= 1 && limit <= 200 && ['retained', 'now'].includes(start), 'VALIDATION_FAILED');
  return checked(await lab.call('runs.events', {id: originalRunId, query: {after: start === 'now' ? 'now' : '0', limit}, signal: options.signal}), selected, originalRunId, limit, null, null, null, start === 'now');
}
export async function resumeRunEvents(lab: Client, previous: RunEventRead, signal?: AbortSignal): Promise<RunEventRead> {
  requireValue(object(previous) && Object.keys(previous).sort().join(',') === ['selectedScope', 'runId', 'limit', 'page', 'lastRunSequence', 'lastEventId'].sort().join(','), 'VALIDATION_FAILED');
  const selected = scope(previous.selectedScope), {runId, limit, page, lastRunSequence, lastEventId} = previous;
  requireValue(id(runId) && Number.isInteger(limit) && limit >= 1 && limit <= 200 && object(page) && cursor(page.nextCursor)
    && (lastRunSequence === null || sequence(lastRunSequence)) && (lastEventId === null || sequence(lastEventId))
    && (lastRunSequence === null) === (lastEventId === null), 'VALIDATION_FAILED');
  return checked(await lab.call('runs.events', {id: runId, query: {cursor: page.nextCursor, limit}, signal}), selected, runId, limit, page.nextCursor, lastRunSequence, lastEventId);
}
