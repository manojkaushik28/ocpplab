"""One explicitly requested run-event batch; no poller or reconstructed run state."""
import re
from datetime import datetime
from urllib.parse import quote
from evcharginglab import Client, LabError

_TYPES = ('run.created', 'run.queued', 'run.changed', 'run.cancelling', 'run.started', 'run.finished', 'cleanup.finished', 'evidence.gap', 'frame.captured', 'case.finished')
_STATES = ('Queued', 'Running', 'Passed', 'Failed', 'TimedOut', 'Cancelled', 'InfrastructureError', 'Skipped')
_ORDER = 'Per-run sequence; no cross-run commit order promised'


def _require(value, code='INVALID_RESPONSE'):
    if not value: raise LabError(code, 'Use the original run, scope and opaque event resume cursor; refresh the current run after a gap.')


def _scope(value):
    _require(isinstance(value, dict) and set(value) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in value.values()), 'VALIDATION_FAILED')
    return dict(value)


def _sequence(value): return isinstance(value, str) and re.fullmatch(r'[1-9][0-9]{0,18}', value) is not None and int(value) <= 9223372036854775807

def _cursor(value): return isinstance(value, str) and re.fullmatch(r'[a-f0-9-]{36}', value) is not None


def _time(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])', value): return False
    try: datetime.fromisoformat(value.replace('Z', '+00:00')); return True
    except ValueError: return False


def _checked(value, selected, run_id, limit, requested_cursor=None, previous_sequence=None, previous_event=None, bootstrap=False):
    _require(isinstance(value, dict) and isinstance(value.get('items'), list) and len(value['items']) <= limit
             and _cursor(value.get('nextCursor')) and value.get('nextAfter') == value['nextCursor'] and value['nextCursor'] != requested_cursor
             and type(value.get('retentionDays')) is int and value['retentionDays'] == 7
             and value.get('delivery') == 'poll or bounded SSE batch' and value.get('ordering') == _ORDER
             and type(value.get('gap')) is bool and type(value.get('snapshotRequired')) is bool
             and value['snapshotRequired'] == (value['gap'] or bootstrap) and value.get('historical') is True
             and isinstance(value.get('notice'), str) and 0 < len(value['notice']) <= 1000)
    snapshot_url = '/v1/workspaces/' + quote(selected['workspaceId'], safe='') + '/environments/' + quote(selected['environmentId'], safe='') + '/runs/' + quote(run_id, safe='')
    _require(value.get('snapshotUrl') == snapshot_url and (not bootstrap or not value['items']))
    seq, event_id = previous_sequence, previous_event
    for event in value['items']:
        _require(isinstance(event, dict) and event.get('workspaceId') == selected['workspaceId'] and event.get('environmentId') == selected['environmentId']
                 and event.get('runId') == run_id and event.get('resourceId') == run_id and event.get('type') in _TYPES
                 and type(event.get('version')) is int and event['version'] == 1 and _sequence(event.get('eventId'))
                 and event.get('sequence') == event['eventId'] and _sequence(event.get('runSequence')) and _time(event.get('capturedAt')))
        current, identity = int(event['runSequence']), int(event['eventId'])
        _require((seq is None or current > int(seq)) and (event_id is None or identity > int(event_id))
                 and (seq is None or value['gap'] or current == int(seq) + 1))
        payload = event.get('payload')
        _require(isinstance(payload, dict) and payload.get('runId') == run_id and event.get('data') == payload
                 and event.get('kind') == ('run.created' if event['type'] == 'run.queued' else 'run.changed' if event['type'].startswith('run.') else event['type'])
                 and ('state' not in payload or payload['state'] in _STATES))
        seq, event_id = event['runSequence'], event['eventId']
    return {'selectedScope': selected, 'runId': run_id, 'limit': limit, 'page': value,
            'lastRunSequence': seq, 'lastEventId': event_id}


def read_run_events(lab: Client, scope: dict, original_run_id: str, *, limit=100, start='retained') -> dict:
    selected = _scope(scope)
    _require(isinstance(original_run_id, str) and re.fullmatch(r'[A-Za-z0-9-]{1,64}', original_run_id)
             and type(limit) is int and 1 <= limit <= 200 and start in ('retained', 'now'), 'VALIDATION_FAILED')
    value = lab.call('runs.events', id=original_run_id, query={'after': 'now' if start == 'now' else '0', 'limit': limit})
    return _checked(value, selected, original_run_id, limit, bootstrap=start == 'now')


def resume_run_events(lab: Client, previous: dict) -> dict:
    _require(isinstance(previous, dict) and set(previous) == {'selectedScope', 'runId', 'limit', 'page', 'lastRunSequence', 'lastEventId'}, 'VALIDATION_FAILED')
    selected = _scope(previous['selectedScope'])
    run_id, limit, page = previous['runId'], previous['limit'], previous['page']
    _require(isinstance(run_id, str) and re.fullmatch(r'[A-Za-z0-9-]{1,64}', run_id) and type(limit) is int and 1 <= limit <= 200
             and isinstance(page, dict) and _cursor(page.get('nextCursor'))
             and all(v is None or _sequence(v) for v in [previous['lastRunSequence'], previous['lastEventId']])
             and (previous['lastRunSequence'] is None) == (previous['lastEventId'] is None), 'VALIDATION_FAILED')
    # A prior batch carries context, never a permission or a cached current run.
    value = lab.call('runs.events', id=run_id, query={'cursor': page['nextCursor'], 'limit': limit})
    return _checked(value, selected, run_id, limit, page['nextCursor'], previous['lastRunSequence'], previous['lastEventId'])
