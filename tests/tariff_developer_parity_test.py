"""Real-account native tariff developer parity in one owned disposable database.

Prepare first; execute only after the coordinating agent freezes API/CLI/SDK
artifacts. No owner key, normal runtime, external target or MCP write is used.
Imported support modules are aliases, never collected TestCase classes.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import select
import subprocess
import sys
import unittest
import uuid

import ci_schedule_test as support

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / '.local/dev053-parallel/developer'
EVIDENCE = ROOT / 'docs/planning/evidence/dev053-developer-parity.json'
sys.path.insert(0, str(ROOT / 'packages/clients/python'))
from evcharginglab import Client, LabError
from evcharginglab.operations import OPERATIONS as PYTHON_OPERATIONS

NEW_OPERATIONS = {
    'testtariffs.list', 'testtariffs.get', 'testtariffs.create',
    'testtariffs.revise', 'testtariffs.retire', 'testtariffs.validate',
    'testtariffs.preview', 'testtariffassociations.list',
    'testtariffassociations.get', 'testtariffassociations.create',
    'testtariffassociations.revise', 'testtariffassociations.retire',
    'sessioncost.preview', 'sessioncost.create', 'sessioncost.list',
    'sessioncost.get', 'sessioncost.export',
}
WRITE_OPERATIONS = {
    'testtariffs.create', 'testtariffs.revise', 'testtariffs.retire',
    'testtariffassociations.create', 'testtariffassociations.revise',
    'testtariffassociations.retire', 'sessioncost.create',
}
READ_OPERATIONS = NEW_OPERATIONS - WRITE_OPERATIONS


def tariff_body():
    return {'format': 'local-test-tariff@1', 'name': 'Owned developer tariff',
            'description': 'Original local test prices; never billing',
            'store': 'StationTest', 'protocol': 'OCPP 1.6J', 'currency': 'INR',
            'validFrom': '2020-01-01T00:00:00.000Z', 'validUntil': None,
            'components': [{'kind': 'Energy', 'rate': '8.50'},
                           {'kind': 'ElapsedTime', 'rate': '60'},
                           {'kind': 'Flat', 'rate': '1'}],
            'tax': {'mode': 'Exclusive', 'basisPoints': 1800},
            'calculationRevision': 'local-test-cost@1'}


def frozen_inputs():
    paths = set((ROOT / 'apps/api').glob('*.ts'))
    paths.update((ROOT / 'apps/api/migrations').glob('*.sql'))
    paths.update((ROOT / 'packages/contracts').glob('*.ts'))
    for name in [
        '.local/native/control-api', '.local/native/lab',
        'packages/clients/operations.json', 'packages/clients/catalog-provenance.json',
        'packages/clients/python/evcharginglab/__init__.py',
        'packages/clients/python/evcharginglab/operations.py',
        'packages/clients/typescript/src/index.ts',
        'packages/clients/typescript/src/operations.ts',
        'packages/clients/typescript/dist/index.js',
        'packages/clients/typescript/dist/operations.js',
        'tests/ci_schedule_test.py', 'tests/identity_integration.py',
        'tests/tariff_developer_parity_test.py', 'scripts/workspace_lab.py',
        'scripts/local_db.py', 'scripts/identity.py',
    ]:
        paths.add(ROOT / name)
    return {str(path.relative_to(ROOT)): hashlib.sha256(path.read_bytes()).hexdigest()
            for path in sorted(paths)}


class TariffDeveloperParity(unittest.TestCase):
    runner_enabled = True
    for name in ['api', 'fixture', 'login', 'otp', 'cleanup', 'environment',
                 'start', 'checked', 'credential', 'poll', 'stop_probe']:
        locals()[name] = support.CiSchedule.__dict__[name]

    @classmethod
    def setUpClass(cls):
        OUTPUT.mkdir(parents=True, exist_ok=True)
        catalog = json.loads((ROOT / 'packages/clients/operations.json').read_text())
        if catalog['revision'] != 'local-v1.26' or len(catalog['operations']) != 73:
            raise RuntimeError('Wait for the local-v1.26 / 73-operation freeze.')
        if not NEW_OPERATIONS <= {op['id'] for op in PYTHON_OPERATIONS}:
            raise RuntimeError('The Python client is missing released test-cost operations.')
        cls.input_pins = frozen_inputs()
        (OUTPUT / 'frozen-inputs.json').write_text(json.dumps(cls.input_pins, indent=2) + '\n')
        support.CiSchedule.setUpClass.__func__(cls)
        cls.addClassCleanup(cls.check_frozen_inputs)

    @classmethod
    def check_frozen_inputs(cls):
        if frozen_inputs() != cls.input_pins:
            raise RuntimeError('Central API/CLI/SDK inputs changed during tariff parity qualification.')

    def setUp(self):
        support.CiSchedule.setUp(self)

    def tearDown(self):
        self.lab.sql("UPDATE evlab.schedules SET enabled=false WHERE workspace_id='" + self.workspace + "';")

    def client(self, grant):
        return Client(base_url=self.origin, token=grant['token'],
                      workspace_id=self.workspace, environment_id='local')

    def cli(self, grant, operation, envelope, expected_exit=0):
        env = {key: value for key, value in os.environ.items() if not key.startswith('EVLAB_')}
        env['EVLAB_TOKEN'] = grant['token']
        result = subprocess.run([
            str(ROOT / '.local/native/lab'), 'call', '--operation', operation,
            '--port', str(self.port), '--workspace', self.workspace,
            '--environment', 'local', '--file', '-',
        ], input=json.dumps(envelope), cwd=ROOT, env=env, capture_output=True,
            text=True, timeout=15)
        self.assertNotIn(grant['token'], result.stdout + result.stderr,
                         'Credential appeared in native client output.')
        self.assertEqual(result.returncode, expected_exit,
                         'Unexpected native test-cost client exit.')
        return json.loads(result.stdout) if expected_exit == 0 else result.stdout + result.stderr

    def typescript(self, grant, operation, options):
        script = """import {Client} from './packages/clients/typescript/dist/index.js';
