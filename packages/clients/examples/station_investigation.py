"""Inspect existing retained virtual observations only; no control or link follow-up."""
from datetime import datetime, timezone
import math
import re
from urllib.parse import quote
from evcharginglab import Client, LabError

_TOP = {'revision', 'scope', 'evaluatedAt', 'source', 'station', 'configuration', 'network', 'history', 'sessions', 'unavailable', 'commands'}
_CONNECTIONS = ('NeverConnected', 'Connected', 'Connecting', 'BootPending', 'BootRejected', 'Ready', 'Disconnected', 'Unknown')
_UNAVAILABLE = ('connector-observation', 'diagnostics', 'firmware-certificates', 'configuration-properties', 'energy-flow')


def _require(condition, code='INVALID_RESPONSE'):
    if not condition: raise LabError(code, 'Use the original station, scope and source-labelled investigation observation.')


def _id(value):
    return isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}', value) is not None


def _scope(value):
    _require(isinstance(value, dict) and set(value) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in value.values()), 'VALIDATION_FAILED')
    return dict(value)


def _text(value, maximum=2000):
    return isinstance(value, str) and 0 < len(value) <= maximum


def _utc(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])', value): return False
    try: datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(timezone.utc); return True
    except (ValueError, OverflowError): return False


def _time_key(value):
    return datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(timezone.utc)


def _configuration(c):
    fields = {'state', 'modelRevisionId', 'normalization', 'protocol', 'kind', 'name', 'firmwareVersion', 'evses', 'meaning'}
    _require(isinstance(c, dict) and set(c) == fields and _text(c['modelRevisionId'], 128) and _text(c['meaning']))
    optional = ('normalization', 'protocol', 'kind', 'name', 'firmwareVersion', 'evses')
    if c['state'] == 'Unavailable':
        _require(all(c[key] is None for key in optional))
        return
    _require(c['state'] == 'Available' and _text(c['normalization']) and c['protocol'] == 'OCPP 1.6J'
             and c['kind'] in ('AC', 'DC', 'Custom') and _text(c['name'], 100)
             and (c['firmwareVersion'] is None or _text(c['firmwareVersion'], 50)))
    evses = c['evses']
    _require(isinstance(evses, list) and len(evses) == 1 and isinstance(evses[0], dict)
             and set(evses[0]) == {'evseId', 'connectors'} and type(evses[0]['evseId']) is int and evses[0]['evseId'] == 1)
    connectors = evses[0]['connectors']
    _require(isinstance(connectors, list) and len(connectors) == 1 and isinstance(connectors[0], dict))
    connector = connectors[0]
    _require(set(connector) == {'connectorId', 'ocpp16ConnectorId', 'connectorType', 'maxPowerKw', 'powerUnit'}
             and type(connector['connectorId']) is int and connector['connectorId'] == 1
             and type(connector['ocpp16ConnectorId']) is int and connector['ocpp16ConnectorId'] == 1
             and _text(connector['connectorType'], 64) and connector['powerUnit'] == 'kW'
             and type(connector['maxPowerKw']) in (int, float) and math.isfinite(connector['maxPowerKw']) and 0 < connector['maxPowerKw'] <= 1000)


