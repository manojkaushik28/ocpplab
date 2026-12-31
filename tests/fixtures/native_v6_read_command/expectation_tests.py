"""Controlled receipt/journal expectation mechanics; no actual device claim."""
from pathlib import Path
import copy
import importlib.util
import unittest

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('read_command_expectations', HERE / 'consumer.py')
consumer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(consumer)


def journal():
    return {
        'result': {
            'status': 'Finished', 'current': {'gate': 'Passed'},
            'recorded': {'gate': 'Passed'}, 'common': {'currentGate': 'Passed'},
            'comparisons': [{'status': 'Matched'}],
        },
        'coverage': {'authoredCaseCount': 1, 'normalizedCaseCount': 1},
        'cleanup': {'status': 'Complete'},
        'cases': [{
            'kind': 'Command', 'caseKey': 'ReadIndicator', 'commandKind': 'ReadSettings',
            'delivery': 'Acknowledged', 'sources': [{'controlled': True}],
            'response': {'getVariableResult': [{
                'component': {'name': 'EvLabCtrlr'}, 'variable': {'name': 'IndicatorEnabled'},
                'attributeType': 'Actual', 'attributeStatus': 'Accepted', 'attributeValue': 'false',
            }]},
        }],
    }


class ReadExpectations(unittest.TestCase):
    def test_exact_existing_plan_request_and_explicit_confirmation(self):
        actual = consumer.command_intent()
        self.assertEqual(actual, {
            'format': 'local-device201-planned-command-intent@1', 'caseKey': 'ReadIndicator',
            'request': consumer.bodies.plan()['cases'][0]['action']['request'],
            'confirmation': 'ExecuteOnOwnedLocalVirtualStation',
        })

    def test_complete_selected_read_truth(self):
        consumer.require_command_journal(journal())

    def test_receipt_or_missing_normalized_case_is_not_outcome(self):
        value = journal()
        value['coverage']['normalizedCaseCount'] = 0
        value['cases'] = []
        with self.assertRaisesRegex(AssertionError, '^ORIGINAL_READ_COMPARISON_REQUIRED$'):
            consumer.require_command_journal(value)

    def test_unconfirmed_delivery_cannot_pass(self):
        value = journal()
        value['cases'][0]['delivery'] = 'Unconfirmed'
        with self.assertRaisesRegex(AssertionError, '^ORIGINAL_ACKNOWLEDGED_READ_REQUIRED$'):
            consumer.require_command_journal(value)

    def test_accepted_wrong_value_is_not_original_model_truth(self):
        value = journal()
        value['cases'][0]['response']['getVariableResult'][0]['attributeValue'] = 'true'
        with self.assertRaisesRegex(AssertionError, '^INDEPENDENT_INITIAL_MODEL_READ_REQUIRED$'):
            consumer.require_command_journal(value)

    def test_wrong_selector_and_extra_item_are_rejected(self):
        for mutate in [
            lambda rows: rows[0]['variable'].update(name='OutputLimit'),
            lambda rows: rows.append(copy.deepcopy(rows[0])),
        ]:
            value = journal()
            mutate(value['cases'][0]['response']['getVariableResult'])
            with self.assertRaisesRegex(AssertionError, '^INDEPENDENT_INITIAL_MODEL_READ_REQUIRED$'):
                consumer.require_command_journal(value)

    def test_blocked_gate_and_uncertain_cleanup_cannot_pass(self):
        value = journal()
        value['result']['current']['gate'] = 'Blocked'
        with self.assertRaisesRegex(AssertionError, '^ORIGINAL_READ_ASSESSMENT_MUST_PASS$'):
            consumer.require_command_journal(value)
        value = journal()
        value['cleanup']['status'] = 'Uncertain'
        with self.assertRaisesRegex(AssertionError, '^ACTUAL_RETAINED_COMPLETE_CLEANUP_REQUIRED$'):
            consumer.require_command_journal(value)


if __name__ == '__main__':
    unittest.main(verbosity=2)