const value=JSON.parse(process.env.OWNED_TARIFF_CLIENT);
try { console.log(JSON.stringify({ok:true,result:await new Client(value.config).call(value.operation,value.options)})); }
catch(error) { console.log(JSON.stringify({ok:false,status:error.status,code:error.code})); }
"""
        payload = {'config': {'baseUrl': self.origin, 'token': grant['token'],
                              'workspaceId': self.workspace, 'environmentId': 'local'},
                   'operation': operation, 'options': options}
        result = subprocess.run(['node', '--input-type=module', '-e', script], cwd=ROOT,
            env=dict(os.environ, OWNED_TARIFF_CLIENT=json.dumps(payload)),
            capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode, 0, 'TypeScript cost client failed.')
        self.assertNotIn(grant['token'], result.stdout + result.stderr,
                         'Credential appeared in TypeScript client output.')
        return json.loads(result.stdout)

    def mcp(self, grant, method, params):
        status, value = self.api('POST', '/mcp', grant['token'], {
            'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params,
        })
        self.assertEqual(status, 200, 'Owned MCP request failed before its protocol result.')
        self.assertNotIn(grant['token'], json.dumps(value), 'Credential appeared in MCP output.')
        return value

    def python_call(self, grant, operation, options):
        translated = dict(options)
        if 'idempotencyKey' in translated:
            translated['idempotency_key'] = translated.pop('idempotencyKey')
        return self.client(grant).call(operation, **translated)

    def replay_three(self, operation, options, first='python'):
        calls = {'python': lambda: self.python_call(self.grant, operation, options),
                 'cli': lambda: self.cli(self.grant, operation, options),
                 'typescript': lambda: self.typescript(self.grant, operation, options)}
        expected = calls[first]()
        if first == 'typescript':
            self.assertTrue(expected['ok'], 'TypeScript test-cost mutation failed.')
            expected = expected['result']
        for name, call in calls.items():
            result = call()
            if name == 'typescript':
                self.assertTrue(result['ok'], 'TypeScript idempotent replay failed.')
                result = result['result']
            self.assertEqual(result, expected)
        return expected

    def tariff(self):
        return self.checked('POST', self.base + '/test-tariffs', self.human,
                            tariff_body(), 201, str(uuid.uuid4()))

    def explicit_station(self):
        model = self.checked('POST', self.base + '/models', self.human, {
            'name': 'Owned explicit developer cost model', 'kind': 'AC',
            'maxPowerKw': 7.4, 'connectorType': 'Type2',
        }, 201, str(uuid.uuid4()))
        self.assertEqual(model['schemaRevision'], 'local-single-model@2')
        return self.checked('POST', self.base + '/stations', self.human, {
            'identity': 'COST-DX-' + uuid.uuid4().hex[:12],
            'modelRevisionId': model['revisionId'], 'targetRevisionId': 'internal-reference@1',
        }, 201, str(uuid.uuid4()))

    def association_body(self, tariff, station):
        return {'format': 'local-test-tariff-association@1',
                'name': 'Owned developer association', 'description': 'Original E1/C1 test binding',
                'store': 'StationTest', 'protocol': 'OCPP 1.6J',
                'stationId': station['id'], 'expectedStationRevision': station['revision'],
                'evseId': 1, 'connectorId': 1, 'tariffRevisionId': tariff['revisionId'],
                'validFrom': tariff['definition']['validFrom'],
                'validUntil': tariff['definition']['validUntil']}

    def association(self, tariff, station):
        return self.checked('POST', self.base + '/test-tariff-associations', self.human,
                            self.association_body(tariff, station), 201, str(uuid.uuid4()))

    def executed(self, station):
        run = self.checked('POST', self.base + '/runs', self.human, {
            'stationId': station['id'], 'suiteRevisionId': 'local-charge@1', 'seed': 0,
        }, 202, str(uuid.uuid4()))
        result = self.poll(lambda: self.checked('GET', self.base + '/runs/' + run['id'], self.human),
                           lambda row: row['state'] not in ['Queued', 'Running'],
                           'Owned developer cost run did not finish.', seconds=12)
        self.assertEqual((result['state'], result['gate']), ('Passed', 'Passed'))
        session = self.checked('GET', self.base + '/session-history?runId=' + run['id'], self.human)['items'][0]
        return result, session

    def cost_fixture(self, legacy=False):
        tariff, station = self.tariff(), self.station if legacy else self.explicit_station()
        association = self.association(tariff, station)
        run, session = self.executed(station)
        preview = self.checked('POST', self.base + '/session-history/' + session['id'] + '/cost-preview',
                               self.human, {'associationRevisionId': association['revisionId']})
        return tariff, station, association, run, session, preview

    def seal(self, session, preview):
        return self.checked('POST', self.base + '/session-history/' + session['id'] + '/cost-estimates',
            self.human, {'associationRevisionId': preview['association']['revisionId'],
                         'expectedEvidenceFingerprint': preview['evidenceFingerprint']}, 201, str(uuid.uuid4()))

    def read_cases(self, tariff, association, session, estimate):
        return {
            'testtariffs.list': {'query': {'store': 'StationTest'}},
            'testtariffs.get': {'id': tariff['revisionId']},
            'testtariffs.validate': {'body': tariff_body()},
            'testtariffs.preview': {'body': {'definition': tariff_body(),
                                            'quantities': {'energyWh': '1500', 'elapsedMs': '90000'}}},
            'testtariffassociations.list': {'query': {'store': 'StationTest', 'stationId': association['definition']['stationId']}},
            'testtariffassociations.get': {'id': association['revisionId']},
            'sessioncost.preview': {'id': session['id'], 'body': {'associationRevisionId': association['revisionId']}},
            'sessioncost.list': {'id': session['id']},
            'sessioncost.get': {'id': estimate['id']},
            'sessioncost.export': {'id': estimate['id']},
        }

    def mutation_cases(self, tariff, station, association, session, preview):
        return {
            'testtariffs.create': {'body': tariff_body()},
            'testtariffs.revise': {'id': tariff['revisionId'], 'body': tariff_body()},
            'testtariffs.retire': {'id': tariff['revisionId'], 'body': {'expectedAvailabilityRevision': 0}},
            'testtariffassociations.create': {'body': self.association_body(tariff, station)},
            'testtariffassociations.revise': {'id': association['revisionId'], 'body': association['definition']},
            'testtariffassociations.retire': {'id': association['revisionId'], 'body': {'expectedAvailabilityRevision': 0}},
            'sessioncost.create': {'id': session['id'], 'body': {'associationRevisionId': association['revisionId'],
                                                              'expectedEvidenceFingerprint': preview['evidenceFingerprint']}},
        }

    def counts(self):
        scope = "workspace_id='" + self.workspace + "'"
        return self.lab.sql("SELECT json_build_array((SELECT count(*) FROM evlab.test_tariffs WHERE " + scope + "),"
            "(SELECT count(*) FROM evlab.test_tariff_associations WHERE " + scope + "),"
            "(SELECT count(*) FROM evlab.test_session_cost_estimates WHERE " + scope + "),"
            "(SELECT count(*) FROM evlab.audit WHERE " + scope + " AND action LIKE '%testcost%' OR " + scope + " AND action LIKE 'testtariff%'));" )

    def set_operations(self, grant, operations):
        self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='" + json.dumps(sorted(operations))
                     + "'::jsonb WHERE id='" + grant['id'] + "' AND workspace_id='" + self.workspace + "';")

    def test_01_all17_released_operations_and_actual_read_only_mcp_catalog(self):
        grant = self.credential(['read', 'write', 'export'])
        catalog = self.checked('GET', '/v1/catalog', grant['token'])
        self.assertEqual((catalog['revision'], len(catalog['operations'])), ('local-v1.26', 73))
        self.assertTrue(NEW_OPERATIONS <= {operation['id'] for operation in catalog['operations']})
        schema = subprocess.run([str(ROOT / '.local/native/lab'), '--schema'], cwd=ROOT,
                                capture_output=True, text=True, timeout=15)
        self.assertEqual(schema.returncode, 0, 'Native account-free discovery failed.')
        self.assertEqual(json.loads(schema.stdout), catalog)
        self.assertEqual(self.mcp(grant, 'initialize', {})['result']['serverInfo']['version'], 'local-v1.26')
        names = {tool['name'] for tool in self.mcp(grant, 'tools/list', {})['result']['tools']}
        self.assertTrue({op.replace('.', '_') for op in READ_OPERATIONS} <= names)
        self.assertFalse({op.replace('.', '_') for op in WRITE_OPERATIONS} & names)
        read = self.credential(['read'])
        self.assertNotIn('sessioncost_export', {tool['name'] for tool in self.mcp(read, 'tools/list', {})['result']['tools']})

    def test_02_all7_mutations_share_python_typescript_cli_original_receipts(self):
        key = str(uuid.uuid4())
        tariff = self.replay_three('testtariffs.create', {'body': tariff_body(), 'idempotencyKey': key})
        revised = self.replay_three('testtariffs.revise', {'id': tariff['revisionId'],
            'body': {**tariff_body(), 'name': 'Owned revised developer tariff'}, 'idempotencyKey': str(uuid.uuid4())}, 'typescript')
        self.assertEqual(revised['revision'], 2)
        station = self.explicit_station()
        association = self.replay_three('testtariffassociations.create', {
            'body': self.association_body(tariff, station), 'idempotencyKey': str(uuid.uuid4())}, 'cli')
        association = self.replay_three('testtariffassociations.revise', {'id': association['revisionId'],
            'body': {**association['definition'], 'name': 'Owned revised developer association'},
            'idempotencyKey': str(uuid.uuid4())})
        run, session = self.executed(station)
        preview = self.python_call(self.grant, 'sessioncost.preview', {'id': session['id'], 'body': {'associationRevisionId': association['revisionId']}})
        self.assertEqual(preview['state'], 'Known')
        saved = self.replay_three('sessioncost.create', {'id': session['id'], 'body': {
            'associationRevisionId': association['revisionId'], 'expectedEvidenceFingerprint': preview['evidenceFingerprint']},
            'idempotencyKey': str(uuid.uuid4())}, 'typescript')
        self.assertEqual(saved['observation']['basis']['energyWh'], '123')
        for operation, revision in [('testtariffassociations.retire', association['revisionId']),
                                    ('testtariffs.retire', tariff['revisionId'])]:
            retired = self.replay_three(operation, {'id': revision, 'body': {'expectedAvailabilityRevision': 0},
                                                   'idempotencyKey': str(uuid.uuid4())}, 'cli')
            self.assertEqual(retired['availability']['state'], 'Retired')
        self.assertEqual(self.python_call(self.grant, 'sessioncost.get', {'id': saved['id']}), saved)

    def test_03_all10_reads_match_both_sdks_cli_and_actual_mcp_with_known_evidence(self):
        tariff, station, association, run, session, preview = self.cost_fixture()
        self.assertEqual((preview['state'], preview['basis']['originalBinding']['state']), ('Known', 'Known'))
        saved = self.seal(session, preview)
        reader = self.credential(['read', 'export'])
        before = self.lab.sql("SELECT count(*) FROM evlab.test_session_cost_estimates WHERE workspace_id='" + self.workspace + "';")
        cases = self.read_cases(tariff, association, session, saved)
        self.assertEqual(set(cases), READ_OPERATIONS)
        for operation, options in cases.items():
            with self.subTest(operation=operation):
                python = self.python_call(reader, operation, options)
                typescript = self.typescript(reader, operation, options)
                self.assertTrue(typescript['ok'], 'TypeScript read-only cost operation failed.')
                self.assertEqual(python, typescript['result'])
                self.assertEqual(python, self.cli(reader, operation, options))
                arguments = {key: value for key, value in options.items() if key != 'query'}
                arguments.update(options.get('query', {}))
                mcp = self.mcp(reader, 'tools/call', {'name': operation.replace('.', '_'), 'arguments': arguments})['result']
                self.assertFalse(mcp['isError'])
                self.assertEqual(python, mcp['structuredContent'])
                text = json.dumps(mcp)
                self.assertNotIn('transactionId', text)
                self.assertNotIn('messageId', text)
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.test_session_cost_estimates WHERE workspace_id='" + self.workspace + "';"), before)
        self.assertEqual(self.checked('GET', self.base + '/session-history/' + session['id'], self.human)['measurements']['pricing']['state'], 'Unavailable')

    def test_04_real_viewer_foreign_export_and_read_only_mcp_denials(self):
        tariff, station, association, run, session, preview = self.cost_fixture()
        saved = self.seal(session, preview)
        viewer = self.fixture()
        viewer_token = self.login(viewer, '2')['access_token']
        invite = self.checked('POST', self.base + '/invitations', self.human,
                              {'email': viewer['username'], 'role': 'Viewer'}, 201)
        self.checked('POST', '/v1/invitations/accept', viewer_token, {'token': invite['token']})
        self.checked('GET', self.base + '/test-tariffs/' + tariff['revisionId'], viewer_token)
        self.checked('POST', self.base + '/session-history/' + session['id'] + '/cost-preview', viewer_token,
                     {'associationRevisionId': association['revisionId']})
        self.checked('POST', self.base + '/test-tariffs', viewer_token, tariff_body(), 403, str(uuid.uuid4()))
        self.checked('POST', self.base + '/session-history/' + session['id'] + '/cost-estimates', viewer_token,
                     {'associationRevisionId': association['revisionId'], 'expectedEvidenceFingerprint': preview['evidenceFingerprint']}, 403, str(uuid.uuid4()))
        self.checked('GET', self.base + '/session-cost-estimates/' + saved['id'] + '/export', viewer_token, status=403)
        outsider = self.fixture()
        foreign = self.login(outsider, '2')['access_token']
        for path in ['/test-tariffs/' + tariff['revisionId'], '/test-tariff-associations/' + association['revisionId'],
                     '/session-cost-estimates/' + saved['id']]:
            self.checked('GET', self.base + path, foreign, status=404)
        reader = self.credential(['read'])
        with self.assertRaises(LabError) as caught:
            self.python_call(reader, 'sessioncost.export', {'id': saved['id']})
        self.assertEqual(caught.exception.status, 403)
        for operation in WRITE_OPERATIONS:
            response = self.mcp(self.grant, 'tools/call', {'name': operation.replace('.', '_'), 'arguments': {}})
            self.assertEqual(response['error']['code'], -32602)

    def test_05_frozen_old_grant_does_not_gain_any17_new_operations(self):
        tariff, station, association, run, session, preview = self.cost_fixture()
        saved = self.seal(session, preview)
        legacy = self.credential(['read', 'write', 'export'])
        old_operations = {operation['id'] for operation in PYTHON_OPERATIONS} - NEW_OPERATIONS
        self.set_operations(legacy, old_operations)
        before = self.counts()
        cases = {**self.read_cases(tariff, association, session, saved),
                 **self.mutation_cases(tariff, station, association, session, preview)}
        self.assertEqual(set(cases), NEW_OPERATIONS)
        for operation, options in cases.items():
            if operation in WRITE_OPERATIONS:
                options = {**options, 'idempotencyKey': str(uuid.uuid4())}
            with self.subTest(operation=operation):
                with self.assertRaises(LabError) as caught:
                    self.python_call(legacy, operation, options)
                self.assertEqual(caught.exception.status, 403)
        self.checked('GET', '/v1/catalog', legacy['token'])
        names = {tool['name'] for tool in self.mcp(legacy, 'tools/list', {})['result']['tools']}
        self.assertFalse({op.replace('.', '_') for op in NEW_OPERATIONS} & names)
        actual = json.loads(self.lab.sql("SELECT allowed_operations FROM evlab.developer_credentials WHERE id='" + legacy['id'] + "';"))
        self.assertEqual(set(actual), old_operations)
        self.assertEqual(self.counts(), before)

    def test_06_exact_operation_grants_are_not_interchangeable_across_clients(self):
        body, reader = tariff_body(), self.credential(['read'])
        self.set_operations(reader, {'testtariffs.validate'})
        valid = self.python_call(reader, 'testtariffs.validate', {'body': body})
        self.assertTrue(valid['valid'])
        self.assertFalse(valid['persisted'])
        names = {tool['name'] for tool in self.mcp(reader, 'tools/list', {})['result']['tools']}
        self.assertEqual(names, {'testtariffs_validate'})
        preview = {'body': {'definition': body, 'quantities': {'energyWh': '1500', 'elapsedMs': '90000'}}}
        with self.assertRaises(LabError) as caught:
            self.python_call(reader, 'testtariffs.preview', preview)
        self.assertEqual(caught.exception.status, 403)
        typescript = self.typescript(reader, 'testtariffs.preview', preview)
        self.assertEqual((typescript['ok'], typescript['status']), (False, 403))
        self.cli(reader, 'testtariffs.preview', preview, expected_exit=2)
        self.assertEqual(self.mcp(reader, 'tools/call', {'name': 'testtariffs_preview', 'arguments': preview})['error']['code'], -32602)
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.test_tariffs WHERE workspace_id='" + self.workspace + "';"), '0')

    def blocked(self, method, path, token, body, lock_sql, query_pattern, mutate):
        lock = subprocess.Popen([
            self.lab.db.tool('psql'), '-X', '-w', '-h', '127.0.0.1', '-p', self.lab.db.PORT,
            '-U', 'lab', '-d', 'ev_charging_lab_test', '-qAt', '-v', 'ON_ERROR_STOP=1',
        ], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        try:
            lock.stdin.write("BEGIN;" + lock_sql + ";SELECT 'owned-tariff-wait';SELECT pg_sleep(2);COMMIT;\n")
            lock.stdin.flush()
            self.assertTrue(select.select([lock.stdout], [], [], 5)[0])
            first = lock.stdout.readline().strip()
            self.assertIn(first, [self.workspace, 'owned-tariff-wait'])
            if first == self.workspace:
                self.assertEqual(lock.stdout.readline().strip(), 'owned-tariff-wait')
            with ThreadPoolExecutor(max_workers=1) as pool:
                pending = pool.submit(self.api, method, path, token, body, str(uuid.uuid4()))
                self.poll(lambda: self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE '" + query_pattern + "';"),
                          lambda value: value == '1', 'Cost request did not reach the actual owned source/workspace wait.')
                mutate()
                status, value = pending.result(timeout=8)
                self.assertEqual(status, 403)
                for field in ['definition', 'observation', 'basis', 'breakdown', 'items']:
                    self.assertNotIn(field, value)
        finally:
            lock.stdin.close()
            lock.wait(timeout=5)
            lock.stdout.close()
            lock.stderr.close()

    def test_07_operation_revoked_during_workspace_wait_creates_no_tariff_or_audit(self):
        before = self.counts()
        self.blocked('POST', self.base + '/test-tariffs', self.grant['token'], tariff_body(),
            "SELECT id FROM evlab.workspaces WHERE id='" + self.workspace + "' FOR UPDATE",
            'SELECT id FROM evlab.workspaces%',
            lambda: self.set_operations(self.grant, {'stations.list'}))
        self.assertEqual(self.counts(), before)

    def test_08_source_wait_rechecks_service_operation_and_human_logout(self):
        tariff = self.tariff()
        path = self.base + '/test-tariffs/' + tariff['revisionId']
        before = self.counts()
        self.blocked('GET', path, self.grant['token'], None,
            'LOCK TABLE evlab.test_tariffs IN ACCESS EXCLUSIVE MODE', 'SELECT r.%FROM evlab.test_tariffs%',
            lambda: self.set_operations(self.grant, {'stations.list'}))
        self.blocked('GET', path, self.human, None,
            'LOCK TABLE evlab.test_tariffs IN ACCESS EXCLUSIVE MODE', 'SELECT r.%FROM evlab.test_tariffs%',
            lambda: support.identity_setup.http(self.realm + '/users/' + self.owner['id'] + '/logout',
                                                'POST', token=support.identity_setup.admin_token()))
        self.assertEqual(self.counts(), before)


if __name__ == '__main__':
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(TariffDeveloperParity)
    names = [case.id() for case in suite]
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    report = {
        'task': 'DEV-053', 'status': 'Passed' if result.wasSuccessful() else 'Failed',
        'qualifiedAt': datetime.now(timezone.utc).isoformat(),
        'catalog': {'revision': 'local-v1.26', 'operations': 73, 'newTestCostOperations': 17,
                    'readOnlyCostMcpTools': 10, 'writeOperationsNeverExposedByMcp': 7},
        'testsRun': result.testsRun, 'failures': len(result.failures), 'errors': len(result.errors),
        'skipped': len(result.skipped), 'cases': names,
        'inputs': getattr(TariffDeveloperParity, 'input_pins', {}),
        'coverage': [
            'Actual local Keycloak MFA accounts and scoped issued service credentials',
            'Python/TypeScript generic calls and native CLI receipts for all seven new writes',
            'All ten new reads through both SDKs/native CLI/actual read-only MCP',
            'Fresh explicit model@2, actual native session endpoint evidence and immutable cost seal',
            'Real Viewer/foreign/export denials, frozen old operation lists and exact-operation narrowing',
            'Observed native PostgreSQL workspace/source waits, service-operation revocation and human logout',
        ],
        'limitations': [
            'Focused local subset; not full DEV-053/SCN-27/AC-27/client/accessibility/release acceptance',
            'No UI/assistive-technology, physical/proxy/roaming, live tariff/tax/payment or hosted deployment qualification',
            'Generic legacy models intentionally remain Unknown; no historical station revision inferred',
            'No owner keys, normal runtime, external requests, new protocol activation or MCP writes',
        ],
        'ownedOutputs': str(OUTPUT.relative_to(ROOT)),
    }
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / 'result.json').write_text(json.dumps(report, indent=2) + '\n')
    if result.wasSuccessful():
        EVIDENCE.write_text(json.dumps(report, indent=2) + '\n')
    sys.exit(0 if result.wasSuccessful() else 1)
