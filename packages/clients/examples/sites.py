"""Explicit private virtual-site page/detail reads; no writes or external maps."""
from copy import deepcopy
from datetime import datetime
import math
import re
from evcharginglab import Client, LabError

_CONNECTIONS = ('NeverConnected', 'Connected', 'Connecting', 'BootPending', 'BootRejected', 'Ready', 'Disconnected', 'Unknown')
_DEFAULTS = {'source': 'Simulated', 'sort': 'created-asc', 'connection': '', 'limit': 200, 'q': '',
             'countryCode': '', 'operatorLabel': '', 'hasCoordinates': None, 'favoritesOnly': False, 'includeArchived': False}


def _require(condition, code='INVALID_RESPONSE'):
    if not condition: raise LabError(code, 'Use the original scoped virtual-site query and supplied observation.')


def _text(value, maximum):
    if not isinstance(value, str) or re.search(r'[\x00-\x1f\x7f]', value): return False
    try: return len(value.encode('utf-16-le')) <= maximum * 2
    except UnicodeEncodeError: return False


def _scope(value):
    _require(isinstance(value, dict) and set(value) == {'workspaceId', 'environmentId'}
             and all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in value.values()), 'VALIDATION_FAILED')
    return dict(value)


def _utc(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?(Z|\+00:00)', value): return False
    try: datetime.fromisoformat(value.replace('Z', '+00:00')); return True
    except ValueError: return False


def _query(filters):
    _require(isinstance(filters, dict) and set(filters) <= set(_DEFAULTS), 'VALIDATION_FAILED')
    q = {**_DEFAULTS, **filters}
    for key, maximum in [('source', 16), ('sort', 20), ('connection', 24), ('q', 120), ('countryCode', 12), ('operatorLabel', 120)]:
        _require(_text(q[key], maximum), 'VALIDATION_FAILED'); q[key] = q[key].strip()
    _require(q['source'] in ('Simulated', 'Managed', 'All') and q['sort'] in ('created-asc', 'created-desc', 'name-asc', 'name-desc')
             and q['connection'] in ('', *_CONNECTIONS) and type(q['limit']) is int and 1 <= q['limit'] <= 200
             and (q['hasCoordinates'] is None or type(q['hasCoordinates']) is bool)
             and type(q['favoritesOnly']) is bool and type(q['includeArchived']) is bool, 'VALIDATION_FAILED')
    country = q['countryCode']
    _require(country == '' or country.lower() == 'unknown' or re.fullmatch(r'[A-Za-z]{2}', country), 'VALIDATION_FAILED')
    q['countryCode'] = 'unknown' if country.lower() == 'unknown' else country.upper()
    return q


def _site(value, preferences):
    _require(isinstance(value, dict) and isinstance(value.get('id'), str) and re.fullmatch(r'[A-Za-z0-9-]{1,64}', value['id'])
             and _text(value.get('name'), 120) and bool(value['name'].strip()) and value.get('source') == 'Simulated'
             and type(value.get('revision')) is int and 1 <= value['revision'] <= 2147483647)
    _require('latitude' in value and 'longitude' in value)
    lat, lon = value['latitude'], value['longitude']
    _require(lat is None and lon is None or type(lat) in (int, float) and type(lon) in (int, float)
             and math.isfinite(lat) and math.isfinite(lon) and -90 <= lat <= 90 and -180 <= lon <= 180)
    _require(_utc(value.get('createdAt')) and 'archivedAt' in value and (value['archivedAt'] is None or _utc(value['archivedAt'])))
    _require('countryCode' in value and (value['countryCode'] is None or isinstance(value['countryCode'], str) and re.fullmatch(r'[A-Z]{2}', value['countryCode']))
             and 'operatorLabel' in value and (value['operatorLabel'] is None or _text(value['operatorLabel'], 120)))
    _require(preferences in ('Available', 'UnavailableForMachine') and 'favorite' in value and 'favoriteRevision' in value)
    _require((value['favorite'] is None and value['favoriteRevision'] is None) if preferences == 'UnavailableForMachine' else
             (type(value['favorite']) is bool and type(value['favoriteRevision']) is int and 0 <= value['favoriteRevision'] <= 2147483647))
    counts = value.get('connectionCounts')
    _require(isinstance(counts, dict) and set(counts) <= set(_CONNECTIONS)
             and all(type(n) is int and 0 <= n <= 2147483647 for n in counts.values())
             and type(value.get('stationCount')) is int and value['stationCount'] == sum(counts.values())
             and type(value.get('archivedStationCount')) is int and 0 <= value['archivedStationCount'] <= 2147483647)
    return value


def _page(value, scope, query):
    _require(isinstance(value, dict) and set(value) == {'revision', 'scope', 'evaluatedAt', 'query', 'personalPreferences', 'sources', 'completeness', 'matchedCount', 'items', 'nextCursor', 'pagingMeaning'}
             and value.get('revision') == 'local-virtual-sites@1'
             and value.get('scope') == scope and value.get('query') == query
             and all(type(value['query'][key]) is type(expected) for key, expected in query.items())
             and _utc(value.get('evaluatedAt')) and _text(value.get('pagingMeaning'), 1000))
    items, sources = value.get('items'), value.get('sources')
    names = ['Simulated', 'Managed'] if query['source'] == 'All' else [query['source']]
    _require(isinstance(items, list) and len(items) <= query['limit'] and isinstance(sources, list) and len(sources) == len(names))
    for row, name in zip(sources, names):
        _require(isinstance(row, dict) and row.get('source') == name and _text(row.get('meaning'), 1000))
        _require(row.get('status') == ('Available' if name == 'Simulated' else 'NotImplemented'))
        _require(type(row.get('matchedCount')) is int and row['matchedCount'] >= len(items) if name == 'Simulated' else row.get('matchedCount') is None)
    complete = names == ['Simulated']
    _require(value.get('completeness') == ('Complete' if complete else 'Partial')
             and (type(value.get('matchedCount')) is int and value['matchedCount'] == sources[0]['matchedCount'] if complete else value.get('matchedCount') is None))
    _require(value.get('personalPreferences') in ('Available', 'UnavailableForMachine')
             and (not query['favoritesOnly'] or value['personalPreferences'] == 'Available'))
    for item in items:
        _site(item, value['personalPreferences'])
        _require((not query['q'] or query['q'].lower() in item['name'].lower())
                 and (not query['countryCode'] or (item['countryCode'] is None if query['countryCode'] == 'unknown' else item['countryCode'] == query['countryCode']))
                 and (not query['operatorLabel'] or query['operatorLabel'].lower() in (item['operatorLabel'] or '').lower())
                 and (query['hasCoordinates'] is None or (item['latitude'] is not None) == query['hasCoordinates'])
                 and (not query['favoritesOnly'] or item['favorite'] is True)
                 and (not query['connection'] or query['connection'] in item['connectionCounts'])
                 and (query['includeArchived'] or item['archivedAt'] is None))
    _require(len({item['id'] for item in items}) == len(items) and (query['source'] != 'Managed' or not items))
    _require('nextCursor' in value and (value['nextCursor'] is None or _text(value['nextCursor'], 64) and bool(value['nextCursor']) and value['nextCursor'] == value['nextCursor'].strip() and len(items) == query['limit']))
    return value  # Partial-source totals stay unknown; no coordinate inference.


def read_site_page(lab: Client, scope: dict, filters: dict | None = None, *, cursor: str | None = None) -> dict:
    selected_scope, query = _scope(scope), _query({} if filters is None else filters)
    _require(cursor is None or _text(cursor, 64) and bool(cursor) and cursor == cursor.strip(), 'VALIDATION_FAILED')
    wire = {key: value for key, value in query.items() if value is not None}
    if cursor is not None: wire['cursor'] = cursor
    page = _page(lab.call('sites.list', query=wire), selected_scope, query)
    _require(cursor is None or page['nextCursor'] != cursor)
    return page


def next_site_page(lab: Client, previous: dict) -> dict | None:
    original = deepcopy(previous)
    _require(isinstance(original, dict))
    scope, query = _scope(original.get('scope')), _query(original.get('query'))
    _page(original, scope, query)
    if original['nextCursor'] is None: return None
    return read_site_page(lab, scope, query, cursor=original['nextCursor'])  # No automatic restart/retry.


def inspect_site(lab: Client, scope: dict, original_id: str, *, expected_revision: int | None = None) -> dict:
    selected_scope = _scope(scope)
    _require(isinstance(original_id, str) and re.fullmatch(r'[A-Za-z0-9-]{1,64}', original_id), 'VALIDATION_FAILED')
    _require(expected_revision is None or type(expected_revision) is int and 1 <= expected_revision <= 2147483647, 'VALIDATION_FAILED')
    value = lab.call('sites.get', id=original_id)
    _require(isinstance(value, dict) and value.get('scope') == selected_scope and value.get('id') == original_id and _utc(value.get('evaluatedAt')))
    _site(value, value.get('personalPreferences'))
    if expected_revision is not None and value['revision'] != expected_revision:
        raise LabError('SITE_REVISION_CHANGED', 'Review an explicit current read; historical revision lookup is not supported.')
    return value
