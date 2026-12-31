"""One scoped internal health read; no probes, notifications or link follow-up."""
from datetime import datetime
import math
import re
from urllib.parse import quote
from evcharginglab import Client, LabError

_STATUSES = ('Unknown', 'Healthy', 'Stale', 'Degraded', 'Unavailable', 'Disconnected')
_CONNECTIONS = ('NeverConnected', 'Connected', 'Connecting', 'BootPending', 'BootRejected', 'Ready', 'Disconnected', 'Unknown')


def _require(condition, code='INVALID_RESPONSE'):
    if not condition: raise LabError(code, 'Use the original source-labelled local health observation and selected scope.')


def _id(value): return isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}', value) is not None

def _text(value): return isinstance(value, str) and 0 < len(value) <= 4000

def _integer(value): return type(value) is int and 0 <= value <= 2147483647


def _time(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])', value): return False
    try: datetime.fromisoformat(value.replace('Z', '+00:00')); return True
    except ValueError: return False


def _source(value):
    _require(isinstance(value, dict) and {'status', 'observedStatus', 'observedAt', 'meaning'} <= set(value)
             and value['status'] in _STATUSES and value['observedStatus'] in _STATUSES
             and (value['observedAt'] is None or _time(value['observedAt'])) and _text(value['meaning']))
    _require(value['status'] != 'Healthy' or value['observedAt'] is not None)


def _delivery(value, next_attempt=False):
    _require(isinstance(value, dict) and value.get('state') == 'NotConfigured'
             and type(value.get('attempts')) is int and value['attempts'] == 0)
    if next_attempt: _require('nextAttemptAt' in value and value['nextAttemptAt'] is None)


