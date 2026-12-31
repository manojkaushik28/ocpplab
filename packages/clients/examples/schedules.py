"""One read-only schedule/tick observation, never scheduler activation or polling."""
from datetime import datetime
import re
from urllib.parse import quote
from evcharginglab import Client, LabError

_STATES = ('Pending', 'Admitted', 'Skipped', 'Failed')
_MISFIRE = 'Skip missed intervals; never catch up in a burst.'
_OVERLAP = 'Skip while an earlier run of this schedule is queued or running.'
_FIELDS = {'id', 'name', 'stationId', 'suiteRevisionId', 'credentialId', 'intervalSeconds', 'enabled', 'revision', 'nextAt', 'lastState', 'lastReason'}


def _require(value, code='INVALID_RESPONSE'):
    if not value: raise LabError(code, 'Use the scoped bounded schedule observation; admission metadata is not a current run outcome.')


def _id(value): return isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9-]{1,64}', value) is not None


def _revision(value): return isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}', value) is not None


def _text(value, maximum=2000):
    if not isinstance(value, str): return False
    return 0 < len(value.encode('utf-16-le', 'surrogatepass')) <= maximum * 2


def _scope(value):
    _require(isinstance(value, dict) and set(value) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in value.values()), 'VALIDATION_FAILED')
    return dict(value)


def _instant(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])', value): return None
    try: return datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError: return None


def _checked(value, selected):
    _require(isinstance(value, dict) and set(value) == {'items', 'ticks', 'misfirePolicy', 'overlapPolicy'}
             and isinstance(value['items'], list) and len(value['items']) <= 100 and isinstance(value['ticks'], list) and len(value['ticks']) <= 100
             and value['misfirePolicy'] == _MISFIRE and value['overlapPolicy'] == _OVERLAP)
    seen = set()
    for row in value['items']:
        _require(isinstance(row, dict) and set(row) == _FIELDS and _id(row['id']) and row['id'] not in seen
                 and _text(row['name'], 100) and bool(row['name'].strip()) and _id(row['stationId']) and _revision(row['suiteRevisionId'])
                 and _id(row['credentialId']) and type(row['intervalSeconds']) is int and 60 <= row['intervalSeconds'] <= 86400
                 and type(row['enabled']) is bool and type(row['revision']) is int and 1 <= row['revision'] <= 2147483647
                 and _instant(row['nextAt']) is not None and (row['lastState'] is None or row['lastState'] in _STATES)
                 and (row['lastReason'] is None or _text(row['lastReason'])))
        seen.add(row['id'])
    refs, prior = [], None
    for tick in value['ticks']:
        _require(isinstance(tick, dict) and set(tick) == {'scheduleId', 'tickAt', 'state', 'runId', 'reason'}
                 and _id(tick['scheduleId']) and _instant(tick['tickAt']) is not None and tick['state'] in _STATES
                 and (tick['runId'] is None or _id(tick['runId'])) and (tick['reason'] is None or _text(tick['reason']))
                 and (tick['state'] != 'Admitted' or tick['runId'] is not None))
        stamp = _instant(tick['tickAt'])
        _require(prior is None or stamp <= prior); prior = stamp
        run_id = tick['runId']
        href = None if run_id is None else '/w/' + quote(selected['workspaceId'], safe='') + '/e/' + quote(selected['environmentId'], safe='') + '/runs/' + quote(run_id, safe='')
        refs.append({'scheduleId': tick['scheduleId'], 'tickAt': tick['tickAt'], 'schedulePresence': 'Returned' if tick['scheduleId'] in seen else 'OutsideReturnedInventory', 'runId': run_id, 'runHref': href})
    return {'selectedScope': selected, 'observation': value,
            'bounds': {'scheduleLimit': 100, 'tickLimit': 100, 'scheduleBoundaryReached': len(value['items']) == 100, 'tickBoundaryReached': len(value['ticks']) == 100},
            'tickReferences': refs}


def read_schedules(lab: Client, scope: dict) -> dict:
    selected = _scope(scope)  # Captured context, not a server scope echo or grant.
    return _checked(lab.call('schedules.list'), selected)