def _observation(value, scope, station_id):
    _require(isinstance(value, dict) and set(value) == _TOP and value['revision'] == 'local-station-investigation@1'
             and value['scope'] == scope and value['source'] == 'Simulated' and _utc(value['evaluatedAt']))
    station = value['station']
    _require(isinstance(station, dict) and set(station) == {'id', 'identity', 'archivedAt'} and station['id'] == station_id
             and _text(station['identity'], 64) and (station['archivedAt'] is None or _utc(station['archivedAt'])))
    _configuration(value['configuration'])
    network = value['network']
    _require(isinstance(network, dict) and set(network) == {'state', 'recordedState', 'registrationStatus', 'epoch', 'runId', 'lastBootAt', 'lastHeartbeatAt', 'freshUntil', 'heartbeatIntervalSeconds', 'observedAt', 'uptimeSeconds', 'meaning'}
             and network['state'] in _CONNECTIONS and network['recordedState'] in _CONNECTIONS
             and network['uptimeSeconds'] is None and _text(network['meaning']))
    for field in ('lastBootAt', 'lastHeartbeatAt', 'freshUntil', 'observedAt'):
        _require(network[field] is None or _utc(network[field]))
    for field in ('registrationStatus', 'epoch', 'runId'):
        _require(network[field] is None or _text(network[field], 128))
    interval = network['heartbeatIntervalSeconds']
    _require(interval is None or type(interval) is int and 0 <= interval <= 2147483647)
    base = '/w/' + quote(scope['workspaceId'], safe='') + '/e/' + quote(scope['environmentId'], safe='')
    history = value['history']
    _require(isinstance(history, dict) and set(history) == {'matchedCount', 'returnedCount', 'limit', 'truncated', 'items', 'meaning'}
             and type(history['matchedCount']) is int and 0 <= history['matchedCount'] <= 2147483647
             and history['limit'] == 10 and isinstance(history['items'], list)
             and len(history['items']) == min(10, history['matchedCount']) and type(history['returnedCount']) is int
             and history['returnedCount'] == len(history['items']) and type(history['truncated']) is bool
             and history['truncated'] == (history['matchedCount'] > len(history['items'])) and _text(history['meaning']))
    order = []
    for run in history['items']:
        _require(isinstance(run, dict) and set(run) == {'id', 'state', 'cleanup', 'gate', 'recordedGate', 'captureIntegrity', 'evidenceState', 'createdAt', 'finishedAt', 'runHref', 'logsHref'}
                 and _id(run['id']) and run['state'] in ('Queued', 'Running', 'Passed', 'Failed', 'TimedOut', 'Cancelled', 'InfrastructureError', 'Skipped')
                 and _text(run['cleanup'], 64) and run['gate'] in ('Pending', 'Passed', 'Blocked')
                 and run['recordedGate'] in ('Pending', 'Passed', 'Blocked') and _text(run['captureIntegrity'], 64)
                 and run['evidenceState'] in ('Pending', 'Available', 'Expired') and _utc(run['createdAt'])
                 and (run['finishedAt'] is None or _utc(run['finishedAt'])))
        _require(run['runHref'] == base + '/runs/' + quote(run['id'], safe=''))
        logs = base + '/traces?runId=' + quote(run['id'], safe='') + '&stationId=' + quote(station_id, safe='')
        _require((run['gate'] == 'Blocked' and run['logsHref'] is None) if run['evidenceState'] == 'Expired' else run['logsHref'] == logs)
        order.append((_time_key(run['createdAt']), run['id']))
    _require(len({run['id'] for run in history['items']}) == len(order) and order == sorted(order, reverse=True))
    sessions = value['sessions']
    _require(isinstance(sessions, dict) and set(sessions) == {'href', 'meaning'}
             and sessions['href'] == base + '/sessions?stationId=' + quote(station_id, safe='') and _text(sessions['meaning']))
    unavailable = value['unavailable']
    _require(isinstance(unavailable, list) and len(unavailable) == len(_UNAVAILABLE))
    for item, expected in zip(unavailable, _UNAVAILABLE):
        _require(isinstance(item, dict) and set(item) == {'id', 'title', 'meaning'}
                 and item['id'] == expected and _text(item['title'], 120) and _text(item['meaning']))
    commands = value['commands']
    _require(isinstance(commands, dict) and set(commands) == {'state', 'actionIds', 'runAdmissionHref', 'meaning'}
             and commands['state'] == 'NotImplemented' and commands['actionIds'] == [] and _text(commands['meaning'])
             and commands['runAdmissionHref'] in (None, base + '/runs?station=' + quote(station_id, safe=''))
             and (commands['runAdmissionHref'] is None or station['archivedAt'] is None and value['configuration']['state'] == 'Available'))
    return value


def inspect_station(lab: Client, scope: dict, original_station_id: str) -> dict:
    selected_scope = _scope(scope)
    _require(_id(original_station_id), 'VALIDATION_FAILED')
    # Exactly one current read. Links and readiness metadata never authorize actions.
    return _observation(lab.call('stationinvestigation.get', id=original_station_id), selected_scope, original_station_id)
