"""Owned real-account developer parity for the six synthetic authorization operations.

Run only after the central API/CLI/SDK build is frozen. No provider, physical
target, owner credential, normal application database or MCP write is used.
"""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest
import uuid

import ci_schedule_test as support
import authorization_catalog_test as catalog_support

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / '.local/dev052-parallel/developer'
sys.path.insert(0, str(ROOT / 'packages/clients/python'))
from evcharginglab import Client, LabError
from evcharginglab.operations import OPERATIONS as PYTHON_OPERATIONS

AUTHORIZATION_OPERATIONS = {
    'authorizationcatalog.list', 'authorizationcatalog.get',
    'authorizationcatalog.validate', 'authorizationcatalog.create',
    'authorizationcatalog.revise', 'authorizationstate.get',
}
READ_TOOLS = {
    'authorizationcatalog_list', 'authorizationcatalog_get',
    'authorizationcatalog_validate', 'authorizationstate_get',
}
QUICKSTART = ROOT / 'packages/clients/examples/authorization-quickstart.ts'
COMPILED_QUICKSTART = OUTPUT / 'compiled/packages/clients/examples/authorization-quickstart.js'


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def frozen_inputs():
    names = [
        '.local/native/control-api', '.local/native/lab',
        'apps/api/migrations/043_synthetic_authorization_catalog.sql',
        'packages/clients/operations.json', 'packages/clients/catalog-provenance.json',
        'packages/clients/python/evcharginglab/__init__.py',
        'packages/clients/python/evcharginglab/operations.py',
        'packages/clients/typescript/src/index.ts',
        'packages/clients/typescript/src/operations.ts',
        'packages/clients/typescript/dist/index.js',
        'packages/clients/typescript/dist/operations.js',
        'tests/ci_schedule_test.py', 'tests/authorization_catalog_test.py',
        'tests/identity_integration.py', 'scripts/workspace_lab.py',
        'tests/authorization_developer_parity_test.py',
        'packages/clients/examples/authorization-quickstart.ts',
    ]
    return {name: sha(ROOT / name) for name in names}


