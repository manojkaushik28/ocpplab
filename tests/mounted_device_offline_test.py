"""Frozen native Main / fresh PostgreSQL integration, explicitly opted in.

Development human identities exercise real scope, schema and HTTP boundaries.
This does not substitute for real IAM, native four-action execution or browser
acceptance. Build the dedicated binary after freezing the source inputs.
"""
from pathlib import Path
import hashlib
import http.client
import json
import os
import shutil
import subprocess
import sys
import time
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import workspace_lab

BINARY = ROOT / '.local/device-offline-main/control-api'
BASE = '/v1/workspaces/pilot/environments/local'


def sanitized_bundle():
    events = []
    for ordinal, direction, kind, action, correlation in [
        (1, 'StationToCSMS', 'Call', 'Heartbeat', 'Call'),
        (2, 'CSMSToStation', 'Result', 'Heartbeat', 'Matched'),
    ]:
        events.append(dict(ordinal=ordinal, line=ordinal + 1,
                           connection='connection-1', direction=direction,
                           rpc='rpc-1', kind=kind, action=action,
                           correlation=correlation, observedAt=None,
                           relativeMicros=None, payload='Omitted',
                           errorDescription='Omitted'))
    return dict(format='local-offline-trace-envelope@1', protocol='OCPP1.6J',
                coverage='EnvelopeAndCorrelationOnly', payloadPolicy='AllBodiesOmitted',
                validation='WireSchemaNotValidated', clock='DeclaredUnverifiedUTC',
                events=events, connections=1, rpcAliases=1, timestampRegressions=0)


class MountedLab(workspace_lab.WorkspaceLab):
    def start_api(self):
        self.guard()
        if not BINARY.is_file() or BINARY.is_symlink() or self.port in (8787, 8792, 55439):
            raise RuntimeError('Dedicated frozen native binary and isolated port required.')
        self.log = (self.output / 'api.log').open('a')
        env = dict(os.environ, LAB_MODE='local', LAB_AUTH_MODE='development',
                   LAB_DB_PORT=self.db.PORT, LAB_DB_USER='lab',
                   LAB_DB_NAME=workspace_lab.DATABASE, LAB_API_PORT=str(self.port),
                   LAB_QUALIFICATION_DATA_DIR=str(self.db.DATA), LAB_RUNNER='off',
                   LAB_RETENTION='off', LAB_SCHEDULER='off', LAB_ASSISTANT_RUNNER='off',
                   LAB_ASSISTANT_CONFIG=str(self.output / 'absent-assistant.json'),
                   LAB_ENQUIRY_CONFIG=str(self.output / 'absent-enquiry.json'),
                   LAB_WEBHOOK_CONFIG=str(self.output / 'absent-webhooks.json'))
        self.process = subprocess.Popen([str(BINARY)], cwd=ROOT, env=env,
                                        stdout=self.log, stderr=subprocess.STDOUT)
        for _ in range(200):
            try:
                if self.request('GET', '/health/ready', identity=None)[0] == 200:
                    break
            except (OSError, http.client.HTTPException):
                pass
            if self.process.poll() is not None:
                raise RuntimeError('Isolated native Main exited; inspect owned api.log.')
            time.sleep(.05)
        else:
            raise RuntimeError('Isolated native Main did not become ready.')
        for identity in ('admin', 'engineer', 'viewer'):
            status, headers, value = self.request('POST', '/api/dev/session',
                                                  {'identity': identity}, identity=None)
            if status != 200:
                raise RuntimeError('Development fixture session unavailable.')
            self.cookies[identity] = headers['Set-Cookie'].split(';')[0]


@unittest.skipUnless(os.environ.get('EVLAB_MOUNTED_DEVICE_OFFLINE') == 'root-slot-approved',
                     'Explicit frozen native Main/PG checkpoint required')
