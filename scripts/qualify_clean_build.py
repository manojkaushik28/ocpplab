#!/usr/bin/env python3
"""Qualify a fresh source snapshot without reusing project build/runtime outputs.

Does not start/migrate a database or identity service, read .local credentials,
send email, call a model or deploy anything. It installs locked public development
packages with lifecycle scripts disabled and verifies the approved protocol bundle.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import http.client
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
INPUTS = ('apps', 'packages', 'scripts', 'tests', 'infra', 'docs', 'tools/ocpp201-validator', 'README.md',
          'package.json', 'package-lock.json', 'tsconfig.json', '.gitignore', '.env.example')
EXCLUDE = {'.git', '.local', 'node_modules', 'dist', '__pycache__', '.aws', '.codex', '.agents'}


def copy_source(snapshot):
    def ignored(directory, names):
        return [name for name in names if name in EXCLUDE or name == '.DS_Store'
                or name == '.env' or name.startswith('.env.') and name != '.env.example'
                or name.endswith(('.log', '.pyc', '.pid'))]
    for name in INPUTS:
        source, destination = ROOT / name, snapshot / name
        if source.is_symlink():
            raise RuntimeError('Qualification source must not be a symlink: ' + name)
        if source.is_dir():
            # Refuse symlinks rather than following links into private runtime data.
            for base, directories, files in os.walk(source, followlinks=False):
                skip = ignored(base, directories + files)
                directories[:] = [directory for directory in directories if directory not in skip]
                for entry in directories + [file for file in files if file not in skip]:
                    if (Path(base) / entry).is_symlink():
                        raise RuntimeError('Qualification source contains a symlink: ' + str(Path(base) / entry))
            shutil.copytree(source, destination, ignore=ignored)
        else:
            shutil.copy2(source, destination)
    inventory = {}
    for file in sorted(snapshot.rglob('*')):
        if file.is_file():
            inventory[file.relative_to(snapshot).as_posix()] = hashlib.sha256(file.read_bytes()).hexdigest()
    return inventory


def listener_check(snapshot, output):
    with socket.socket() as reserve:
        reserve.bind(('127.0.0.1', 0))
        port = reserve.getsockname()[1]
    env = dict(os.environ, LAB_MODE='local', LAB_AUTH_MODE='development', LAB_API_PORT=str(port),
               LAB_DB_PORT='1', LAB_RUNNER='off', LAB_RETENTION='off', LAB_SCHEDULER='off')
    log = (output / 'native-listener.log').open('w')
    process = subprocess.Popen([str(snapshot / '.local/native/control-api')], cwd=snapshot,
                               env=env, stdout=log, stderr=subprocess.STDOUT)
    response = None
    try:
        for _ in range(60):
            if process.poll() is not None:
                raise RuntimeError('Fresh native listener exited; inspect native-listener.log')
            connection = http.client.HTTPConnection('127.0.0.1', port, timeout=1)
            try:
                connection.request('GET', '/health/live')
                incoming = connection.getresponse()
                response = json.loads(incoming.read())
                if incoming.status == 200 and response.get('runtime') == 'Perry':
                    break
            except (OSError, ValueError, http.client.HTTPException):
                pass
            finally:
                connection.close()
            time.sleep(.1)
        else:
            raise RuntimeError('Fresh native listener did not respond within its startup budget.')
    finally:
        process.terminate()
        try:
            process.wait(timeout=4)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
        log.close()
    if process.returncode not in (0, -15, 143):
        raise RuntimeError('Fresh native listener did not shut down as expected.')
    with socket.socket() as released:
        try:
            released.bind(('127.0.0.1', port))
        except OSError as error:
            raise RuntimeError('Fresh native listener left its port occupied.') from error
    return response


def failed_build_check(snapshot, output):
    def published():
        return {file.relative_to(snapshot / 'dist').as_posix(): hashlib.sha256(file.read_bytes()).hexdigest()
                for file in (snapshot / 'dist').rglob('*') if file.is_file()}
    original_site = published()
    source = snapshot / 'apps/website/src/demo.ts'
    original = source.read_bytes()
    try:
        source.write_bytes(original + b'\nexport const __qualification_invalid_source = ;\n')
        with (output / 'failed-build.log').open('w') as stream:
            failure = subprocess.run([sys.executable, 'scripts/build.py'], cwd=snapshot,
                                     stdout=stream, stderr=subprocess.STDOUT, timeout=30)
        if failure.returncode == 0 or published() != original_site:
            raise RuntimeError('A failed source build changed or removed the published site.')
    finally:
        source.write_bytes(original)
    tool = snapshot / 'node_modules/.bin/tsc'
    unavailable = tool.with_name('tsc.qualification-unavailable')
    tool.rename(unavailable)
    try:
        missing = subprocess.run([sys.executable, 'scripts/build.py'], cwd=snapshot,
                                 capture_output=True, text=True, timeout=10)
        (output / 'missing-tool.log').write_text(missing.stdout + missing.stderr)
        if missing.returncode == 0 or 'Run npm ci' not in missing.stderr or published() != original_site:
            raise RuntimeError('Missing-tool recovery did not preserve the site with actionable guidance.')
    finally:
        unavailable.rename(tool)
    with (output / 'recovered-build.log').open('w') as stream:
        recovered = subprocess.run([sys.executable, 'scripts/build.py'], cwd=snapshot,
                                   stdout=stream, stderr=subprocess.STDOUT, timeout=120)
    if recovered.returncode:
        raise RuntimeError('Build did not recover after the source/tool fixtures were restored.')
    return {'failedSourcePreservesPublishedSite': True, 'missingToolGuidanceAndPreservation': True,
            'restoredSourceAndToolBuildsSuccessfully': True}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--keep-snapshot', action='store_true')
    args = parser.parse_args()
    parent = ROOT / '.local/qualification'
    parent.mkdir(parents=True, exist_ok=True)
    output = Path(tempfile.mkdtemp(prefix='clean-build-', dir=parent))
    snapshot = output / 'source'
    snapshot.mkdir()
    record = {'kind': 'clean-source-build', 'startedAt': datetime.now(timezone.utc).isoformat(),
              'host': sys.platform, 'python': sys.version.split()[0], 'passed': False,
              'limitations': ['Same supported host/toolchain, not a fresh operating system.',
                              'npm may use its integrity-checked package cache.',
                              'No PostgreSQL/Keycloak/provider/hardware/cloud acceptance is claimed.'], 'steps': []}
    try:
        inventory = copy_source(snapshot)
        (output / 'source-inventory.json').write_text(json.dumps(inventory, indent=2) + '\n')
        commands = [
            ('install', ['npm', 'ci', '--ignore-scripts']),
            ('typecheck', ['npm', 'run', 'typecheck']),
            ('standards', [sys.executable, 'scripts/fetch_standards.py']),
            ('selected-private-standards', [sys.executable, 'scripts/prepare_selected_standards.py']),
            ('native-api', [sys.executable, 'scripts/build_native.py']),
            ('native-cli', [sys.executable, 'scripts/build_native.py', '--source', 'apps/cli/main.ts', '--output', '.local/native/lab']),
            ('browser', ['npm', 'run', 'build']),
            ('links', ['npm', 'run', 'lint']),
            ('planning-viewer', ['npm', 'run', 'docs:check']),
            ('regressions', ['npm', 'test']),
        ]
        for name, command in commands:
            print('Clean qualification: ' + name, flush=True)
            start = time.monotonic()
            with (output / (name + '.log')).open('w') as stream:
                result = subprocess.run(command, cwd=snapshot, stdout=stream, stderr=subprocess.STDOUT, timeout=300)
            record['steps'].append({'name': name, 'command': command, 'exitCode': result.returncode,
                                    'seconds': round(time.monotonic() - start, 2)})
            if result.returncode:
                raise RuntimeError('Qualification failed at ' + name + '; inspect ' + str(output / (name + '.log')))
        print('Clean qualification: failed-build-recovery', flush=True)
        record['buildRecovery'] = failed_build_check(snapshot, output)
        record['listener'] = listener_check(snapshot, output)
        record['builds'] = {name: json.loads((snapshot / ('.local/native/' + name + '.build.json')).read_text())
                            for name in ('control-api', 'lab')}
        record['passed'] = True
        print('Clean source/build/listener qualification passed. Evidence: ' + str(output), flush=True)
    except (OSError, RuntimeError, subprocess.SubprocessError) as error:
        record['failure'] = str(error)
        print(str(error), file=sys.stderr)
    finally:
        record['finishedAt'] = datetime.now(timezone.utc).isoformat()
        record['snapshotRetained'] = args.keep_snapshot
        (output / 'result.json').write_text(json.dumps(record, indent=2) + '\n')
        (parent / 'latest-clean-build.json').write_text(json.dumps({'result': str(output / 'result.json'), 'passed': record['passed']}, indent=2) + '\n')
        if not args.keep_snapshot:
            shutil.rmtree(snapshot)
    return 0 if record['passed'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
