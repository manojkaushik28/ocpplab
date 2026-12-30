"""Explicit redacted trace snapshot reads; no uploads, polling or dispatch."""
from copy import deepcopy
from datetime import datetime
import math
import re
from urllib.parse import quote, urlencode
from evcharginglab import Client, LabError

_FIELDS = ('runId', 'stationId', 'action', 'direction', 'messageId', 'epoch', 'from', 'to', 'schemaValid')


def _require(condition, code='INVALID_RESPONSE'):
    if not condition: raise LabError(code, 'Use the original scoped trace filters and snapshot position.')


def _id(value): return isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9-]{1,64}', value) is not None

def _cursor(value): return isinstance(value, str) and re.fullmatch(r'[a-f0-9-]{36}', value) is not None

def _text(value, maximum):
    if not isinstance(value, str) or re.search(r'[\x00-\x1f\x7f]', value): return False
    try: return len(value.encode('utf-16-le')) <= maximum * 2
    except UnicodeEncodeError: return False

def _sequence(value): return isinstance(value, str) and re.fullmatch(r'[1-9][0-9]{0,18}', value) is not None and int(value) <= 9223372036854775807


def _time(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|[+-]([01][0-9]|2[0-3]):[0-5][0-9])', value): return False
    try: datetime.fromisoformat(value.replace('Z', '+00:00')); return True
    except ValueError: return False


def _instant(value): return datetime.fromisoformat(value.replace('Z', '+00:00'))


def _scope(value):
    _require(isinstance(value, dict) and set(value) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in value.values()), 'VALIDATION_FAILED')
    return dict(value)


def _query(filters):
    _require(isinstance(filters, dict) and set(filters) <= {*_FIELDS, 'limit'}, 'VALIDATION_FAILED')
    query = {key: filters.get(key, '') for key in _FIELDS}
    verdict = query['schemaValid']
    if verdict is None: verdict = ''
    if type(verdict) is bool: verdict = 'true' if verdict else 'false'
    query['schemaValid'] = verdict
    _require(all(isinstance(value, str) for value in query.values()), 'VALIDATION_FAILED')
    _require(all(not query[key] or _id(query[key]) for key in ('runId', 'stationId'))
             and (not query['action'] or re.fullmatch(r'[A-Za-z][A-Za-z0-9]{0,63}', query['action']))
             and query['direction'] in ('', 'in', 'out') and query['schemaValid'] in ('', 'true', 'false')
             and _text(query['messageId'], 36) and _text(query['epoch'], 36), 'VALIDATION_FAILED')
    for key in ('from', 'to'):
        value = query[key]
        _require(value == '' or _time(value) and re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,3})?Z', value), 'VALIDATION_FAILED')
    _require(not query['from'] or not query['to'] or _instant(query['from']) <= _instant(query['to']), 'VALIDATION_FAILED')
    query['limit'] = filters.get('limit', 50)
    _require(type(query['limit']) is int and 1 <= query['limit'] <= 200, 'VALIDATION_FAILED')
    return query  # Raw date/alias spelling is retained for the server query fingerprint.


