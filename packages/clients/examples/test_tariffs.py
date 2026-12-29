"""Local test-price reads/previews, never billing, writes or protocol dispatch."""
from copy import deepcopy
import re
from evcharginglab import Client, LabError


def _require(condition, code='INVALID_RESPONSE'):
    if not condition:
        raise LabError(code, 'Use the original scoped local test-price observation and decimal strings.')


def _identity(value):
    return isinstance(value, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}', value) is not None


def _scope(value):
    _require(isinstance(value, dict) and set(value) == {'workspaceId', 'environmentId'}, 'VALIDATION_FAILED')
    _require(all(isinstance(v, str) and re.fullmatch(r'[A-Za-z0-9_.-]{1,64}', v) for v in value.values()), 'VALIDATION_FAILED')
    return dict(value)  # Expected response binding, never a permission receipt.


def _resource(value, scope, revision_id=None):
    _require(isinstance(value, dict) and _identity(value.get('revisionId')))
    _require(revision_id is None or value['revisionId'] == revision_id)
    _require(value.get('partyContext') == {'kind': 'WorkspaceTest', **scope})
    definition = value.get('definition')
    _require(isinstance(definition, dict) and definition.get('format') == 'local-test-tariff@1'
             and definition.get('store') == 'StationTest' and definition.get('protocol') == 'OCPP 1.6J')
    return value  # Retired and historical revisions remain observations, not eligibility.


def list_local_tariffs(lab: Client, scope: dict, query: str = '') -> dict:
    selected = _scope(scope)
    _require(isinstance(query, str) and len(query.strip()) <= 100 and not re.search(r'[\x00-\x1f\x7f]', query), 'VALIDATION_FAILED')
    query = query.strip()
    value = lab.call('testtariffs.list', query={'store': 'StationTest', 'q': query})
    _require(isinstance(value, dict) and value.get('revision') == 'local-test-price-catalog@1'
             and value.get('query') == {'store': 'StationTest', 'q': query})
    source = value.get('source')
    _require(isinstance(source, dict) and source.get('store') == 'StationTest' and source.get('status') == 'Available')
    items = value.get('items')
    _require(isinstance(items, list) and len(items) <= 200 and value.get('limit') == 200)
    _require(type(value.get('returnedCount')) is int and value['returnedCount'] == len(items)
             and type(value.get('matchedCount')) is int and value['matchedCount'] >= len(items)
             and len(items) == min(200, value['matchedCount'])
             and type(value.get('truncated')) is bool and value['truncated'] == (value['matchedCount'] > len(items)))
    for item in items:
        _resource(item, selected)
    _require(len({item['revisionId'] for item in items}) == len(items))
    return value  # A truncated 200-row window has no cursor to invent.


def inspect_tariff(lab: Client, scope: dict, original_revision_id: str) -> dict:
    selected = _scope(scope)
    _require(_identity(original_revision_id), 'VALIDATION_FAILED')
    return _resource(lab.call('testtariffs.get', id=original_revision_id), selected, original_revision_id)


def definitive_total(preview: dict) -> str | None:
    """Display the original exact total, or None. Never sum partial Known lines."""
    _require(isinstance(preview, dict))
    if preview.get('state') == 'Unknown':
        _require('breakdown' in preview and preview['breakdown'] is None)
        return None
    _require(preview.get('state') == 'Known')
    breakdown = preview.get('breakdown')
    _require(isinstance(breakdown, dict) and breakdown.get('revision') == 'local-test-cost@1'
             and breakdown.get('currency') in ('INR', 'USD', 'EUR') and breakdown.get('precision') == 2
             and isinstance(breakdown.get('tax'), dict))
    # Validate string representation only. The server owns eligibility and calculation.
    for amount, minor in [('subtotal', 'subtotalMinor'), ('tax', 'taxMinor'), ('total', 'totalMinor')]:
        digits = breakdown.get(minor)
        _require(isinstance(digits, str) and re.fullmatch(r'0|[1-9][0-9]{0,63}', digits) is not None)
        padded = digits.zfill(3)
        rendered = breakdown['tax'].get('amount') if amount == 'tax' else breakdown.get(amount)
        _require(rendered == padded[:-2] + '.' + padded[-2:])
        if amount == 'tax':
            _require(breakdown['tax'].get('amountMinor') == digits)
    return breakdown['total']


