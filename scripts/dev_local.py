#!/usr/bin/env python3
"""Start the actual loopback-only Perry API, database and browser development host."""
import argparse
from pathlib import Path
import json
import os
import socket
import signal
import subprocess
import sys
import time
from urllib.request import urlopen
import local_db
import identity
import artifact_retention
import local_runtime
from build_artifacts import artifact_lock, recover_site, verify_native, verify_site

ROOT = Path(__file__).resolve().parents[1]


def available(port):
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind(('127.0.0.1', port))
        except OSError:
            raise RuntimeError(f'Loopback port {port} is in use; choose another port or stop its owner.')


def stop(process):
    if process and process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=4)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()


def wait_ready(address, process, api=False):
    for _ in range(100):
        if process.poll() is not None:
            raise RuntimeError('A local application process exited during startup. Inspect .local/logs/.')
        try:
            with urlopen(address, timeout=1) as result:
                if result.status == 200 and (not api or json.load(result).get('ready') is True):
                    return
        except (OSError, ValueError):
            pass
        time.sleep(.1)
    raise RuntimeError('Local readiness timed out. Inspect .local/logs/; no ready stack was confirmed.')


def run_build(command):
    process = subprocess.Popen(command, cwd=ROOT, start_new_session=True)
    try:
        if process.wait():
            raise RuntimeError('The local build failed; resolve its error and rerun startup.')
    except BaseException:
        if process.poll() is None:
            os.killpg(process.pid, signal.SIGTERM)
            try:
                process.wait(timeout=4)
            except subprocess.TimeoutExpired:
                os.killpg(process.pid, signal.SIGKILL)
                process.wait()
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8787)
    parser.add_argument('--api-port', type=int, default=8792)
    parser.add_argument('--no-build', action='store_true', help='Use the native binary and browser assets already built.')
    parser.add_argument('--development-identities', action='store_true', help='Explicitly use seeded fixture identities instead of real accounts.')
    args = parser.parse_args()
    if args.port == args.api_port or not all(1024 <= p <= 65535 for p in (args.port, args.api_port)):
        parser.error('Choose different unprivileged local ports.')
    available(args.port)
    available(args.api_port)
    ports = [args.port, args.api_port, int(local_db.PORT)]
    if not args.development_identities:
        ports += [identity.IDENTITY_PORT, identity.MAIL_PORT]
    if len(set(ports)) != len(ports):
        parser.error('Browser, API, database, identity and mail require distinct loopback ports.')
    local_db.verify_start_port()
    def interrupted(_number, _frame):
        raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, interrupted)
    logs = ROOT / '.local/logs'
    logs.mkdir(parents=True, exist_ok=True)
    api = preview = None
    journal = local_runtime.Journal(ROOT, {'preview':args.port,'api':args.api_port,'database':int(local_db.PORT)})
    try:
        # Prepare once; --no-build is strictly verification-only. Do this before services.
        run_build([sys.executable, 'scripts/prepare_selected_standards.py',
                   *(['--verify-only'] if args.no_build else [])])
        if not args.no_build:
            run_build([sys.executable, 'scripts/build_native.py'])
            run_build([sys.executable, 'scripts/build.py'])
        with artifact_lock(ROOT, 'native-build'):
            verify_native(ROOT / '.local/native/control-api')
        with artifact_lock(ROOT, 'web-build'):
            recover_site(ROOT)
            verify_site(ROOT / 'dist')
        if not args.development_identities:
            identity.start(f'http://127.0.0.1:{args.port}')
        local_db.start()
        artifact_retention.sweep(ROOT)
        with (logs / 'api.log').open('w') as api_log, (logs / 'preview.log').open('w') as preview_log:
            env = dict(os.environ)
            env.update(LAB_MODE='local', LAB_AUTH_MODE='development' if args.development_identities else 'keycloak', LAB_API_PORT=str(args.api_port),
                       LAB_DB_PORT=local_db.PORT, LAB_DB_USER='lab', LAB_DB_NAME=local_db.DATABASE,
                       LAB_PREVIEW_ORIGIN=f'http://127.0.0.1:{args.port}')
            api = subprocess.Popen([str(ROOT / '.local/native/control-api')], cwd=ROOT,
                                   env=env, stdout=api_log, stderr=subprocess.STDOUT, start_new_session=True)
            journal.child('api', api)
            wait_ready(f'http://127.0.0.1:{args.api_port}/health/ready', api, api=True)
            preview = subprocess.Popen([sys.executable, 'scripts/dev.py', '--no-build', '--port', str(args.port),
                                        '--api-port', str(args.api_port)], cwd=ROOT, stdout=preview_log, stderr=subprocess.STDOUT, start_new_session=True)
            journal.child('preview', preview)
            wait_ready(f'http://127.0.0.1:{args.port}/login', preview)
            # macOS's Python launcher can exec the framework interpreter after
            # spawn. Seal the ready child identity after that transition.
            journal.child('preview', preview)
            journal.phase('ready')
            print(f'Local application: http://127.0.0.1:{args.port}/login\n'
                  f'Authentication: {"developer fixtures" if args.development_identities else "Keycloak real accounts"}. Internal OCPP 1.6J and selected five-action OCPP 2.0.1 subsets are available.\n'
                  'Ctrl-C stops these application processes. The isolated database remains available; '
                  'npm run db:stop stops it.', flush=True)
            next_artifact_sweep=time.monotonic()+60
            while True:
                if api.poll() is not None:
                    raise RuntimeError('The native API exited; stopping the development host.')
                if preview.poll() is not None:
                    raise RuntimeError('The browser development host exited; stopping the native API.')
                if time.monotonic()>=next_artifact_sweep:
                    artifact_retention.sweep(ROOT);next_artifact_sweep=time.monotonic()+60
                time.sleep(.2)
    except KeyboardInterrupt:
        pass
    finally:
        signal.signal(signal.SIGINT, signal.SIG_IGN)
        signal.signal(signal.SIGTERM, signal.SIG_IGN)
        try:
            journal.phase('stopping')
        finally:
            stop(preview)
            stop(api)
        journal.phase('stopped')


if __name__ == '__main__':
    try:
        with local_runtime.exclusive(ROOT):
            main()
    except (RuntimeError, subprocess.CalledProcessError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
