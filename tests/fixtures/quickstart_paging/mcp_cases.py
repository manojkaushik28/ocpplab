"""Actual published MCP rpc and iterator; controlled HTTP only, no sockets."""
from pathlib import Path
from unittest.mock import patch
import importlib.util
import json
import re
import unittest

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('paging_example', ROOT / 'packages/clients/examples/mcp_readonly.py')
example = importlib.util.module_from_spec(spec)
spec.loader.exec_module(example)
TOKEN = 'synthetic-only-not-a-credential'
CURSOR = '00000000-0000-4000-8000-000000000001'


class Transport:
    def __init__(self, replies):
        self.replies = iter(replies)
        self.calls = []
        self.connections = []

    def connection(self, host, port, timeout):
        assert (host, port, timeout) == ('127.0.0.1', 8787, 10)
        owner = self

        class Connection:
            closed = False

            def request(self, method, target, payload, headers):
                assert (method, target) == ('POST', '/mcp')
                assert headers['Authorization'] == 'Bearer ' + TOKEN
                assert headers['Accept'] == 'application/json, text/event-stream'
                assert headers['MCP-Protocol-Version'] == example.VERSION
                assert headers['Origin'] == 'http://127.0.0.1:8787'
                self.message = json.loads(payload)
                owner.calls.append(self.message)

            def getresponse(self):
                status, result = next(owner.replies)
                message = self.message
                body = b'' if result is None else json.dumps({
                    'jsonrpc': '2.0', 'id': message['id'], **result,
                }).encode()

                class Response:
                    def read(self, maximum):
                        assert maximum == (1 if result is None else example.MAX_BYTES + 1)
                        return body[:maximum]

                response = Response()
                response.status = status
                return response

            def close(self):
                self.closed = True

        connection = Connection()
        self.connections.append(connection)
        return connection

    def closed(self):
        return all(connection.closed for connection in self.connections)


def bootstrap():
    return [
        (200, {'result': {'protocolVersion': example.VERSION, 'serverInfo': {'name': 'EV Lab'}}}),
        (202, None),
        # Deliberately separate discovery and station cursor domains.
        (200, {'result': {'tools': [{'name': 'other_read'}], 'nextCursor': 'discovery-only'}}),
        (200, {'result': {'tools': [{'name': 'stations_list', 'annotations': {'readOnlyHint': True}}]}}),
    ]


def page(items, cursor=None):
    return (200, {'result': {'isError': False, 'structuredContent': {'items': items, 'nextCursor': cursor}}})