class AuthorizationDeveloperParity(unittest.TestCase):
    runner_enabled = True
    for name in ['api', 'fixture', 'login', 'otp', 'cleanup', 'environment',
                 'start', 'checked', 'credential', 'poll', 'stop_probe']:
        locals()[name] = support.CiSchedule.__dict__[name]

    @classmethod
    def setUpClass(cls):
        OUTPUT.mkdir(parents=True, exist_ok=True)
        generated = json.loads((ROOT / 'packages/clients/operations.json').read_text())
        if generated['revision'] != 'local-v1.26' or len(generated['operations']) != 73:
            raise RuntimeError('Wait for the central local-v1.26 / 73-operation artifact freeze.')
        if not AUTHORIZATION_OPERATIONS <= {op['id'] for op in PYTHON_OPERATIONS}:
            raise RuntimeError('The frozen Python client does not contain the new operations.')
        cls.input_pins = frozen_inputs()
        (OUTPUT / 'frozen-inputs.json').write_text(json.dumps(cls.input_pins, indent=2) + '\n')
        command = [
            str(ROOT / 'node_modules/.bin/tsc'), '--target', 'ES2022', '--module', 'ES2022',
            '--moduleResolution', 'Bundler', '--strict', '--skipLibCheck', '--rootDir',
            str(ROOT), '--outDir', str(OUTPUT / 'compiled'), str(QUICKSTART),
        ]
        result = subprocess.run(command, cwd=ROOT, capture_output=True, text=True, timeout=45)
        (OUTPUT / 'quickstart-compile.log').write_text(result.stdout + result.stderr)
        if result.returncode:
            raise RuntimeError('The typed authorization quickstart did not compile; inspect its owned log.')
        support.CiSchedule.setUpClass.__func__(cls)
        cls.addClassCleanup(cls.check_frozen_inputs)

    @classmethod
    def check_frozen_inputs(cls):
        if frozen_inputs() != cls.input_pins:
            raise RuntimeError('Central artifacts changed during developer parity qualification.')

    def setUp(self):
        support.CiSchedule.setUp(self)

    def tearDown(self):
        self.lab.sql("UPDATE evlab.schedules SET enabled=false WHERE workspace_id='" + self.workspace + "';")
        for run in self.checked('GET', self.base + '/runs', self.human)['items']:
            if run['state'] in ['Queued', 'Running']:
                self.checked('POST', self.base + '/runs/' + run['id'] + '/cancel', self.human, {})

    def client(self, grant):
        return Client(base_url=self.origin, token=grant['token'],
                      workspace_id=self.workspace, environment_id='local')

    def cli(self, grant, operation, envelope, expected_exit=0):
        env = {k: v for k, v in os.environ.items() if not k.startswith('EVLAB_')}
        env['EVLAB_TOKEN'] = grant['token']
        result = subprocess.run([
            str(ROOT / '.local/native/lab'), 'call', '--operation', operation,
            '--port', str(self.port), '--workspace', self.workspace,
            '--environment', 'local', '--file', '-',
        ], input=json.dumps(envelope), cwd=ROOT, env=env, capture_output=True,
            text=True, timeout=15)
        self.assertFalse(grant['token'] in result.stdout + result.stderr,
                         'A developer credential appeared in client output.')
        self.assertEqual(result.returncode, expected_exit,
                         'The native authorization call returned an unexpected exit code.')
        if expected_exit:
            return result.stdout + result.stderr
        return json.loads(result.stdout)

    def typescript(self, grant, operation, options):
        script = """import {Client} from './packages/clients/typescript/dist/index.js';
const input=JSON.parse(process.env.OWNED_AUTHORIZATION_PARITY);
const client=new Client(input.config);
try { const result=await client.call(input.operation,input.options);console.log(JSON.stringify({ok:true,result})); }
catch(error) { console.log(JSON.stringify({ok:false,code:error.code,status:error.status})); }
"""
        config = {'baseUrl': self.origin, 'token': grant['token'],
                  'workspaceId': self.workspace, 'environmentId': 'local'}
        result = subprocess.run(['node', '--input-type=module', '-e', script], cwd=ROOT,
            env=dict(os.environ, OWNED_AUTHORIZATION_PARITY=json.dumps({
                'config': config, 'operation': operation, 'options': options,
            })), capture_output=True, text=True, timeout=15)
        self.assertEqual(result.returncode, 0, 'The owned TypeScript authorization client failed.')
        self.assertFalse(grant['token'] in result.stdout + result.stderr,
                         'A developer credential appeared in client output.')
        return json.loads(result.stdout)

    def mcp(self, grant, method, params):
        status, response = self.api('POST', '/mcp', grant['token'], {
            'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params,
        })
        self.assertEqual(status, 200, 'The owned MCP request failed before its protocol result.')
        self.assertFalse(grant['token'] in json.dumps(response),
                         'A developer credential appeared in an MCP result.')
        return response

    def catalog(self):
        return self.checked('POST', self.base + '/authorization-catalogs', self.human,
                            catalog_support.catalog_body(), 201, str(uuid.uuid4()))

    def workflow(self):
        steps = [
            {'kind': 'connect'}, {'kind': 'authorize'}, {'kind': 'test-cache-reset'},
            {'kind': 'authorize'}, {'kind': 'local-start'}, {'kind': 'local-stop'},
        ]
        return self.checked('POST', self.base + '/suites', self.human, {
            'name': 'Original developer authorization quickstart',
            'formatRevision': 'local-suite@4', 'steps': steps,
            'workflow': catalog_support.graph(steps),
        }, 201, str(uuid.uuid4()))

    def run_input(self, catalog, suite):
        return {'stationId': self.station['id'], 'suiteRevisionId': suite['revisionId'],
                'seed': 0, 'authorizationSelection': {
                    'catalogRevisionId': catalog['revisionId'], 'alias': 'LAB_MEMBER',
                }}

    def complete_run(self, catalog, suite):
        run = self.checked('POST', self.base + '/runs', self.human,
                           self.run_input(catalog, suite), 202, str(uuid.uuid4()))
        return self.poll(lambda: self.checked('GET', self.base + '/runs/' + run['id'], self.human),
                         lambda r: r['state'] not in ['Queued', 'Running'],
                         'The owned authorization quickstart did not finish.', seconds=12)

    def test_01_all_six_operations_and_actual_read_only_mcp_validation_are_discoverable(self):
        grant = self.credential(['read'])
        catalog = self.checked('GET', '/v1/catalog', grant['token'])
        self.assertEqual(catalog['revision'], 'local-v1.26')
        self.assertEqual(len(catalog['operations']), 73)
        self.assertTrue(AUTHORIZATION_OPERATIONS <= {op['id'] for op in catalog['operations']})
        schema = subprocess.run([str(ROOT / '.local/native/lab'), '--schema'], cwd=ROOT,
                                capture_output=True, text=True, timeout=15)
        self.assertEqual(schema.returncode, 0, 'Account-free native discovery failed.')
        self.assertEqual(json.loads(schema.stdout), catalog)
        tools = self.mcp(grant, 'tools/list', {})['result']['tools']
        names = {tool['name'] for tool in tools}
        self.assertTrue(READ_TOOLS <= names)
        self.assertFalse({'authorizationcatalog_create', 'authorizationcatalog_revise'} & names)
        before = self.lab.sql("SELECT count(*) FROM evlab.authorization_catalogs WHERE workspace_id='" + self.workspace + "';")
        body = catalog_support.catalog_body()
        python = self.client(grant).call('authorizationcatalog.validate', body=body)
        typescript = self.typescript(grant, 'authorizationcatalog.validate', {'body': body})
        native = self.cli(grant, 'authorizationcatalog.validate', {'body': body})
        mcp = self.mcp(grant, 'tools/call', {'name': 'authorizationcatalog_validate', 'arguments': {'body': body}})['result']
        self.assertTrue(typescript['ok'])
        self.assertEqual(python, typescript['result'])
        self.assertEqual(python, native)
        self.assertFalse(mcp['isError'])
        self.assertEqual(python, mcp['structuredContent'])
        self.assertFalse(python['persisted'])
        self.assertFalse(python['dispatched'])
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.authorization_catalogs WHERE workspace_id='" + self.workspace + "';"), before)

    def test_02_python_typescript_and_native_cli_share_create_revise_and_original_receipts(self):
        client = self.client(self.grant)
        body, key = catalog_support.catalog_body(), str(uuid.uuid4())
        first = client.call('authorizationcatalog.create', body=body, idempotency_key=key)
        self.assertEqual(first, self.cli(self.grant, 'authorizationcatalog.create', {'body': body, 'idempotencyKey': key}))
        replay = self.typescript(self.grant, 'authorizationcatalog.create', {'body': body, 'idempotencyKey': key})
        self.assertTrue(replay['ok'])
        self.assertEqual(first, replay['result'])
        changed, revise_key = catalog_support.catalog_body('Blocked'), str(uuid.uuid4())
        revised = self.typescript(self.grant, 'authorizationcatalog.revise', {
            'id': first['revisionId'], 'body': changed, 'idempotencyKey': revise_key,
        })
        self.assertTrue(revised['ok'])
        self.assertEqual(revised['result']['revision'], 2)
        self.assertEqual(revised['result'], client.call('authorizationcatalog.revise',
            id=first['revisionId'], body=changed, idempotency_key=revise_key))
        self.assertEqual(revised['result'], self.cli(self.grant, 'authorizationcatalog.revise', {
            'id': first['revisionId'], 'body': changed, 'idempotencyKey': revise_key,
        }))
        self.assertEqual(client.call('authorizationcatalog.get', id=first['revisionId']), first)
        self.assertEqual(self.cli(self.grant, 'authorizationcatalog.get', {'id': first['revisionId']}), first)
        detail = self.typescript(self.grant, 'authorizationcatalog.get', {'id': first['revisionId']})
        self.assertTrue(detail['ok'])
        self.assertEqual(detail['result'], first)
        mcp = self.mcp(self.grant, 'tools/call', {
            'name': 'authorizationcatalog_get', 'arguments': {'id': first['revisionId']},
        })['result']
        self.assertFalse(mcp['isError'])
        self.assertEqual(mcp['structuredContent'], first)
        with self.assertRaises(LabError) as caught:
            client.call('authorizationcatalog.revise', id=first['revisionId'],
                        body=changed, idempotency_key=str(uuid.uuid4()))
        self.assertEqual((caught.exception.status, caught.exception.code), (409, 'REVISION_CONFLICT'))
        page = client.call('authorizationcatalog.list', query={'store': 'StationTest'})
        self.assertEqual((page['matchedCount'], page['returnedCount']), (2, 2))

    def test_03_compiled_typed_quickstart_executes_real_run_and_all_clients_read_its_observations(self):
        catalog, suite = self.catalog(), self.workflow()
        script = """import {runAuthorizationQuickstart} from './.local/dev052-parallel/developer/compiled/packages/clients/examples/authorization-quickstart.js';
const value=JSON.parse(process.env.OWNED_AUTHORIZATION_QUICKSTART);
try { console.log(JSON.stringify({ok:true,run:await runAuthorizationQuickstart(value.config,value.input,value.key)})); }
catch(error) { console.log(JSON.stringify({ok:false,code:error.code,status:error.status})); }
"""
        payload = {'config': {'baseUrl': self.origin, 'token': self.grant['token'],
                             'workspaceId': self.workspace, 'environmentId': 'local'},
                   'input': self.run_input(catalog, suite), 'key': str(uuid.uuid4())}
        result = subprocess.run(['node', '--input-type=module', '-e', script], cwd=ROOT,
            env=dict(os.environ, OWNED_AUTHORIZATION_QUICKSTART=json.dumps(payload)),
            capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, 'The compiled typed quickstart failed.')
        self.assertFalse(self.grant['token'] in result.stdout + result.stderr,
                         'A developer credential appeared in quickstart output.')
        observed = json.loads(result.stdout)
        self.assertTrue(observed['ok'], 'The compiled typed quickstart did not return a complete passing run.')
        run = observed['run']
        self.assertEqual((run['state'], run['cleanup'], run['gate']), ('Passed', 'Complete', 'Passed'))
        self.assertEqual(run['snapshot']['testIdentityFixture']['catalogRevisionId'], catalog['revisionId'])
        wire = 'lab-' + run['id'][:12]
        self.assertFalse(wire in json.dumps(run), 'The raw synthetic wire identifier appeared in run evidence.')
        reader = self.credential(['read'])
        python = self.client(reader).call('authorizationstate.get', id=run['id'])
        native = self.cli(reader, 'authorizationstate.get', {'id': run['id']})
        typescript = self.typescript(reader, 'authorizationstate.get', {'id': run['id']})
        mcp = self.mcp(reader, 'tools/call', {'name': 'authorizationstate_get', 'arguments': {'id': run['id']}})['result']
        self.assertEqual(python, native)
        self.assertTrue(typescript['ok'])
        self.assertEqual(python, typescript['result'])
        self.assertFalse(mcp['isError'])
        self.assertEqual(python, mcp['structuredContent'])
        self.assertEqual((python['operations'][0]['beforeCount'], python['operations'][0]['afterCount']), (1, 0))
        self.assertEqual(run['fixtureOperations'], python['operations'])
        self.assertFalse(wire in json.dumps(mcp), 'The raw synthetic wire identifier appeared in MCP evidence.')

    def test_04_exact_catalog_read_grant_is_required_for_selected_run_admission(self):
        catalog, suite = self.catalog(), self.workflow()
        operations = [op['id'] for op in PYTHON_OPERATIONS if op['id'] != 'authorizationcatalog.get']
        self.lab.sql("UPDATE evlab.developer_credentials SET allowed_operations='" + json.dumps(operations) + "'::jsonb WHERE id='" + self.grant['id'] + "';")
        with self.assertRaises(LabError) as caught:
            self.client(self.grant).call('runs.create', body=self.run_input(catalog, suite), idempotency_key=str(uuid.uuid4()))
        self.assertEqual(caught.exception.status, 403)
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.runs WHERE workspace_id='" + self.workspace + "';"), '0')
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.audit WHERE workspace_id='" + self.workspace + "' AND action='run.created';"), '0')

    def test_05_read_only_grants_deny_mutations_and_mcp_never_exposes_catalog_writes(self):
        reader, body = self.credential(['read']), catalog_support.catalog_body()
        with self.assertRaises(LabError) as caught:
            self.client(reader).call('authorizationcatalog.create', body=body, idempotency_key=str(uuid.uuid4()))
        self.assertEqual(caught.exception.status, 403)
        typescript = self.typescript(reader, 'authorizationcatalog.create', {'body': body, 'idempotencyKey': str(uuid.uuid4())})
        self.assertFalse(typescript['ok'])
        self.assertEqual(typescript['status'], 403)
        self.cli(reader, 'authorizationcatalog.create', {'body': body, 'idempotencyKey': str(uuid.uuid4())}, expected_exit=2)
        for grant in [reader, self.grant]:
            response = self.mcp(grant, 'tools/call', {'name': 'authorizationcatalog_create', 'arguments': {'body': body}})
            self.assertEqual(response['error']['code'], -32602)
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.authorization_catalogs WHERE workspace_id='" + self.workspace + "';"), '0')

    def test_06_real_viewer_reads_but_cannot_create_revise_or_admit(self):
        catalog, suite = self.catalog(), self.workflow()
        viewer = self.fixture()
        token = self.login(viewer, '2')['access_token']
        invitation = self.checked('POST', self.base + '/invitations', self.human,
                                  {'email': viewer['username'], 'role': 'Viewer'}, 201)
        self.checked('POST', '/v1/invitations/accept', token, {'token': invitation['token']})
        self.checked('GET', self.base + '/authorization-catalogs/' + catalog['revisionId'], token)
        self.checked('POST', self.base + '/authorization-catalogs/validate', token, catalog_support.catalog_body())
        self.checked('POST', self.base + '/authorization-catalogs', token, catalog_support.catalog_body(), 403, str(uuid.uuid4()))
        self.checked('POST', self.base + '/authorization-catalogs/' + catalog['revisionId'] + '/revisions', token,
                     catalog_support.catalog_body('Blocked'), 403, str(uuid.uuid4()))
        self.checked('POST', self.base + '/runs', token, self.run_input(catalog, suite), 403, str(uuid.uuid4()))
        outsider = self.fixture()
        foreign = self.login(outsider, '2')['access_token']
        self.checked('GET', self.base + '/authorization-catalogs/' + catalog['revisionId'], foreign, status=404)

    def test_07_unavailable_store_and_invalid_alias_results_agree_without_side_effects(self):
        reader = self.credential(['read'])
        python = self.client(reader).call('authorizationcatalog.list', query={'store': 'ProxyTest'})
        native = self.cli(reader, 'authorizationcatalog.list', {'query': {'store': 'ProxyTest'}})
        typescript = self.typescript(reader, 'authorizationcatalog.list', {'query': {'store': 'ProxyTest'}})
        mcp = self.mcp(reader, 'tools/call', {'name': 'authorizationcatalog_list', 'arguments': {'store': 'ProxyTest'}})['result']
        self.assertEqual(python, native)
        self.assertTrue(typescript['ok'])
        self.assertEqual(python, typescript['result'])
        self.assertEqual(python, mcp['structuredContent'])
        self.assertEqual(python['source']['status'], 'NotImplemented')
        self.assertIsNone(python['matchedCount'])
        bad = catalog_support.catalog_body()
        bad['entries'][0]['alias'] = 'not-a-project-alias'
        with self.assertRaises(LabError) as caught:
            self.client(reader).call('authorizationcatalog.validate', body=bad)
        self.assertEqual(caught.exception.status, 400)
        rejected = self.mcp(reader, 'tools/call', {'name': 'authorizationcatalog_validate', 'arguments': {'body': bad}})['result']
        self.assertTrue(rejected['isError'])
        error = json.loads(rejected['content'][0]['text'])['error']
        self.assertEqual(error['code'], caught.exception.code)
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.authorization_catalogs WHERE workspace_id='" + self.workspace + "';"), '0')

    def test_08_expired_observations_are_denied_by_every_read_client(self):
        catalog, suite = self.catalog(), self.workflow()
        run = self.complete_run(catalog, suite)
        self.assertEqual(run['gate'], 'Passed')
        self.lab.sql("UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE workspace_id='" + self.workspace + "' AND id='" + run['id'] + "';")
        reader = self.credential(['read'])
        with self.assertRaises(LabError) as caught:
            self.client(reader).call('authorizationstate.get', id=run['id'])
        self.assertEqual((caught.exception.status, caught.exception.code), (410, 'EVIDENCE_EXPIRED'))
        typescript = self.typescript(reader, 'authorizationstate.get', {'id': run['id']})
        self.assertEqual((typescript['ok'], typescript['status'], typescript['code']), (False, 410, 'EVIDENCE_EXPIRED'))
        self.cli(reader, 'authorizationstate.get', {'id': run['id']}, expected_exit=2)
        result = self.mcp(reader, 'tools/call', {'name': 'authorizationstate_get', 'arguments': {'id': run['id']}})['result']
        self.assertTrue(result['isError'])
        self.assertEqual(json.loads(result['content'][0]['text'])['error']['code'], 'EVIDENCE_EXPIRED')
        self.assertNotIn('observed', result)


if __name__ == '__main__':
    unittest.main(verbosity=2)
