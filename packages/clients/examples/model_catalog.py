"""Read original virtual templates only; no prefill persistence or activation."""
from copy import deepcopy
import hashlib
import json
import math
import re
from evcharginglab import Client, LabError

_FILTERS = ('q', 'kind', 'connectorType', 'publisher', 'protocol')
_IDS = ('original-ac-74', 'original-dc-50', 'original-custom-1')
_REVISION = 'evlab-original-models@1'


def _require(condition, code='INVALID_RESPONSE'):
    if not condition:
        raise LabError(code, 'Use the exact selected original virtual template and supported local filters.')


def _text(value, maximum=500, required=True):
    if not isinstance(value, str) or (required and not value.strip()) or re.search(r'[\x00-\x1f\x7f]', value):
        return False
    try:
        return len(value.encode('utf-16-le')) <= maximum * 2
    except UnicodeEncodeError:
        return False


def _canonical(value):
    # Current finite definitions have plain JSON fields and 1 / 7.4 / 50 powers.
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False)


def _source(value):
    _require(isinstance(value, dict) and set(value) == {'kind', 'publisher', 'attribution', 'media'}
             and value['kind'] == 'project-original' and value['publisher'] == 'EV Lab'
             and _text(value['attribution']))
    media = value['media']
    _require(isinstance(media, dict) and set(media) == {'kind', 'revision', 'attribution'}
             and media['kind'] == 'project-diagram' and media['revision'] == 'virtual-single-connector@1'
             and _text(media['attribution']))


def _template(value):
    _require(isinstance(value, dict) and set(value) == {'id', 'revision', 'title', 'description', 'definition', 'catalogRevision', 'protocol', 'source', 'definitionSha256', 'claims'}
             and value['id'] in _IDS and type(value['revision']) is int and value['revision'] == 1
             and value['catalogRevision'] == _REVISION and value['protocol'] == 'OCPP 1.6J'
             and _text(value['title']) and _text(value['description']))
    _source(value['source'])
    _require(value['claims'] == {'topology': 'Declared single virtual EVSE/connector',
             'runtime': 'Selected local OCPP 1.6J station/internal-reference subset',
             'physicalCapability': 'Unverified', 'vendorEndorsement': 'Not claimed'})
    d = value['definition']
    _require(isinstance(d, dict) and set(d) == {'name', 'kind', 'maxPowerKw', 'connectorType', 'vendor', 'wireModel', 'firmwareVersion', 'evses'}
             and d['kind'] in ('AC', 'DC', 'Custom') and d['connectorType'] in ('Type2', 'CCS2', 'Custom')
             and type(d['maxPowerKw']) in (int, float) and math.isfinite(d['maxPowerKw']) and d['maxPowerKw'] in (1, 7.4, 50)
             and _text(d['name'], 100) and _text(d['wireModel'], 100)
             and d['vendor'] == 'EV Lab' and d['firmwareVersion'] == 'catalog-1')
    evses = d['evses']
    _require(isinstance(evses, list) and len(evses) == 1 and isinstance(evses[0], dict)
             and set(evses[0]) == {'evseId', 'connectors'} and type(evses[0]['evseId']) is int and evses[0]['evseId'] == 1)
    connectors = evses[0]['connectors']
    _require(isinstance(connectors, list) and len(connectors) == 1 and isinstance(connectors[0], dict))
    c = connectors[0]
    _require(set(c) == {'connectorId', 'ocpp16ConnectorId', 'connectorType', 'maxPowerKw', 'powerUnit'}
             and type(c['connectorId']) is int and c['connectorId'] == 1
             and type(c['ocpp16ConnectorId']) is int and c['ocpp16ConnectorId'] == 1
             and c['connectorType'] == d['connectorType'] and c['powerUnit'] == 'kW'
             and type(c['maxPowerKw']) in (int, float) and c['maxPowerKw'] == d['maxPowerKw'])
    _require(isinstance(value['definitionSha256'], str) and re.fullmatch(r'[a-f0-9]{64}', value['definitionSha256']) is not None
             and hashlib.sha256(_canonical(d).encode('utf8')).hexdigest() == value['definitionSha256'])
    return value  # Digest consistency is not independent source trust or permission.


def _filters(filters):
    _require(isinstance(filters, dict) and set(filters) <= set(_FILTERS), 'VALIDATION_FAILED')
    result = {}
    for key in _FILTERS:
        value = filters.get(key, '')
        _require(_text(value, 120, False), 'VALIDATION_FAILED')
        result[key] = value.strip()
    _require(result['kind'] in ('', 'AC', 'DC', 'Custom')
             and result['connectorType'] in ('', 'Type2', 'CCS2', 'CHAdeMO', 'Custom')
             and result['protocol'] in ('', 'OCPP 1.6J'), 'VALIDATION_FAILED')
    return result


def _matches(item, query):
    d = item['definition']
    return ((not query['q'] or query['q'].lower() in (item['title'] + ' ' + item['description'] + ' ' + d['name']).lower())
            and (not query['kind'] or d['kind'] == query['kind'])
            and (not query['connectorType'] or d['connectorType'] == query['connectorType'])
            and (not query['publisher'] or query['publisher'].lower() in item['source']['publisher'].lower())
            and (not query['protocol'] or item['protocol'] == query['protocol']))


def list_original_models(lab: Client, filters: dict | None = None) -> dict:
    selected = _filters({} if filters is None else filters)
    value = lab.call('modelcatalog.list', query=selected)
    _require(isinstance(value, dict) and set(value) == {'revision', 'source', 'query', 'items', 'total', 'inventoryMeaning'}
             and value['revision'] == _REVISION and value['query'] == selected and _text(value['inventoryMeaning']))
    _source(value['source'])
    items = value['items']
    _require(isinstance(items, list) and len(items) <= 3 and type(value['total']) is int and value['total'] == len(items))
    for item in items:
        _template(item)
        _require(item['source'] == value['source'] and _matches(item, selected))
    _require(len({item['id'] for item in items}) == len(items))
    return value  # Finite filtered catalog, never an OEM inventory or cursor page.


def inspect_original_model(lab: Client, selected: dict) -> dict:
    original = deepcopy(selected)  # Capture before any credential callback.
    _template(original)
    current = _template(lab.call('modelcatalog.get', id=original['id']))
    _require(_canonical(current) == _canonical(original))
    return current  # No current-item fallback, save, model creation or activation.
