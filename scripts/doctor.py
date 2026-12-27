#!/usr/bin/env python3
"""Inspect local prerequisites without installing, starting services or reading secrets."""
import argparse
import json
import platform
from pathlib import Path
import re
import shutil
import subprocess
import sys
from build_native import llvm_environment

ROOT = Path(__file__).resolve().parents[1]


def command_version(command):
    result = subprocess.run(command, capture_output=True, text=True, timeout=15)
    if result.returncode:
        raise RuntimeError('Command is unavailable; check installation or start its local service.')
    return (result.stdout or result.stderr).strip().splitlines()[0]


def inspect(mode, before_install=False):
    checks = []

    def check(name, operation, recovery):
        try:
            checks.append({'name': name, 'ok': True, 'version': operation()})
        except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as error:
            checks.append({'name': name, 'ok': False, 'recovery': recovery})

    def minimum(command, expected):
        value = command_version(command)
        match = re.search(r'(\d+)\.(\d+)\.(\d+)', value)
        if not match or tuple(int(v) for v in match.groups()) < expected:
            raise ValueError('unsupported version')
        return value

    def supported_host():
        if platform.system() != 'Darwin' or platform.machine() != 'arm64' or sys.version_info < (3, 11):
            raise ValueError('unqualified native host')
        return platform.platform() + '; Python ' + platform.python_version()

    check('supported-host', supported_host, 'Use the qualified macOS ARM64 host with Python 3.11+. Other native platforms need separate qualification.')
    check('node', lambda: minimum(['node', '--version'], (20, 19, 0)), 'Install Node 20.19.0+; reopen the terminal and retry.')
    def npm_version():
        value = command_version(['npm', '--version'])
        expected = json.loads((ROOT / 'package.json').read_text())['packageManager'].removeprefix('npm@')
        if value != expected:
            raise ValueError('npm pin differs')
        return value
    check('npm', npm_version, 'Select the declared npm 10.8.2 toolchain, then retry; the doctor does not change global tools.')
    if not before_install:
        lock = json.loads((ROOT / 'package-lock.json').read_text())['packages']
        def package(name):
            installed = json.loads((ROOT / 'node_modules' / name / 'package.json').read_text())
            if installed['version'] != lock['node_modules/' + name]['version']:
                raise ValueError('package pin differs')
            return installed['version']
        for name in ('@perryts/perry', 'typescript', 'pg', 'ws', 'jsonschema', 'keycloak-js'):
            check(name, lambda name=name: package(name), 'Run npm ci --ignore-scripts from this project, then retry.')
        def perry_version():
            value = command_version([str(ROOT / 'node_modules/.bin/perry'), '--version'])
            if value.split()[-1] != lock['node_modules/@perryts/perry']['version']:
                raise ValueError('Perry compiler pin differs')
            return value
        check('project-perry', perry_version, 'Run npm ci --ignore-scripts; use the project compiler, not a global Perry installation.')
    if mode != 'preview':
        check('xcode-tools', lambda: command_version(['xcode-select', '-p']), 'Install/activate Xcode Command Line Tools with xcode-select --install, then retry.')
        check('llvm-object-tools', lambda: llvm_environment()[1], 'Install LLVM object tools 22+ or add Rust llvm-tools-preview to an installed toolchain. Set PERRY_LLVM_OBJCOPY if needed; do not change the default Rust toolchain.')
        import local_db
        for tool in ('initdb', 'pg_ctl', 'psql'):
            def postgres_version(tool=tool):
                value = command_version([local_db.tool(tool), '--version'])
                if not re.search(r'\b18\.', value):
                    raise ValueError('PostgreSQL major differs')
                return value
            check(tool, postgres_version, 'Install PostgreSQL 18 CLI tools and expose them on PATH; Homebrew postgresql@18 is recognized on macOS.')
    if mode == 'accounts':
        check('docker-engine', lambda: command_version(['docker', 'info', '--format', '{{.ServerVersion}}']), 'Start a local Docker engine and retry. No containers were changed by this check.')
        check('docker-compose', lambda: command_version(['docker', 'compose', 'version', '--short']), 'Install/enable Docker Compose v2, then retry.')
    return {'mode': mode, 'beforeInstall': before_install, 'passed': all(c['ok'] for c in checks), 'checks': checks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--mode', choices=('preview', 'fixtures', 'accounts'), default='accounts')
    parser.add_argument('--before-install', action='store_true')
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    result = inspect(args.mode, args.before_install)
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        for item in result['checks']:
            print(('OK ' if item['ok'] else 'MISSING ') + item['name'] + ': ' + (item.get('version') or item['recovery']))
        print('Prerequisites ready.' if result['passed'] else 'Resolve the missing prerequisites and rerun this command.')
    return 0 if result['passed'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
