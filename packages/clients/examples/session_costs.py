"""Retained session-cost metadata/detail reads; never preview, seal or export."""
from copy import deepcopy
from datetime import datetime
import re
from evcharginglab import Client, LabError
from test_tariffs import definitive_total

_METADATA = {'revision', 'id', 'sessionId', 'associationRevisionId', 'evidenceFingerprint', 'createdBy', 'createdAt'}
_KINDS = ('Energy', 'ElapsedTime', 'Flat')


def _require(value, code='INVALID_RESPONSE'):
    if not value: raise LabError(code, 'Use the original scoped session and selected sealed estimate; unavailable price is not zero.')


def _id(value): return isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}', value) is not None


def _sha(value): return isinstance(value, str) and re.fullmatch(r'[a-f0-9]{64}', value) is not None


def _digits(value): return isinstance(value, str) and re.fullmatch(r'0|[1-9][0-9]{0,63}', value) is not None


def _rate(value): return isinstance(value, str) and re.fullmatch(r'(0|[1-9][0-9]{0,5})(\.[0-9]{1,6})?', value) is not None


def _session(value):
    m = re.fullmatch(r'([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.([1-9][0-9]{0,18})', value) if isinstance(value, str) else None
    _require(m is not None and int(m[2]) <= 9223372036854775807, 'VALIDATION_FAILED')
    return m[1], m[2]


def _scope(value):
    _require(isinstance(value, dict) and set(value) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in value.values()), 'VALIDATION_FAILED')
    return dict(value)


def _instant(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])', value): return None
    try: return datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError: return None


def _metadata(value, session_id, listed=False):
    _require(isinstance(value, dict) and set(value) == _METADATA | ({'payloadState'} if listed else set())
             and value['revision'] == 'local-session-cost-estimate@1' and _id(value['id']) and value['sessionId'] == session_id
             and _id(value['associationRevisionId']) and _sha(value['evidenceFingerprint']) and _id(value['createdBy']) and _instant(value['createdAt']) is not None
             and (not listed or value['payloadState'] in ('Available', 'Unavailable')))
    return value


def _window(value, session_id):
    _require(isinstance(value, dict) and set(value) == {'revision', 'source', 'sessionId', 'items', 'matchedCount', 'returnedCount', 'limit', 'truncated'}
             and value['revision'] == 'local-session-cost-list@1' and value['source'] == 'Simulated' and value['sessionId'] == session_id
             and isinstance(value['items'], list) and len(value['items']) <= 200 and type(value['limit']) is int and value['limit'] == 200
             and type(value['matchedCount']) is int and 0 <= value['matchedCount'] <= 2147483647 and len(value['items']) == min(200, value['matchedCount'])
             and type(value['returnedCount']) is int and value['returnedCount'] == len(value['items'])
             and type(value['truncated']) is bool and value['truncated'] == (value['matchedCount'] > len(value['items'])))
    seen, prior = set(), None
    for row in value['items']:
        _metadata(row, session_id, True)
        stamp = _instant(row['createdAt'])
        _require(row['id'] not in seen and (prior is None or stamp <= prior)); seen.add(row['id']); prior = stamp
    return value


def _line(line):
    _require(isinstance(line, dict) and line.get('kind') in _KINDS and _rate(line.get('rate'))
             and all(_digits(line.get(k)) for k in ['rateScaled6', 'numerator', 'denominator', 'quotient', 'remainder', 'amountMinor']) and line['denominator'] != '0'
             and type(line.get('roundedUp')) is bool and type(line.get('tie')) is bool and line.get('rounding') == 'HalfUp'
             and (line.get('quantityScaled6') is None or _digits(line['quantityScaled6'])) and _digits(line.get('quantity')))
    padded = line['amountMinor'].zfill(3)
    _require(line.get('amount') == padded[:-2] + '.' + padded[-2:])