def preview_authored_tariff(lab: Client, definition: dict, quantities: dict) -> dict:
    # Snapshot before credential callbacks; no implicit zeros or binary float rates.
    definition, quantities = deepcopy(definition), deepcopy(quantities)
    _require(isinstance(definition, dict) and isinstance(definition.get('components'), list)
             and 1 <= len(definition['components']) <= 3, 'VALIDATION_FAILED')
    for component in definition['components']:
        _require(isinstance(component, dict) and isinstance(component.get('rate'), str)
                 and re.fullmatch(r'(0|[1-9][0-9]{0,5})(\.[0-9]{1,6})?', component['rate']) is not None, 'VALIDATION_FAILED')
    _require(isinstance(quantities, dict) and set(quantities) <= {'energyWh', 'elapsedMs'}, 'VALIDATION_FAILED')
    for key, value in quantities.items():
        pattern = r'(0|[1-9][0-9]*)(\.[0-9]+)?' if key == 'energyWh' else r'0|[1-9][0-9]*'
        _require(isinstance(value, str) and len(value) <= (128 if key == 'energyWh' else 64)
                 and re.fullmatch(pattern, value) is not None, 'VALIDATION_FAILED')
    value = lab.call('testtariffs.preview', body={'definition': definition, 'quantities': quantities})
    _require(isinstance(value, dict) and value.get('revision') == 'local-authored-cost-preview@1'
             and value.get('source') == 'AuthoredPreview' and value.get('persisted') is False
             and value.get('dispatched') is False and value.get('state') == 'Known'
             and isinstance(value.get('definition'), dict) and value['definition'].get('currency') == definition.get('currency')
             and isinstance(value.get('breakdown'), dict) and value['breakdown'].get('currency') == definition.get('currency'))
    definitive_total(value)
    return value


def preview_session_cost(lab: Client, scope: dict, original_session_id: str,
                         association_revision_id: str | None = None) -> dict:
    selected = _scope(scope)
    _require(isinstance(original_session_id, str) and re.fullmatch(
        r'[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.[1-9][0-9]{0,18}', original_session_id) is not None, 'VALIDATION_FAILED')
    _require(association_revision_id is None or _identity(association_revision_id), 'VALIDATION_FAILED')
    value = lab.call('sessioncost.preview', id=original_session_id,
                     body={'associationRevisionId': association_revision_id})
    _require(isinstance(value, dict) and value.get('revision') == 'local-session-cost-preview@1'
             and value.get('source') == 'Simulated' and value.get('calculationKind') == 'RetrospectiveTest'
             and value.get('sessionId') == original_session_id)
    basis = value.get('basis')
    _require(isinstance(basis, dict) and basis.get('scope') == selected and basis.get('sessionId') == original_session_id)
    reasons = value.get('reasonCodes')
    _require(isinstance(reasons, list) and all(isinstance(reason, str) for reason in reasons))
    _require(not reasons if value.get('state') == 'Known' else bool(reasons))
    if association_revision_id is None:
        _require(value.get('state') == 'Unknown' and 'NO_ASSOCIATION' in reasons
                 and value.get('association') is None and value.get('tariff') is None)
    else:
        association = value.get('association')
        _require(isinstance(association, dict) and association.get('revisionId') == association_revision_id
                 and association.get('partyContext') == {'kind': 'WorkspaceTest', **selected})
    definitive_total(value)
    return value  # Unknown reasons/partial components remain intact, never a free session.