def _observation(value, scope):
    top = {'revision', 'observedAt', 'controlApi', 'database', 'runner', 'protocol', 'stations', 'stationsLimit', 'stationsTruncated', 'capacity', 'workloads', 'alerts', 'alertsLimit', 'alertsTruncated', 'alertDelivery', 'delivery', 'uiStream', 'externalCsms', 'ocpi'}
    _require(isinstance(value, dict) and set(value) == top and value['revision'] == 'local-health-observation@1' and _time(value['observedAt']))
    for key in ('controlApi', 'database', 'runner', 'protocol'): _source(value[key])
    runner, protocol = value['runner'], value['protocol']
    _require(type(runner.get('enabled')) is bool and runner.get('staleAfterSeconds') == 15)
    if not runner['enabled']:
        _require(runner['status'] == runner['observedStatus'] == 'Unavailable')
    elif runner['observedAt'] is None:
        _require(runner['status'] == runner['observedStatus'] == 'Unknown')
    else:
        _require(runner['status'] in ('Healthy', 'Stale') and runner['observedStatus'] == 'Healthy')
    fields = {'status', 'observedStatus', 'observedAt', 'meaning', 'responseKind', 'schemaValid', 'runId', 'frameSequence', 'epoch', 'evidenceState', 'heartbeatIntervalSeconds', 'runState', 'staleAfterSeconds'}
    _require(set(protocol) == fields and protocol['status'] in ('Unknown', 'Healthy', 'Stale', 'Degraded')
             and protocol['observedStatus'] in ('Unknown', 'Healthy', 'Degraded')
             and (protocol['runId'] is None or _id(protocol['runId']))
             and (protocol['runState'] is None or _text(protocol['runState'])))
    interval = protocol['heartbeatIntervalSeconds']
    _require(interval is None or type(interval) is int and 0 < interval <= 2147483647)
    _require(protocol['staleAfterSeconds'] == (120 if interval is None else max(60, 2 * interval + 30)))
    retained = protocol['evidenceState'] == 'Retained original capture'
    if retained:
        sequence = protocol['frameSequence']
        _require(_id(protocol['runId']) and isinstance(sequence, str) and re.fullmatch(r'[1-9][0-9]{0,18}', sequence)
                 and int(sequence) <= 9223372036854775807 and _id(protocol['epoch']) and _time(protocol['observedAt'])
                 and protocol['responseKind'] in ('CALLRESULT', 'CALLERROR') and type(protocol['schemaValid']) is bool)
        _require(protocol['status'] == 'Stale' or protocol['status'] == protocol['observedStatus'])
        _require(protocol['observedStatus'] == 'Degraded' if protocol['responseKind'] == 'CALLERROR' or not protocol['schemaValid'] else True)
    else:
        _require(protocol['evidenceState'] in ('No retained observation', 'Unavailable or unverified')
                 and protocol['status'] == protocol['observedStatus'] == 'Unknown'
                 and all(protocol[k] is None for k in ('responseKind', 'schemaValid', 'frameSequence', 'epoch')))
    stations = value['stations']
    _require(isinstance(stations, list) and len(stations) <= 50 and value['stationsLimit'] == 50
             and type(value['stationsTruncated']) is bool and (not value['stationsTruncated'] or len(stations) == 50))
    for station in stations:
        _require(isinstance(station, dict) and _id(station.get('id')) and _text(station.get('identity')) and station.get('status') in _STATUSES
                 and station.get('currentConnectionState') in _CONNECTIONS and station.get('recordedConnectionState') in _CONNECTIONS
                 and 'ownerLive' in station and (station['ownerLive'] is None or type(station['ownerLive']) is bool))
        for key in ('runId', 'epoch'): _require(key in station and (station[key] is None or _id(station[key])))
        for key in ('observedAt', 'lastBootAt', 'lastHeartbeatAt', 'freshUntil'): _require(key in station and (station[key] is None or _time(station[key])))
        _require('registrationStatus' in station and (station['registrationStatus'] is None or _text(station['registrationStatus'])) and _text(station.get('meaning')))
        for key in ('heartbeatIntervalSeconds', 'staleAfterSeconds'): _require(key in station and (station[key] is None or _integer(station[key])))
        if station['status'] == 'Healthy' or station['currentConnectionState'] == 'Ready':
            _require(station['status'] == 'Healthy' and station['currentConnectionState'] == 'Ready' and station['ownerLive'] is True
                     and station['registrationStatus'] == 'Accepted' and _id(station['epoch']) and _id(station['runId'])
                     and _time(station['observedAt']) and _time(station['freshUntil']))
    _require(len({s['id'] for s in stations}) == len(stations))
    workloads = value['workloads']
    _require(isinstance(workloads, dict) and all(_integer(workloads.get(k)) for k in ('queued', 'running', 'recovering')) and _text(workloads.get('meaning')))
    alerts = value['alerts']
    _require(isinstance(alerts, list) and len(alerts) <= 20 and value['alertsLimit'] == 20 and type(value['alertsTruncated']) is bool
             and (not value['alertsTruncated'] or len(alerts) == 20))
    for alert in alerts:
        _require(isinstance(alert, dict) and _id(alert.get('runId')) and alert.get('id') == alert['runId']
                 and alert.get('dedupKey') == scope['workspaceId'] + '/' + scope['environmentId'] + '/' + alert['runId'] + '/run-problem'
                 and _text(alert.get('state')) and _text(alert.get('code')) and 'observedAt' in alert
                 and (alert['observedAt'] is None or _time(alert['observedAt'])))
        _delivery(alert.get('delivery'), True)
    _require(len({a['dedupKey'] for a in alerts}) == len(alerts))
    _delivery(value['delivery'])
    _require(value['alertDelivery'] == 'Not configured' and value['uiStream'] == 'Manual refresh'
             and value['externalCsms'] == {'status': 'Not enabled'} and value['ocpi'] == {'status': 'Not enabled'})
    capacity = value['capacity']
    _require(isinstance(capacity, dict) and capacity.get('limits') == {'executing': 2, 'online': 10} and _text(capacity.get('meaning')))
    for key, names in [('workspaceReservations', ('queued', 'executing', 'online', 'quarantined')), ('workspacePeaks', ('executing', 'online'))]:
        _require(isinstance(capacity.get(key), dict) and all(_integer(capacity[key].get(name)) for name in names))
    usage = capacity.get('environmentUsage')
    _require(isinstance(usage, dict) and _integer(usage.get('uncertainRecords'))
             and all(type(usage.get(k)) in (int, float) and math.isfinite(usage[k]) and usage[k] >= 0 for k in ('executingSeconds', 'onlineReservedSeconds')))
    return value


def read_health(lab: Client, scope: dict) -> dict:
    _require(isinstance(scope, dict) and set(scope) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in scope.values()), 'VALIDATION_FAILED')
    selected = dict(scope)  # Client context, not a server scope echo or authority receipt.
    value = _observation(lab.call('health.get'), selected)
    base = '/w/' + quote(selected['workspaceId'], safe='') + '/e/' + quote(selected['environmentId'], safe='')
    run_href = lambda run_id: None if run_id is None else base + '/runs/' + quote(run_id, safe='') + '?health=1'
    protocol = value['protocol']
    references = {'protocolRunHref': run_href(protocol['runId']),
                  'protocolFrameHref': None if protocol['frameSequence'] is None else run_href(protocol['runId']) + '#frame-' + protocol['frameSequence'],
                  'stations': [{'stationId': s['id'], 'stationHref': base + '/stations/' + quote(s['id'], safe=''), 'runHref': run_href(s['runId'])} for s in value['stations']],
                  'alerts': [{'runId': a['runId'], 'runHref': run_href(a['runId'])} for a in value['alerts']]}
    return {'selectedScope': selected, 'observation': value, 'references': references}  # Never follows a link or sends a notification.