def _page(page, query):
    _require(isinstance(page, dict) and set(page) == {'items', 'pageCursor', 'firstCursor', 'previousCursor', 'nextCursor', 'redacted', 'order', 'querySnapshot', 'retentionNote'}
             and page['redacted'] is True and _text(page['order'], 1024) and _text(page['retentionNote'], 2000) and _cursor(page['pageCursor']) and _cursor(page['firstCursor'])
             and all(page[key] is None or _cursor(page[key]) for key in ('previousCursor', 'nextCursor')))
    snapshot = page['querySnapshot']
    _require(isinstance(snapshot, dict) and set(snapshot) == {'revision', 'createdAt', 'expiresAt', 'selectedCount', 'truncated', 'pageOffset', 'missingOnPage', 'gap'}
             and snapshot['revision'] == 'local-trace-query@1' and _time(snapshot['createdAt']) and _time(snapshot['expiresAt'])
             and _instant(snapshot['createdAt']) < _instant(snapshot['expiresAt'])
             and type(snapshot['selectedCount']) is int and 0 <= snapshot['selectedCount'] <= 4096
             and type(snapshot['pageOffset']) is int and 0 <= snapshot['pageOffset'] <= snapshot['selectedCount']
             and snapshot['pageOffset'] % query['limit'] == 0 and type(snapshot['truncated']) is bool
             and (not snapshot['truncated'] or snapshot['selectedCount'] == 4096))
    offset, selected = snapshot['pageOffset'], snapshot['selectedCount']
    slots = min(query['limit'], selected - offset)
    _require(isinstance(page['items'], list) and type(snapshot['missingOnPage']) is int and 0 <= snapshot['missingOnPage'] <= slots
             and len(page['items']) + snapshot['missingOnPage'] == slots and type(snapshot['gap']) is bool
             and snapshot['gap'] == (snapshot['missingOnPage'] > 0)
             and (page['previousCursor'] is None) == (offset == 0) and (page['nextCursor'] is None) == (offset + query['limit'] >= selected)
             and (offset != 0 or page['pageCursor'] == page['firstCursor']))
    previous = None
    for row in page['items']:
        _require(isinstance(row, dict) and _sequence(row.get('sequence')) and _id(row.get('runId')) and _id(row.get('stationId'))
                 and _text(row.get('epoch'), 36) and row.get('direction') in ('in', 'out') and _text(row.get('action'), 64)
                 and isinstance(row.get('wire'), list) and type(row.get('schemaValid')) is bool and _time(row.get('capturedAt'))
                 and row.get('schemaVerdictSource') == 'original-wire' and _text(row.get('redactionRevision'), 128)
                 and _text(row.get('displayRedactionRevision'), 128) and 'messageId' in row
                 and (row['messageId'] is None or _text(row['messageId'], 128)) and 'sourceTimestamp' in row
                 and (row['sourceTimestamp'] is None or isinstance(row['sourceTimestamp'], str)))
        _require(previous is None or int(row['sequence']) < previous); previous = int(row['sequence'])
        _require(all(not query[key] or row[key] == query[key] for key in ('runId', 'stationId', 'direction', 'epoch'))
                 and (not query['action'] or row['action'] in (query['action'], 'Unsupported'))
                 and (not query['messageId'] or row['messageId'] == query['messageId'])
                 and (not query['schemaValid'] or row['schemaValid'] == (query['schemaValid'] == 'true'))
                 and (not query['from'] or _instant(row['capturedAt']) >= _instant(query['from']))
                 and (not query['to'] or _instant(row['capturedAt']) <= _instant(query['to'])))
        _require('captureOrdinal' in row and 'validationReference' in row and row.get('provenanceState') in ('Observed', 'LegacyUnavailable'))
        _require((_sequence(row['captureOrdinal']) and isinstance(row['validationReference'], dict)) if row['provenanceState'] == 'Observed' else row['captureOrdinal'] is None or row['validationReference'] is None)
        correlation = row.get('correlationState')
        _require(correlation in ('Request', 'Unique original request', 'Ambiguous request', 'Unverified correlation', 'No retained request') and 'requestSequence' in row and 'latencyMs' in row)
        if correlation == 'Unique original request':
            _require(_sequence(row['requestSequence']) and int(row['requestSequence']) < int(row['sequence']) and row['provenanceState'] == 'Observed')
            latency = row['latencyMs']
            _require(latency is None or type(latency) in (int, float) and math.isfinite(latency) and latency >= 0
                     or isinstance(latency, str) and len(latency) <= 128 and re.fullmatch(r'(0|[1-9][0-9]*)(\.[0-9]+)?', latency))
        else: _require(row['requestSequence'] is None and row['latencyMs'] is None)
    return page


def _result(scope, query, page):
    base = '/w/' + quote(scope['workspaceId'], safe='') + '/e/' + quote(scope['environmentId'], safe='')
    back = '?' + urlencode({**query, 'cursor': page['pageCursor'], 'mode': 'paused'})
    links = []
    for row in page['items']:
        prefix = base + '/runs/' + quote(row['runId'], safe='') + '?trace=' + quote(back, safe='') + '#frame-'
        links.append({'runId': row['runId'], 'sequence': row['sequence'], 'frameHref': prefix + row['sequence'],
                      'requestHref': None if row['requestSequence'] is None else prefix + row['requestSequence']})
    return {'selectedScope': scope, 'query': query, 'page': page, 'returnHref': base + '/traces' + back, 'references': links}


def search_traces(lab: Client, scope: dict, filters: dict | None = None) -> dict:
    selected, query = _scope(scope), _query({} if filters is None else filters)
    page = _page(lab.call('traces.list', query=query), query)
    _require(page['querySnapshot']['pageOffset'] == 0)
    return _result(selected, query, page)


def navigate_traces(lab: Client, search: dict, direction: str) -> dict | None:
    original = deepcopy(search)
    _require(isinstance(original, dict) and direction in ('first', 'previous', 'next', 'current'), 'VALIDATION_FAILED')
    scope, query = _scope(original.get('selectedScope')), _query(original.get('query'))
    prior = _page(original.get('page'), query)
    key = {'first': 'firstCursor', 'previous': 'previousCursor', 'next': 'nextCursor', 'current': 'pageCursor'}[direction]
    cursor = prior[key]
    if cursor is None: return None
    offset = prior['querySnapshot']['pageOffset']
    expected = {'first': 0, 'previous': max(0, offset - query['limit']), 'next': offset + query['limit'], 'current': offset}[direction]
    page = _page(lab.call('traces.list', query={**query, 'cursor': cursor}), query)
    _require(page['pageCursor'] == cursor and page['firstCursor'] == prior['firstCursor'] and page['querySnapshot']['pageOffset'] == expected
             and all(page['querySnapshot'][key] == prior['querySnapshot'][key] for key in ('createdAt', 'expiresAt', 'selectedCount', 'truncated')))
    return _result(scope, query, page)  # One position read; no reset, widening or retry.
