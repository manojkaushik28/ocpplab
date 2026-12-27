#!/usr/bin/env python3
"""Build a native Perry service; reject known incomplete wrapper preparation."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from runtime_compat import native_ws_guard
from build_artifacts import artifact_lock

ROOT = Path(__file__).resolve().parents[1]


def llvm_environment():
    env = dict(os.environ)
    candidates = []
    explicit = env.get('PERRY_LLVM_OBJCOPY')
    if explicit:
        candidates.append(Path(explicit).parent)
    installed = shutil.which('llvm-objcopy')
    if installed:
        candidates.append(Path(installed).parent)
    rustup = shutil.which('rustup')
    if rustup:
        for toolchain in ('nightly', 'stable'):
            result = subprocess.run([rustup, 'run', toolchain, 'rustc', '--print', 'sysroot'],
                                    capture_output=True, text=True, timeout=15)
            if result.returncode == 0:
                candidates.extend((Path(result.stdout.strip()) / 'lib' / 'rustlib').glob('*/bin'))
    for directory in candidates:
        tool = directory / 'llvm-objcopy'
        if not tool.is_file():
            continue
        result = subprocess.run([str(tool), '--version'], capture_output=True, text=True, timeout=15)
        version = re.search(r'LLVM version (\d+)\.[^\n]+', result.stdout)
        if result.returncode == 0 and version and int(version[1]) >= 22:
            env['PATH'] = str(directory) + os.pathsep + env.get('PATH', '')
            for name in ('OBJCOPY', 'NM', 'AR'):
                binary = directory / ('llvm-' + name.lower())
                if binary.is_file():
                    env['PERRY_LLVM_' + name] = str(binary)
            return env, version[0]
    raise RuntimeError('LLVM object tools 22+ are required for native wrapper linking. '
                       'Install current LLVM tools or rustup nightly with llvm-tools-preview. '
                       'The default Rust toolchain does not need to change.')


def build(source, output, ocpp201_private=False):
    with artifact_lock(ROOT, 'native-build'):
        return build_locked(source, output, ocpp201_private)


def build_locked(source, output, ocpp201_private=False):
    source = (ROOT / source).resolve()
    output = (ROOT / output).resolve()
    ocpp201_private = ocpp201_private or source == ROOT / 'apps/api/main.ts'
    if not source.is_relative_to(ROOT) or not output.is_relative_to(ROOT / '.local'):
        raise ValueError('Source must be in the project and native output under .local/')
    output.parent.mkdir(parents=True, exist_ok=True)
    compiler = ROOT / 'node_modules/.bin/perry'
    if not compiler.is_file():
        raise RuntimeError('Missing pinned Perry compiler. Run npm ci from the project root, then retry api:build.')
    env, llvm = llvm_environment()
    version = subprocess.check_output([str(compiler), '--version'], text=True, timeout=15).strip()
    pending = output.with_name(output.name + '.pending')
    log = output.with_name(output.name + '-build.log')
    compatibility_flags, compatibility = native_ws_guard(ROOT)
    private_flags = []
    private_inputs = None
    if ocpp201_private:
        from prepare_selected_standards import private201_inputs
        private_inputs = private201_inputs(ROOT)
        for suffix, filename in [('validator', 'private-validations.js'), ('build', 'pinned_build.js')]:
            relative = Path('.local/ocpp201-runtime/runtime') / filename
            path = ROOT / relative
            if (not path.is_file() or any((ROOT / Path(*relative.parts[:n])).is_symlink()
                                         for n in range(1, len(relative.parts) + 1))):
                raise RuntimeError('Build the selected private validator before using its native aliases.')
            private_flags += ['--module-alias', '@evlab/ocpp201-private-' + suffix + '=./' + relative.as_posix()]
    command = [str(compiler), 'compile', str(source), '--no-codegen', *compatibility_flags, *private_flags, '-o', str(pending)]
    with log.open('w') as stream:
        result = subprocess.run(command, cwd=ROOT, env=env, stdout=stream, stderr=subprocess.STDOUT)
    warnings = log.read_text()
    incomplete = ('archive preparation was incomplete', 'runtime stdlib-stub localize skipped',
                  'wrapper symbol rewrite skipped')
    if result.returncode or any(message in warnings for message in incomplete):
        pending.unlink(missing_ok=True)
        raise RuntimeError(f'Native build/qualification failed; see {log.relative_to(ROOT)}')
    if private_inputs is not None:
        try:
            unchanged = private201_inputs(ROOT) == private_inputs
        except BaseException:
            pending.unlink(missing_ok=True)
            raise
        if not unchanged:
            pending.unlink(missing_ok=True)
            raise RuntimeError('Selected private native build inputs changed during compilation; prior output was retained.')
    manifest = {'compiler': version, 'llvm_object_tools': llvm,
                'entrypoint': str(source.relative_to(ROOT)), 'flags': ['--no-codegen', *compatibility_flags, *private_flags],
                'compatibility': [compatibility],
                'binary_sha256': hashlib.sha256(pending.read_bytes()).hexdigest()}
    if private_inputs is not None:
        manifest['ocpp201_private_inputs'] = private_inputs
    metadata = output.with_suffix('.build.json')
    pending_metadata = metadata.with_name(metadata.name + '.pending')
    pending_metadata.write_text(json.dumps(manifest, indent=2) + '\n')
    pending.replace(output)
    pending_metadata.replace(metadata)
    print(f'Built {output.relative_to(ROOT)} using {version}; {llvm}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', default='apps/api/main.ts')
    parser.add_argument('--output', default='.local/native/control-api')
    parser.add_argument('--ocpp201-private', action='store_true', help='Resolve the separately guarded private OCPP 2.0.1 build aliases.')
    args = parser.parse_args()
    try:
        build(args.source, args.output, args.ocpp201_private)
    except (RuntimeError, ValueError, subprocess.SubprocessError) as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
