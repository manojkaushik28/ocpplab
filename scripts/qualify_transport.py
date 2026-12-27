#!/usr/bin/env python3
"""Rebuild and qualify DEV-002 using owned loopback native/client fixtures."""
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import socket
import subprocess
import sys

import build_native

ROOT = Path(__file__).resolve().parents[1]
SOURCES = (
    'apps/api/ocpp16.ts', 'apps/api/reference_csms.ts', 'apps/api/ocpp-qualification.ts',
    'apps/api/ocpp-server-qualification.ts', 'apps/api/websocket-compatibility.ts',
    'tests/ocpp_native.mjs', 'tests/ocpp_server_native.mjs', 'tests/websocket_native.mjs',
    'scripts/build_native.py', 'scripts/runtime_compat.py', 'scripts/qualify_transport.py',
    'package-lock.json', 'docs/standards/ocpp16-baseline-candidate.json',
)


def hashes():
    return {path: hashlib.sha256((ROOT / path).read_bytes()).hexdigest() for path in SOURCES}


def main():
    output = ROOT / '.local/qualification'
    output.mkdir(parents=True, exist_ok=True)
    record = {'task': 'DEV-002', 'startedAt': datetime.now(timezone.utc).isoformat(),
              'scope': 'Bounded local native WebSocket upgrade, text frames, correlation, deadlines, cancellation, closure and reconnect epochs.',
              'limitations': ['Current supported macOS architecture and pinned native toolchain only.',
                              'No TLS, compression, external or physical charger interoperability or complete OCPP certification claim.',
                              'Closing a local wait does not prove cancellation of a remote command effect.',
                              'No whole SCN/AC family or release acceptance is implied.'],
              'passed': False, 'sources': hashes(), 'steps': [], 'builds': {}}
    builds = [('apps/api/ocpp-qualification.ts', 'ocpp-qualification'),
              ('apps/api/ocpp-server-qualification.ts', 'ocpp-server-qualification'),
              ('apps/api/websocket-compatibility.ts', 'websocket-compatibility')]
    try:
        for source, name in builds:
            print('DEV-002 build: ' + name, flush=True)
            build_native.build(source, '.local/native/' + name)
            manifest = json.loads((ROOT / ('.local/native/' + name + '.build.json')).read_text())
            actual = hashlib.sha256((ROOT / ('.local/native/' + name)).read_bytes()).hexdigest()
            if actual != manifest['binary_sha256']:
                raise RuntimeError('Native fixture differs from its build manifest: ' + name)
            record['builds'][name] = manifest
        with socket.socket() as reserved:
            reserved.bind(('127.0.0.1', 0))
            port = reserved.getsockname()[1]
        env = dict(os.environ, LAB_WS_PORT=str(port))
        env.pop('LAB_PROTOCOL_CASES', None)
        for name, script in [('client', 'tests/ocpp_native.mjs'), ('server', 'tests/ocpp_server_native.mjs'),
                             ('smoke', 'tests/websocket_native.mjs')]:
            print('DEV-002 tests: ' + name, flush=True)
            with (output / ('dev002-' + name + '.log')).open('w') as log:
                result = subprocess.run(['node', script], cwd=ROOT, env=env, stdout=log,
                                        stderr=subprocess.STDOUT, timeout=90)
            record['steps'].append({'command': ['node', script], 'exitCode': result.returncode,
                                    'log': '.local/qualification/dev002-' + name + '.log'})
            if result.returncode:
                raise RuntimeError('DEV-002 failed: ' + name + '; inspect its qualification log.')
        client = json.loads((output / 'dev002-client.json').read_text())
        server = json.loads((output / 'dev002-server.json').read_text())
        if not client['passed'] or not client['completeSelection'] or len(client['cases']) != 35:
            raise RuntimeError('The complete 35-case client matrix was not qualified.')
        if not server['passed'] or len(server['cases']) != 11:
            raise RuntimeError('The complete eleven-check native server boundary was not qualified.')
        if hashes() != record['sources']:
            raise RuntimeError('Source changed during qualification; repeat before recording task closure.')
        record.update(passed=True, client=client, server=server, smoke='Passed')
        print('DEV-002 passed: 35 native client cases, 11 native server checks and the original WebSocket smoke fixture.', flush=True)
    except (OSError, RuntimeError, subprocess.SubprocessError) as error:
        record['failure'] = str(error)
        print(str(error), file=sys.stderr)
    finally:
        record['finishedAt'] = datetime.now(timezone.utc).isoformat()
        (output / 'dev002-result.json').write_text(json.dumps(record, indent=2) + '\n')
    return 0 if record['passed'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