class PublishedMCPPaging(unittest.TestCase):
    def run_transport(self, replies):
        transport = Transport(replies)
        self.addCleanup(lambda: self.assertTrue(transport.closed()))
        self.enterContext(patch.object(example.http.client, 'HTTPConnection', transport.connection))
        self.enterContext(patch('socket.socket', side_effect=AssertionError('NO_REAL_NETWORK')))
        return transport

    def test_two_resource_pages_are_lazy_and_use_only_original_resource_cursor(self):
        transport = self.run_transport(bootstrap() + [page([{'id': 'first'}], CURSOR), page([{'id': 'second'}])])
        pages = example.station_pages(8787, TOKEN)
        self.assertEqual(transport.calls, [])
        self.assertEqual(next(pages)['items'], [{'id': 'first'}])
        self.assertEqual(len(transport.calls), 5)
        self.assertEqual(next(pages)['items'], [{'id': 'second'}])
        with self.assertRaises(StopIteration):
            next(pages)
        self.assertEqual([call['params'] for call in transport.calls if call['method'] == 'tools/list'], [{}, {'cursor': 'discovery-only'}])
        self.assertEqual([call['params']['arguments'] for call in transport.calls if call['method'] == 'tools/call'], [{'limit': '10'}, {'limit': '10', 'cursor': CURSOR}])
        self.assertTrue(transport.closed())

    def test_rejected_second_page_never_restarts_but_explicit_new_iterator_does(self):
        rejected = (200, {'result': {'isError': True, 'content': [{'type': 'text', 'text': 'PRIVATE_UNTRUSTED_BODY'}]}})
        transport = self.run_transport(bootstrap() + [page([{'id': 'old'}], CURSOR), rejected] + bootstrap() + [page([])])
        iterator = example.station_pages(8787, TOKEN)
        next(iterator)
        with self.assertRaisesRegex(RuntimeError, '^Station page rejected') as error:
            next(iterator)
        self.assertNotIn('PRIVATE', str(error.exception))
        self.assertEqual(len(transport.calls), 6)
        with self.assertRaises(StopIteration):
            next(iterator)
        self.assertEqual(list(example.station_pages(8787, TOKEN)), [{'items': [], 'nextCursor': None}])
        self.assertEqual([call['params']['arguments'] for call in transport.calls if call['method'] == 'tools/call'][-1], {'limit': '10'})

    def test_lost_access_after_yield_is_not_an_empty_success_and_does_not_fetch_again(self):
        for status in [401, 403]:
            with self.subTest(status=status):
                transport = Transport(bootstrap() + [page([{'id': 'old'}], CURSOR), (status, None)])
                with patch.object(example.http.client, 'HTTPConnection', transport.connection):
                    iterator = example.station_pages(8787, TOKEN)
                    next(iterator)
                    with self.assertRaisesRegex(RuntimeError, '^Access denied'):
                        next(iterator)
                    with self.assertRaises(StopIteration):
                        next(iterator)
                self.assertEqual(len(transport.calls), 6)
                self.assertTrue(transport.closed())

    def test_rejected_discovery_cursor_has_fixed_actionable_message_without_tool_call(self):
        replies = bootstrap()[:3] + [(200, {'error': {'code': -32602, 'message': 'PRIVATE_UNTRUSTED_BODY'}})]
        transport = self.run_transport(replies)
        with self.assertRaisesRegex(RuntimeError, '^Discovery was rejected.*restart without the old cursor') as error:
            list(example.station_pages(8787, TOKEN))
        self.assertNotIn('PRIVATE', str(error.exception))
        self.assertFalse(any(call['method'] == 'tools/call' for call in transport.calls))
        self.assertEqual(len(transport.calls), 4)

    def test_resource_cursor_loop_is_refused_before_duplicate_page_is_yielded(self):
        transport = self.run_transport(bootstrap() + [page([{'id': 'first'}], CURSOR), page([{'id': 'duplicate'}], CURSOR)])
        iterator = example.station_pages(8787, TOKEN)
        next(iterator)
        with self.assertRaisesRegex(RuntimeError, '^The station cursor is invalid or repeated'):
            next(iterator)
        self.assertEqual(len(transport.calls), 6)

    def test_consumer_close_stops_without_another_request(self):
        transport = self.run_transport(bootstrap() + [page([{'id': 'first'}], CURSOR)])
        iterator = example.station_pages(8787, TOKEN)
        next(iterator)
        iterator.close()
        self.assertEqual(len(transport.calls), 5)
        self.assertTrue(transport.closed())

    def test_cli_quickstart_envelopes_match_checked_current_catalog_inputs(self):
        guide = (ROOT / 'docs/quickstarts/local-cli.md').read_text()
        documents = [json.loads(value) for value in re.findall(r'```json\n(.*?)\n```', guide, re.S)]
        self.assertEqual(len(documents), 2)
        expected_first = json.loads((ROOT / 'tests/fixtures/quickstart_paging/first-stations.json').read_text())
        expected_next = json.loads((ROOT / 'tests/fixtures/quickstart_paging/next-stations.json').read_text())
        self.assertEqual(documents[0], expected_first)
        self.assertEqual(documents[1]['query'].pop('cursor'), 'ORIGINAL_NEXT_CURSOR')
        expected_next['query'].pop('cursor')
        self.assertEqual(documents[1], expected_next)

    def test_missing_cursor_or_oversized_page_never_yields_a_complete_inventory(self):
        malformed = [{'items': []}, {'items': [{}] * 11, 'nextCursor': None}]
        for content in malformed:
            transport = Transport(bootstrap() + [(200, {'result': {'isError': False, 'structuredContent': content}})])
            with patch.object(example.http.client, 'HTTPConnection', transport.connection):
                with self.assertRaisesRegex(RuntimeError, '^The station page is invalid'):
                    list(example.station_pages(8787, TOKEN))
            self.assertTrue(transport.closed())
            self.assertEqual(len(transport.calls), 5)

    def test_sixteen_page_limit_is_explicit_failure_not_silent_complete(self):
        replies = [page([{'id': str(index)}], 'original-' + str(index)) for index in range(16)]
        transport = self.run_transport(bootstrap() + replies)
        iterator = example.station_pages(8787, TOKEN)
        self.assertEqual(len([next(iterator) for _ in range(16)]), 16)
        with self.assertRaisesRegex(RuntimeError, '^Station traversal exceeded 16 pages'):
            next(iterator)
        self.assertEqual(len(transport.calls), 20)


if __name__ == '__main__':
    unittest.main(verbosity=2)