class MountedDeviceOffline(unittest.TestCase):
    def test_fresh_schema_and_saved_trace_workflow(self):
        self.assertTrue(BINARY.is_file(), 'Build the dedicated native Main first.')
        binary_hash = hashlib.sha256(BINARY.read_bytes()).hexdigest()
        migrations = {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                      for p in sorted((ROOT / 'apps/api/migrations').glob('*.sql'))}
        self.assertEqual(len(migrations), 51)
        lab = MountedLab()
        observations = []
        passed = False

        def call(method, path, body=None, status=200, identity='engineer', **kwargs):
            actual, headers, value = lab.request(method, path, body, identity=identity, **kwargs)
            observations.append({'method': method, 'path': path.split('?')[0], 'status': actual})
            self.assertEqual(actual, status, value)
            self.assertEqual(hashlib.sha256(BINARY.read_bytes()).hexdigest(), binary_hash)
            return value

        try:
            lab.initialize()
            self.assertEqual(int(lab.sql('SELECT count(*) FROM evlab.schema_migrations;')), 51)
            catalog = call('GET', '/v1/catalog')
            ops = {x['id']: x for x in catalog['operations']}
            self.assertEqual(catalog['revision'], 'local-v1.29')
            self.assertEqual(len(ops), 113)
            self.assertEqual(ops['traceImports.delete']['method'], 'DELETE')
            self.assertEqual(ops['deviceControls201.getVariables']['capability'], 'write')
            empty = call('GET', BASE + '/trace-imports')
            self.assertEqual(empty['items'], [])
            bundle = sanitized_bundle()
            payload = {'bundle': json.dumps(bundle, separators=(',', ':'))}
            key = uuid.uuid4().hex
            record = call('POST', BASE + '/trace-imports', payload, 201, key=key)
            self.assertEqual(record['state'], 'Quarantined')
            path = BASE + '/trace-imports/' + record['id']
            self.assertEqual(call('POST', BASE + '/trace-imports', payload, 201, key=key)['id'], record['id'])
            call('GET', path, status=404, identity='viewer')
            self.assertEqual(call('GET', BASE + '/trace-imports', identity='viewer')['items'], [])
            call('POST', BASE + '/trace-imports', payload, 403, identity='viewer', key=uuid.uuid4().hex)
            call('GET', path + '/export', status=409)
            call('POST', path + '/review', {'acknowledge': 'EnvelopeAndCorrelationOnly'}, 400)
            reviewed = call('POST', path + '/review', {'acknowledge': 'EnvelopeAndCorrelationOnly'},
                            headers={'If-Match': '"1"'})
            self.assertEqual((reviewed['state'], reviewed['revision']), ('Reviewed', 2))
            detail = call('GET', path, identity='viewer')
            self.assertEqual(json.loads(detail['bundle']), bundle)
            call('GET', path + '/export', status=403, identity='viewer')
            self.assertEqual(call('GET', path + '/export'), bundle)
            call('DELETE', path, status=409, headers={'If-Match': '"1"'})
            call('GET', path + '?unexpected=1', status=400)
            malformed = {'bundle': 'PRIVATE_RAW_SENTINEL'}
            bad = call('POST', BASE + '/trace-imports', malformed, 400, key=uuid.uuid4().hex)
            self.assertNotIn('PRIVATE_RAW_SENTINEL', json.dumps(bad))
            connection = http.client.HTTPConnection('127.0.0.1', lab.port, timeout=10)
            try:
                connection.request('POST', BASE + '/trace-imports', b'{"bundle":"\xff"}',
                                   {'Origin': lab.origin, 'Content-Type': 'application/json',
                                    'Cookie': lab.cookies['engineer'], 'Idempotency-Key': uuid.uuid4().hex})
                response = connection.getresponse()
                rejected = response.read()
                observations.append({'method': 'POST', 'path': BASE + '/trace-imports',
                                     'status': response.status, 'purpose': 'Invalid UTF8 outer request'})
                self.assertEqual(response.status, 400)
                self.assertNotIn(b'\xff', rejected)
            finally:
                connection.close()
            self.assertEqual(int(lab.sql("SELECT count(*) FROM evlab.idempotency WHERE operation LIKE 'traceImports.%';")), 0)
            lab.stop_api()
            lab.start_api()
            self.assertEqual(json.loads(call('GET', path, identity='viewer')['bundle']), bundle)
            deleted = call('DELETE', path, headers={'If-Match': '"2"'})
            self.assertEqual((deleted['evidenceState'], deleted['revision']), ('Deleted', 3))
            call('GET', path, status=410)
            self.assertEqual(int(lab.sql('SELECT count(*) FROM evlab.offline_trace_import_payloads;')), 0)
            self.assertEqual(call('POST', BASE + '/trace-imports', payload, 201, key=key)['id'], record['id'])
            missing = str(uuid.uuid4())
            # Device evidence intentionally refuses development-only authority;
            # real-IAM non-enumeration is a separate qualification checkpoint.
            denied = call('GET', BASE + '/ocpp201-device/runs/' + missing + '/journal', status=403)
            self.assertEqual(denied['error']['code'], 'DEVICE_RESULT_AUTHORITY_REQUIRED')
            call('POST', BASE + '/ocpp201-device/profile/initialize', {}, 403,
                 identity='viewer', key=uuid.uuid4().hex)
            self.assertEqual(migrations, {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                                          for p in (ROOT / 'apps/api/migrations').glob('*.sql')})
            passed = True
        finally:
            lab.close()
            lab.guard()
            stopped = subprocess.run([lab.db.tool('pg_ctl'), '-D', str(lab.db.DATA), 'status'],
                                     capture_output=True).returncode
            self.assertEqual(stopped, 3)
            self.assertFalse((lab.db.DATA / 'postmaster.pid').exists())
            self.assertFalse(lab.db.DATA.is_symlink())
            self.assertTrue(lab.db.DATA.resolve().is_relative_to(lab.output.resolve()))
            shutil.rmtree(lab.db.DATA)
            report = {'passed': passed, 'binarySha256': binary_hash, 'migrations': migrations,
                      'requests': observations, 'fixture': str(lab.output.relative_to(ROOT)),
                      'postgresStopped': True, 'ownedDataRemoved': True,
                      'scope': 'Actual native Main HTTP and fresh PostgreSQL; development human identities',
                      'notRun': ['Real IAM', 'Device actor four-control execution', 'Browser',
                                 'OS egress capture', 'Full task/release acceptance']}
            (lab.output / 'mounted-device-offline-report.json').write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    unittest.main(verbosity=2)
