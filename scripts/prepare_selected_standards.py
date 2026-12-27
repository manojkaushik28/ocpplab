#!/usr/bin/env python3
"""Prepare an absent selected private validator; verify and reuse an existing one.

Uses the existing approved selection. No fallback validator or runtime activation.
"""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
BASE = Path('.local/ocpp201-runtime')
HEX = re.compile(r'^[0-9a-f]{64}$')
SOURCE_NAMES = {
    'scripts/ocpp201_schema_guard.py', 'scripts/ocpp201_candidate.py',
    'scripts/build_ocpp201_validator.py', 'scripts/build_native.py',
    'scripts/runtime_compat.py', 'scripts/build_artifacts.py', 'scripts/standards_guard.py',
    'tools/ocpp201-validator/generate.mjs', 'tools/ocpp201-validator/package.json',
    'apps/api/ocpp201_validation.ts', 'apps/api/ocpp201-private.d.ts',
    'apps/api/ocpp201-validator-qualification.ts', 'package.json', 'package-lock.json', 'tsconfig.json',
}
RECOVERY = ('The selected private validator cache is incomplete, altered or unrecognized. '
            'It was not regenerated. Preserve the current API/cache pins, stop owned services, '
            'review python3 scripts/build_ocpp201_validator.py --install-deps as an explicit rebuild, '
            'then rebuild and qualify its API together. '
            'Do not delete or replace a running installation cache to bypass this check.')


def fail(detail):
    raise RuntimeError(RECOVERY + ' ' + detail)


def digest(value):
    return hashlib.sha256(value).hexdigest()


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode() + b'\n'


def closed_json(data):
    def pairs(values):
        result = {}
        for key, value in values:
            if key in result:
                fail('Duplicate metadata fields are not accepted.')
            result[key] = value
        return result
    return json.loads(data, object_pairs_hook=pairs,
                      parse_constant=lambda _: fail('Non-finite metadata is not accepted.'))


def regular(root, relative, maximum):
    """Bounded owned-file reader; do not follow symlinks or mutate permissions."""
    relative = PurePosixPath(relative)
    if relative.is_absolute() or any(p in ('.', '..') for p in relative.parts) or '\\' in str(relative):
        fail('Invalid private artifact path.')
    path = root
    for index, part in enumerate(relative.parts):
        path /= part
        value = path.lstat()
        if value.st_uid != os.getuid() or stat.S_ISLNK(value.st_mode) or value.st_mode & 0o022:
            fail('A private artifact path is not regular owned storage.')
        if index < len(relative.parts) - 1 and not stat.S_ISDIR(value.st_mode):
            fail('A private artifact parent is not a directory.')
    if not stat.S_ISREG(value.st_mode) or value.st_nlink != 1 or value.st_size > maximum:
        fail('A private artifact is not a bounded regular file.')
    data = path.read_bytes()
    if len(data) != value.st_size:
        fail('A private artifact changed during inspection.')
    return data


