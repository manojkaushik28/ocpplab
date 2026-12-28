"""Bound Main compilation only. Copy into a fresh .local namespace via bind.py."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import re
import shutil
import sys
import time

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[1]


def need(value, code):
    if not value:
        raise RuntimeError(code)


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


def main():
    guard = sys.argv[1:2] == ['--guard-only']
    args = sys.argv[2:] if guard else sys.argv[1:]
    need(BASE.parent == ROOT / '.local' and BASE.name.startswith('device-integrated-main-'), 'OWN_BOUND_COMPILE_NAMESPACE_REQUIRED')
    need(len(args) == 2 and args[0] == '--review-sha' and re.fullmatch('[0-9a-f]{64}', args[1]), 'EXPLICIT_BOUND_REVIEW_REQUIRED')
    marker = 'EVLAB_DEVICE_INTEGRATED_PREP' if guard else 'EVLAB_DEVICE_INTEGRATED_COMPILE'
    need(os.environ.get(marker) == ('root-preparation-approved' if guard else 'root-slot-approved'), 'EXPLICIT_COMPILE_RELEASE_REQUIRED')
    review = BASE / 'review.json'
    need(sha(review) == args[1], 'EXACT_BOUND_REVIEW_REQUIRED')
    a = json.loads(review.read_text())
    need(a['format'] == 'integrated-native-compile-review@1' and a['compileSeconds'] == 360
         and a['closureSeconds'] == 90 and a['frontier'] == {'catalogRevision': 'local-v1.32', 'operations': 133, 'migrationCount': 54}, 'CLOSED_INTEGRATED_FRONTIER_REQUIRED')
    # Authenticate local helpers before importing them, including this copied runner.
    for name, digest in a['inputs'].items():
        path = ROOT / name
        need(path.resolve() == path and path.is_file() and not path.is_symlink() and sha(path) == digest, 'COMPILE_INPUT_CHANGED')
    c = load('integrated_compile_common', BASE / 'common.py')
    need(str(Path(sys.executable).resolve()) == a['seed']['tools']['python']['path'], 'PINNED_PYTHON_REQUIRED')
    seed = a['seed']
    candidate = json.loads((BASE / 'candidate-source-pins.json').read_text())

    def verify(extra=None):
        need(sha(review) == args[1] and sha(BASE / 'candidate-source-pins.json') == a['candidateManifestSha256'], 'BOUND_REVIEW_CHANGED')
        c.verify_pins(ROOT, a['inputs'])
        c.verify_pins(ROOT, a['protectedPins'])
        c.verify_tools(ROOT, seed)
        c.verify_pins(ROOT, seed['v6History'])
        need(c.git_tree(ROOT, a['gitCommit']) == candidate['trackedRuntimePins'], 'BOUND_GIT_SOURCE_CHANGED')
        if extra:
            c.verify_pins(ROOT, extra)

    verify()
    need(shutil.disk_usage(ROOT).free >= 1073741824, 'ONE_GIB_FLOOR_REQUIRED')
    if guard:
        print(json.dumps({'status': 'BoundGuardOnly', 'sourceCount': len(candidate['sourcePins']),
                          'actualImportCount': None, 'gitCommit': a['gitCommit'], 'compile': False, 'services': False}))
        return
    out = BASE / 'compile-round1'
    binary, metadata = BASE / 'control-api', BASE / 'control-api.build.json'
    for path in [out, binary, metadata, BASE / 'control-api.pending', BASE / 'source-closure.cjs',
                 BASE / 'source-closure.meta.json', BASE / 'source-pins.json']:
        need(not path.exists() and not path.is_symlink(), 'ONE_COMPILE_ONLY')
    bounded = load('integrated_compile_bounds', BASE / 'bounded-child-v2.py')
    env = c.environment(seed['tools'])
    out.mkdir(mode=0o700)

    def save(name, value):
        (out / name).write_text(json.dumps(value, indent=2) + '\n')

    captured = {**a['inputs'], str(review.relative_to(ROOT)): args[1]}
    save('inputs-before.json', captured)
    save('protected-before.json', a['protectedPins'])
    command = [seed['tools']['python']['path'], 'scripts/build_native.py', '--source', 'apps/api/main.ts',
               '--output', a['output'], '--ocpp201-private']
    save('invocation.json', {'command': command, 'environment': env, 'tools': seed['tools'], 'gitCommit': a['gitCommit'], 'reviewSha256': args[1]})
    started = time.monotonic()
    closure = build = None
    extra = {}
    failure = None
    valid = stable = False
    actual_names = []
    try:
        closure = bounded.run([seed['tools']['node']['path'], str(BASE / 'build-closure.mjs')], ROOT, env, 90)
        (out / 'closure.stdout').write_text(closure.pop('stdout'))
        (out / 'closure.stderr').write_text(closure.pop('stderr'))
        need(c.successful(closure), 'ACTUAL_CLOSURE_FAILED')
        meta = json.loads((BASE / 'source-closure.meta.json').read_text())
        actual_names = sorted(meta['inputs'])
        need(bool(actual_names) and all(name in a['inputs'] for name in actual_names), 'UNPINNED_ACTUAL_IMPORT')
        c.verify_pins(ROOT, {name: a['inputs'][name] for name in actual_names})
        source = {'format': 'integrated-native-actual-source@1', 'gitCommit': a['gitCommit'],
                  'sourcePins': candidate['sourcePins'], 'actualBundleInputs': len(actual_names),
                  'actualImportNames': actual_names, 'actualImportPins': {name: a['inputs'][name] for name in actual_names},
                  'migrationCount': 54, 'scope': 'Captured final git runtime source and unchanged tools; actual esbuild import inventory, not a complete dynamic-runtime claim'}
        (BASE / 'source-pins.json').write_text(json.dumps(source, indent=2) + '\n')
        extra = {str((BASE / name).relative_to(ROOT)): sha(BASE / name)
                 for name in ['source-closure.cjs', 'source-closure.meta.json', 'source-pins.json']}
        save('actual-closure-pins.json', extra)
        verify(extra)
        build = bounded.run(command, ROOT, env, 360)
        (out / 'compile.stdout').write_text(build.pop('stdout'))
        (out / 'compile.stderr').write_text(build.pop('stderr'))
        need(c.successful(build), 'NATIVE_COMPILE_FAILED')
        value = json.loads(metadata.read_text())
        expected = seed['expectedMetadata']
        need(set(value) == set(expected) | {'binary_sha256'} and all(value[k] == v for k, v in expected.items())
             and value['binary_sha256'] == sha(binary), 'EXACT_SEVEN_FIELD_METADATA_REQUIRED')
        extra.update({str(p.relative_to(ROOT)): sha(p) for p in [binary, metadata]})
        verify(extra)
        valid = True
    except BaseException as error:
        failure = str(error) if type(error) is RuntimeError and re.fullmatch('[A-Z0-9_]{1,100}', str(error)) else 'INTEGRATED_NATIVE_COMPILE_FAILED'
    finally:
        try:
            verify(extra)
            stable = True
        except BaseException:
            stable = False
        after = {name: sha(ROOT / name) for name in captured if (ROOT / name).is_file()}
        protected_after = {name: sha(ROOT / name) for name in a['protectedPins'] if (ROOT / name).is_file()}
        save('inputs-after.json', after)
        save('protected-after.json', protected_after)
        groups = all(v is None or v['ownedProcessGroupGone'] for v in [closure, build])
        passed = failure is None and valid and stable and after == captured and protected_after == a['protectedPins'] and groups
        report = {'status': 'Passed' if passed else 'Failed', 'reviewSha256': args[1], 'gitCommit': a['gitCommit'],
                  'seconds': round(time.monotonic() - started, 3), 'closure': closure, 'compile': build,
                  'sourceCount': len(candidate['sourcePins']), 'actualBundleInputs': len(actual_names), 'actualImportNames': actual_names,
                  'catalogRevision': 'local-v1.32', 'operationsExpected': 133, 'migrationCount': 54,
                  'sourceManifestSha256': extra.get(str((BASE / 'source-pins.json').relative_to(ROOT))),
                  'inputsUnchanged': stable and after == captured, 'protected164Unchanged': protected_after == a['protectedPins'],
                  'ownedGroupsGone': groups, 'metadataValidated': valid, 'artifactPins': extra, 'failure': failure,
                  'nativeMainNoargs': 'NotRun_MainWouldStartServices', 'body': 'NotReleased', 'services': 'NotRun'}
        save('report.json', report)
    print(json.dumps({'status': report['status'], 'report': str((out / 'report.json').relative_to(ROOT)),
                      'reportSha256': sha(out / 'report.json'), 'failure': failure, 'groupsGone': groups}))
    raise SystemExit(0 if passed else 1)


if __name__ == '__main__':
    main()
