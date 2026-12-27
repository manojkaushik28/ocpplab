#!/usr/bin/env python3
"""Qualify the approved local OCPP pin, provenance and publication boundary."""
import datetime
import json
from pathlib import Path
import subprocess
import sys
import tempfile

from standards_guard import ROOT, assert_no_normative_assets, digest, load_review, verify_local_artifacts

SOURCES = ['scripts/qualify_standards.py', 'scripts/standards_guard.py', 'scripts/fetch_standards.py',
           'scripts/build.py', 'scripts/build_native.py', 'scripts/runtime_compat.py', 'scripts/check.py',
           'apps/api/ocpp16.ts', 'apps/api/reference_csms.ts', 'apps/api/standards-qualification.ts', 'tests/test_standards.py',
           'tests/test_http.py', 'docs/standards/ocpp16-baseline-candidate.json',
           'docs/standards/ocpp16-local-review.json', 'docs/25_ocpp16_baseline_review.md', 'package.json', 'package-lock.json']


def main():
    work = Path(tempfile.mkdtemp(prefix='dev004-', dir=ROOT / '.local/qualification'))
    result = {'task': 'DEV-004', 'startedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
              'passed': False, 'completeQualification': False,
              'scope': 'Approved local R0 artifact/provenance/publication boundary; no redistribution or behavioral acceptance.',
              'sourceSha256': {name: digest((ROOT / name).read_bytes()) for name in SOURCES}, 'checks': []}

    def run(name, command):
        log = work / (name + '.log')
        with log.open('w') as stream:
            operation = subprocess.run(command, cwd=ROOT, stdout=stream, stderr=subprocess.STDOUT, timeout=300)
        if operation.returncode:
            raise RuntimeError(name + ' failed; inspect ' + str(log.relative_to(ROOT)))
        result['checks'].append({'name': name, 'passed': True, 'log': str(log.relative_to(ROOT))})
        print('Passed: ' + name, flush=True)
        return log

    try:
        result['artifacts'] = verify_local_artifacts()
        validator = json.loads((ROOT / 'node_modules/jsonschema/package.json').read_text())
        locked = json.loads((ROOT / 'package-lock.json').read_text())['packages']['node_modules/jsonschema']
        if validator['version'] != load_review()['validator']['version'] or validator['version'] != locked['version']:
            raise RuntimeError('Installed validator differs from the reviewed pin.')
        result['validator'] = load_review()['validator']
        result['checks'].append({'name': 'complete-approved-archive-cache-and-provenance', 'passed': True})
        run('cached-official-fetch', [sys.executable, 'scripts/fetch_standards.py'])
        run('tamper-and-publication-fault-tests', [sys.executable, '-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_standards.py', '-v'])
        run('native-build', [sys.executable, 'scripts/build_native.py', '--source', 'apps/api/standards-qualification.ts', '--output', '.local/native/standards-qualification'])
        log = run('native-schema-errata-regressions', [str(ROOT / '.local/native/standards-qualification')])
        native = json.loads(log.read_text().strip())
        if not native.get('passed') or native['schemaCount'] != 56 or not all(c['passed'] for c in native['cases']):
            raise RuntimeError('Incomplete native schema evidence.')
        result['native'] = native
        result['nativeBuild'] = json.loads((ROOT / '.local/native/standards-qualification.build.json').read_text())
        run('website-build-with-publication-guard', [sys.executable, 'scripts/build.py'])
        result['publicAssetFiles'] = assert_no_normative_assets(ROOT / 'dist')
        # Git's ignore policy excludes local originals, even with all new source
        # files included. Do not inspect secrets or runtime fixture directories.
        names = subprocess.check_output(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], cwd=ROOT).decode().split('\0')
        paths = [ROOT / name for name in names if name and (ROOT / name).exists()]
        result['repositoryFilesChecked'] = assert_no_normative_assets(ROOT, paths=paths)
        subprocess.run(['git', 'check-ignore', '--quiet', '.local/standards/ocpp-1.6-official-bundle.zip'], cwd=ROOT, check=True)
        result['checks'].append({'name': 'repository-and-public-assets-exclude-normative-originals', 'passed': True})
        run('public-http-boundary', [sys.executable, '-m', 'unittest', 'discover', '-s', 'tests', '-p', 'test_http.py', '-v'])
        run('public-route-asset-check', [sys.executable, 'scripts/check.py'])
        if result['sourceSha256'] != {name: digest((ROOT / name).read_bytes()) for name in SOURCES}:
            raise RuntimeError('Qualification sources changed while checking.')
        result.update(passed=True, completeQualification=True)
    except Exception as error:
        result['failure'] = str(error)
        raise
    finally:
        result['finishedAt'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
        path = work / 'result.json'
        path.write_text(json.dumps(result, indent=2) + '\n')
        (ROOT / '.local/qualification/latest-dev004.json').write_text(json.dumps({'result': str(path.relative_to(ROOT)), 'passed': result['passed']}) + '\n')
        print('Evidence: ' + str(path.relative_to(ROOT)), flush=True)


if __name__ == '__main__':
    try:
        (ROOT / '.local/qualification').mkdir(parents=True, exist_ok=True)
        main()
    except Exception as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