def selected(root):
    """Reuse the existing exact receipt/archive/vocabulary verifier unchanged."""
    spec = importlib.util.spec_from_file_location('selected_bootstrap_guard', root / 'scripts/ocpp201_schema_guard.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    try:
        return module.inspect(root, root / 'tools/ocpp201-validator/package-lock.json')
    except Exception as error:
        raise RuntimeError('The exact approved receipts, three original archives, dependency lock or reviewed schema vocabulary are unavailable. No existing cache was replaced.') from error


def local_parent(root):
    path = root / '.local'
    if path.exists() or path.is_symlink():
        value = path.lstat()
        if not stat.S_ISDIR(value.st_mode) or value.st_uid != os.getuid() or value.st_mode & 0o022:
            fail('The local parent must be regular owned storage.')


def private201_inputs(root):
    proof = verify_cache(root)
    return {'revision': 'local-ocpp201-native-inputs@1',
            'manifestSha256': proof['manifestSha256'], 'buildId': proof['buildId'],
            'runtimeAotSha256': digest(regular(root, str(BASE / 'runtime/private-validations.js'), 8000000)),
            'pinnedBuildSha256': digest(regular(root, str(BASE / 'runtime/pinned_build.js'), 4096))}


def native_binding(root, proof, binary=Path('.local/native/control-api')):
    """Honest optional build-record binding; missing historical data is allowed.

    Native digest/executable verification remains the existing caller's check.
    The runtime's embedded expected authority and recheck remain authoritative.
    """
    path = Path(str(binary.with_suffix('.build.json')))
    if not (root / path).exists():
        return {'state': 'NotRecorded', 'reason': 'BUILD_METADATA_MISSING'}
    metadata = closed_json(regular(root, str(path), 256000))
    recorded = metadata.get('ocpp201_private_inputs')
    if recorded is None:
        return {'state': 'NotRecorded', 'reason': 'HISTORICAL_BINDING_MISSING'}
    expected = {'revision': 'local-ocpp201-native-inputs@1',
                'manifestSha256': proof['manifestSha256'], 'buildId': proof['buildId'],
                'runtimeAotSha256': digest(regular(root, str(BASE / 'runtime/private-validations.js'), 8000000)),
                'pinnedBuildSha256': digest(regular(root, str(BASE / 'runtime/pinned_build.js'), 4096))}
    if recorded != expected:
        fail('The recorded native build inputs differ from the selected cache; rebuild and qualify that API explicitly.')
    return {'state': 'Matched', 'semanticQualification': 'NotEstablished'}


def verify_cache(root, selection=None):
    """Verify historical AOT authority, never compare snapshots to today's source.

    This establishes integrity under the existing trusted owned-filesystem
    assumption. It does not execute a schema validator or attest compiler output.
    """
    try:
        selection = selected(root) if selection is None else selection
        raw = regular(root, str(BASE / 'artifacts/build-manifest.json'), 256000)
        manifest = closed_json(raw)
        pins = regular(root, str(BASE / 'runtime/pinned_build.js'), 4096).decode('utf-8')
        parsed = re.fullmatch(
            r'// Private AOT authority; never read expected authority from runtime configuration\.\n'
            r'export const EXPECTED_MANIFEST_SHA256="([0-9a-f]{64})";\n'
            r'export const EXPECTED_BUILD_ID="([0-9a-f]{64})";\n'
            r'export const EXPECTED_MANIFEST_BYTES=([1-9][0-9]{0,5});\n', pins)
        if not parsed or parsed[1] != digest(raw) or int(parsed[3]) != len(raw) or manifest.get('buildId') != parsed[2]:
            fail('Compiled-pin metadata and the private manifest disagree.')
        body = {key: value for key, value in manifest.items() if key != 'buildId'}
        if digest(canonical(body)) != parsed[2]:
            fail('The original build identity is inconsistent.')
        expected = {
            'revision': 'local-ocpp201-private-build@1', 'phase': 'validator-only',
            'baselineId': selection['baselineId'], 'guardRevision': selection['guardRevision'],
            'candidateManifestSha256': selection['candidateManifestSha256'],
            'baselineReceiptSha256': selection['baselineReceiptSha256'],
            'actionReceiptSha256': selection['actionReceiptSha256'],
            'dependencyLockSha256': selection['dependencyLockSha256'],
            'actions': selection['actions'], 'schemaCount': 128, 'localRefs': 667,
            'keywordCounts': selection['keywordCounts'], 'protocolActionsEnabled': False,
            'privateGeneratedCode': True, 'runtimeCompiler': False, 'runtimeNodeService': False,
            'generatorVersions': {'ajv': '8.20.0', 'formats': '3.0.1', 'esbuild': '0.28.2'},
            'generatorOptions': {'strict': False, 'allErrors': False, 'coerceTypes': False,
                'useDefaults': False, 'removeAdditional': False, 'validateFormats': True,
                'ignoreKeywordsWithRef': True, 'code': {'source': True, 'esm': True,
                    'es5': True, 'lines': True, 'optimize': False}},
        }
        if set(manifest) != set(expected) | {'buildId', 'schemaInventory', 'files', 'sourcePins'} or any(manifest[k] != v for k, v in expected.items()):
            fail('The cache does not describe the exact selected private build policy.')
        schema_metadata = [{key: row[key] for key in ('name', 'bytes', 'sha256', 'id', 'draft')} for row in selection['schemas']]
        if manifest['schemaInventory'] != schema_metadata:
            fail('The recorded schema inventory is not the selected original inventory.')
        files = manifest['files']
        if not isinstance(files, list) or not 128 <= len(files) <= 160:
            fail('The private inventory is outside its reviewed bound.')
        inventory, total = {}, 0
        for row in files:
            if (not isinstance(row, dict) or set(row) != {'path', 'bytes', 'sha256'} or
                    not isinstance(row['path'], str) or not re.fullmatch(r'[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+){0,2}', row['path']) or
                    any('..' in part for part in row['path'].split('/')) or row['path'] in inventory or
                    type(row['bytes']) is not int or not 0 <= row['bytes'] <= 50000000 or
                    not isinstance(row['sha256'], str) or not HEX.fullmatch(row['sha256'])):
                fail('The private file inventory is invalid.')
            data = regular(root, str(BASE / 'artifacts' / row['path']), row['bytes'])
            if len(data) != row['bytes'] or digest(data) != row['sha256']:
                fail('A retained artifact differs from its original build inventory.')
            inventory[row['path']] = row['sha256']
            total += len(data)
            if total > 70000000:
                fail('The private artifact total exceeds the reviewed bound.')
        expected_artifacts = {'private-validations.js', 'dependency-lock.json'}
        expected_artifacts.update('schemas/' + row['name'] for row in schema_metadata)
        expected_artifacts.update('archives/' + row['archive'] for row in selection['verifiedArchives'])
        expected_artifacts.update('receipts/' + Path(name).name for name, _ in selection['documents'])
        source_pins = manifest['sourcePins']
        if not isinstance(source_pins, dict) or set(source_pins) != SOURCE_NAMES:
            fail('The original source pin inventory is invalid.')
        for name, fingerprint in source_pins.items():
            if not isinstance(name, str) or not re.fullmatch(r'[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+){0,3}', name) or any('..' in p for p in name.split('/')) or not isinstance(fingerprint, str) or not HEX.fullmatch(fingerprint):
                fail('An original source pin is invalid.')
            copied = 'sources/' + name.replace('/', '__')
            expected_artifacts.add(copied)
            if inventory.get(copied) != fingerprint:
                fail('An original copied source and recorded source pin disagree.')
        if set(inventory) != expected_artifacts:
            fail('Unexpected or missing private build files require review.')
        for row in schema_metadata:
            if inventory['schemas/' + row['name']] != row['sha256']:
                fail('A private schema does not match the selected original.')
        for row in selection['verifiedArchives']:
            if inventory['archives/' + row['archive']] != row['sha256']:
                fail('A retained original archive does not match the receipt.')
        for name, fingerprint in selection['documents']:
            if inventory['receipts/' + Path(name).name] != fingerprint:
                fail('A retained receipt does not match its approved original.')
        if inventory['dependency-lock.json'] != selection['dependencyLockSha256']:
            fail('The recorded build dependency lock is unrecognized.')
        actual = set()
        for path in (root / BASE / 'artifacts').rglob('*'):
            if path.is_symlink():
                fail('Private artifact directories cannot contain symlinks.')
            if path.is_file():
                actual.add(path.relative_to(root / BASE / 'artifacts').as_posix())
        if actual != set(inventory) | {'build-manifest.json'}:
            fail('Unrecorded private files require review.')
        runtime = root / BASE / 'runtime'
        if {p.name for p in runtime.iterdir()} != {'private-validations.js', 'pinned_build.js'}:
            fail('Unexpected runtime aliases require review.')
        if digest(regular(root, str(BASE / 'runtime/private-validations.js'), 8000000)) != inventory['private-validations.js']:
            fail('The callable runtime and retained generated artifact disagree.')
        return {'state': 'Verified', 'buildId': parsed[2], 'manifestSha256': parsed[1],
                'files': len(files), 'generationInvoked': False,
                'dependencyInstallInvoked': False, 'protocolSelectionChanged': False}
    except RuntimeError:
        raise
    except Exception as error:
        raise RuntimeError(RECOVERY + ' Exact selected source/cache inspection failed.') from error


def prepare(root=ROOT, verify_only=False, run=subprocess.run):
    root = Path(root).resolve()
    local_parent(root)
    # A directory, symlink, empty or partial cache is existing, never "missing".
    base = root / BASE
    if base.exists() or base.is_symlink():
        proof = verify_cache(root)
        if verify_only:
            proof = {**proof, 'nativeBinding': native_binding(root, proof)}
        return proof
    if verify_only:
        raise RuntimeError('The selected private validator cache is missing. Run npm run standards:prepare-selected before --no-build; no files were prepared.')
    # The candidate fetcher itself verifies the exact recorded archive inventory;
    # guard() additionally pins the approved selection receipts before generation.
    # Verify receipt/lock bytes BEFORE network or installation, including when the
    # candidate utility still retains its historical "unapproved" filename/copy.
    spec = importlib.util.spec_from_file_location('selected_bootstrap_guard_preflight', root / 'scripts/ocpp201_schema_guard.py')
    guard = importlib.util.module_from_spec(spec); spec.loader.exec_module(guard)
    for name, expected in [('ocpp201-baseline-candidate.json', guard.CANDIDATE_SHA),
                           ('ocpp201-local-selection.json', guard.BASELINE_RECEIPT_SHA),
                           ('ocpp201-internal-action-selection.json', guard.ACTION_RECEIPT_SHA)]:
        if digest(regular(root, 'docs/standards/' + name, 512000)) != expected:
            fail('Selection receipts changed before preparation.')
    if digest(regular(root, 'tools/ocpp201-validator/package-lock.json', 256000)) != guard.LOCK_SHA:
        fail('The separate build dependency lock changed before preparation.')
    commands = [
        [sys.executable, 'scripts/ocpp201_candidate.py', '--fetch'],
        [sys.executable, 'scripts/build_ocpp201_validator.py', '--install-deps'],
    ]
    run(commands[0], cwd=root, check=True)
    selection = selected(root)
    run(commands[1], cwd=root, check=True)
    proof = verify_cache(root, selection)
    return {**proof, 'generationInvoked': True, 'dependencyInstallInvoked': True}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify-only', action='store_true', help='Never fetch, install, generate or rebuild.')
    args = parser.parse_args()
    # Shared with Main native builds. This does not acquire/change service state.
    from build_artifacts import artifact_lock
    try:
        local_parent(ROOT)
        with artifact_lock(ROOT, 'native-build'):
            print(json.dumps(prepare(ROOT, args.verify_only), sort_keys=True))
    except (RuntimeError, OSError, subprocess.SubprocessError) as error:
        print(str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