def _observation(value, metadata, scope):
    run_id, sequence = _session(metadata['sessionId'])
    _require(isinstance(value, dict) and value.get('revision') == 'local-session-cost-preview@1' and value.get('source') == 'Simulated'
             and value.get('calculationKind') == 'RetrospectiveTest' and value.get('state') == 'Known' and value.get('reasonCodes') == []
             and value.get('sessionId') == metadata['sessionId'] and value.get('evidenceFingerprint') == metadata['evidenceFingerprint'])
    basis, association, tariff = value.get('basis'), value.get('association'), value.get('tariff')
    _require(isinstance(basis, dict) and basis.get('scope') == scope and basis.get('sessionId') == metadata['sessionId'] and basis.get('runId') == run_id
             and basis.get('startRequestSequence') == sequence and basis.get('source') == 'Simulated' and basis.get('protocol') == 'OCPP 1.6J'
             and _id(basis.get('stationId')) and basis.get('clock') == 'ElapsedCaptureTime' and basis.get('wireIntegrity') == 'Complete' and _sha(basis.get('inventoryFingerprint'))
             and isinstance(basis.get('originalBinding'), dict) and basis['originalBinding'].get('state') == 'Known'
             and isinstance(basis.get('quantities'), dict))
    party = {'kind': 'WorkspaceTest', **scope}
    _require(isinstance(association, dict) and association.get('partyContext') == party and association.get('revisionId') == metadata['associationRevisionId']
             and isinstance(tariff, dict) and tariff.get('partyContext') == party and _id(tariff.get('revisionId'))
             and isinstance(association.get('definition'), dict) and association['definition'].get('format') == 'local-test-tariff-association@1'
             and association['definition'].get('store') == 'StationTest' and association['definition'].get('protocol') == 'OCPP 1.6J'
             and association['definition'].get('tariffRevisionId') == tariff['revisionId'] and association['definition'].get('stationId') == basis.get('stationId'))
    definition, breakdown = tariff.get('definition'), value.get('breakdown')
    _require(isinstance(definition, dict) and definition.get('format') == 'local-test-tariff@1' and definition.get('store') == 'StationTest'
             and definition.get('protocol') == 'OCPP 1.6J' and isinstance(definition.get('components'), list) and 1 <= len(definition['components']) <= 3
             and isinstance(breakdown, dict) and breakdown.get('currency') == definition.get('currency')
             and isinstance(definition.get('tax'), dict) and definition['tax'].get('mode') == 'Exclusive'
             and type(definition['tax'].get('basisPoints')) is int and 0 <= definition['tax']['basisPoints'] <= 10000
             and isinstance(breakdown.get('tax'), dict) and breakdown['tax'].get('mode') == 'Exclusive'
             and breakdown['tax'].get('basisPoints') == definition['tax']['basisPoints'])
    total = definitive_total(value)  # Existing exact string-format guard, no new pricing.
    configured = definition['components']; kinds = [c.get('kind') for c in configured if isinstance(c, dict)]
    _require(len(kinds) == len(configured) and all(k in _KINDS for k in kinds) and len(set(kinds)) == len(kinds)
             and breakdown.get('componentOrder') == kinds and isinstance(breakdown.get('components'), list) and len(breakdown['components']) == len(kinds)
             and isinstance(value.get('components'), list) and len(value['components']) == 3)
    lines = {}
    for component, line in zip(configured, breakdown['components']):
        _line(line); kind = component['kind']
        _require(line['kind'] == kind and line['rate'] == component.get('rate'))
        quantity = basis.get('energyWh') if kind == 'Energy' else basis.get('elapsedMs') if kind == 'ElapsedTime' else '1'
        _require(line['quantity'] == quantity and line.get('quantityUnit') == ('Wh' if kind == 'Energy' else 'ms' if kind == 'ElapsedTime' else 'session'))
        q = basis['quantities'].get('energy' if kind == 'Energy' else 'elapsed' if kind == 'ElapsedTime' else 'session')
        _require(isinstance(q, dict) and q.get('state') == 'Known' and q.get('value') == quantity and q.get('reasonCodes') == [])
        lines[kind] = line
    for kind, component in zip(_KINDS, value['components']):
        _require(isinstance(component, dict) and component.get('kind') == kind and component.get('reasonCodes') == [])
        if kind in lines:
            line = lines[kind]
            _require(component.get('state') == 'Known' and component.get('rate') == line['rate'] and component.get('amount') == line['amount']
                     and component.get('amountMinor') == line['amountMinor'] and component.get('line') == line)
        else:
            _require(component.get('state') == 'NotConfigured' and all(k in component and component[k] is None for k in ['rate', 'amount', 'amountMinor', 'line']))
    # Sum only existing integer minor-unit receipts; never multiply rates or infer missing quantities.
    _require(sum(int(line['amountMinor']) for line in lines.values()) == int(breakdown['subtotalMinor'])
             and int(breakdown['subtotalMinor']) + int(breakdown['taxMinor']) == int(breakdown['totalMinor']) and isinstance(total, str))
    return total


def read_session_costs(lab: Client, scope: dict, original_session_id: str) -> dict:
    selected = _scope(scope); _session(original_session_id)
    return {'selectedScope': selected, 'sessionId': original_session_id, 'observation': _window(lab.call('sessioncost.list', id=original_session_id), original_session_id)}


def inspect_session_cost(lab: Client, read: dict, original_estimate_id: str) -> dict:
    captured = deepcopy(read)
    _require(isinstance(captured, dict) and set(captured) == {'selectedScope', 'sessionId', 'observation'} and _id(original_estimate_id), 'VALIDATION_FAILED')
    selected = _scope(captured['selectedScope']); _session(captured['sessionId']); _window(captured['observation'], captured['sessionId'])
    original = next((row for row in captured['observation']['items'] if row['id'] == original_estimate_id), None); _require(original is not None, 'VALIDATION_FAILED')
    value = lab.call('sessioncost.get', id=original_estimate_id)
    _require(isinstance(value, dict) and set(value) == _METADATA | {'observation'})
    metadata = _metadata({key: value[key] for key in _METADATA}, captured['sessionId'])
    _require(all(metadata[k] == original[k] for k in _METADATA - {'createdAt'}) and _instant(metadata['createdAt']) == _instant(original['createdAt']))
    return {'selectedScope': selected, 'estimate': value, 'testTotal': _observation(value['observation'], metadata, selected)}
