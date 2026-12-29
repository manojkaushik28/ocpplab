"""Explicit source preparation only; no compiler, Main or service launch."""
from pathlib import Path
import argparse
import hashlib
import importlib.util
import json
import os
import shutil
import subprocess
import sys

WORKTREE = Path(__file__).resolve().parents[3]
PRIMARY = WORKTREE.parent / 'ocpplab'
HERE = Path(__file__).resolve().parent
SOURCE_COMMIT = '870c75488c5c3684ce473e85a838ccb183edeba6'
NAMESPACE = 'device-integrated-main-boot-v8'
TOOL_PACKAGE_SHA = '3a2adfccae6d2aa84b1f8b63e9c3acc0d243593c298acab61a9f3aea022f30ea'
V7_COMMIT = 'f0e85897ab8e6aa2f7c9f08418c9d9e4050f1280'
HISTORICAL = ('apps/api/session_history.ts', 'packages/contracts/catalog.ts', 'packages/contracts/operation_schemas.ts')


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


def replace_once(text, before, after):
    need(text.count(before) == 1, 'EXACT_TOOL_TRANSFORM_REQUIRED')
    return text.replace(before, after)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--package-review-sha', required=True)
    args = parser.parse_args()
    need(os.environ.get('EVLAB_BOOT_DIAGNOSTIC_PREP') == 'root-preparation-approved', 'EXPLICIT_SOURCE_PREPARATION_REQUIRED')
    review_path = HERE / 'execution-review.json'
    need(sha(review_path) == args.package_review_sha, 'EXACT_EXECUTION_PREPARATION_REVIEW_REQUIRED')
    package = json.loads(review_path.read_text())
    need(all(sha(WORKTREE / p) == h for p, h in package['sourcePins'].items()), 'WORKTREE_TOOL_SOURCE_CHANGED')
    tools_dir = PRIMARY / 'tests/fixtures/native_device_integrated_checkpoint'
    need(sha(tools_dir / 'package-review.json') == TOOL_PACKAGE_SHA, 'QUALIFIED_TOOL_PACKAGE_CHANGED')
    tools_package = json.loads((tools_dir / 'package-review.json').read_text())
    need(all(sha(PRIMARY / p) == h for p, h in tools_package['files'].items()), 'QUALIFIED_TOOL_FILE_CHANGED')
    common = load('boot_preparation_common', tools_dir / 'common.py')
    seed = json.loads((tools_dir / 'seed.json').read_text())
    need(str(Path(sys.executable).resolve()) == seed['tools']['python']['path'], 'PINNED_PYTHON_REQUIRED')
    common.verify_tools(PRIMARY, seed)
    original = common.git_tree(WORKTREE, SOURCE_COMMIT)
    common.verify_pins(PRIMARY, {p: h for p, h in original.items() if p not in HISTORICAL})
    for path, digest in package['primaryPreparationPins'].items():
        need(sha(PRIMARY / path) == digest, 'ACTUAL_PARSER_TOOL_CHANGED')
    baseline = PRIMARY / '.local/device-integrated-main-v7'
    baseline_manifest = json.loads((baseline / 'source-pins.json').read_text())
    need(sha(baseline / 'source-pins.json') == package['baselineSourceManifestSha256'], 'BASELINE_MAIN_MANIFEST_CHANGED')
    old_actual = baseline_manifest['actualImportNames']
    need(len(old_actual) == 360, 'BASELINE360_IMPORTS_REQUIRED')
    # Source870 adds an unimported energy contract; all actually imported old
    # runtime inputs must still be exactly the qualified v7 bytes.
    common.verify_pins(PRIMARY, {p: h for p, h in baseline_manifest['actualImportPins'].items() if p not in HISTORICAL})
    historical_proof = {}
    for name in HISTORICAL:
        old = baseline_manifest['actualImportPins'][name]
        blobs = {}
        for commit in [SOURCE_COMMIT, V7_COMMIT]:
            value = subprocess.run(['/usr/bin/git', 'show', commit + ':' + name], cwd=WORKTREE,
                                   capture_output=True, timeout=15, check=True).stdout
            blobs[commit] = hashlib.sha256(value).hexdigest()
        need(blobs[SOURCE_COMMIT] == blobs[V7_COMMIT] == old == original[name] == sha(WORKTREE / name), 'EXACT_HISTORICAL_V7_BLOB_REQUIRED')
        historical_proof[name] = {'frozenSha256': old, 'gitBlobSha256': blobs,
                                  'primaryCurrentSha256': sha(PRIMARY / name), 'primaryIsNotRuntimeInput': True}
    need(len([p for p in original if p.startswith('apps/api/migrations/')]) == 54, 'EXACT54_MIGRATIONS_REQUIRED')
    need("CATALOG_REVISION = 'local-v1.32'" in (WORKTREE / 'packages/contracts/catalog.ts').read_text(), 'EXACT133_CATALOG_BASELINE_REQUIRED')
    target = PRIMARY / '.local' / NAMESPACE
    need(not target.exists() and not target.is_symlink(), 'FRESH_DIAGNOSTIC_NAMESPACE_REQUIRED')
    need(shutil.disk_usage(PRIMARY).free >= 1073741824, 'ONE_GIB_FLOOR_REQUIRED')
    target.mkdir(mode=0o700)
    graph, prep = target / 'graph', target / 'preparation'
    prep.mkdir()
    # Current-primary versions of the three historical paths are pinned solely
    # as freshness/protection guards. The compiled closure must use graph copies.
    current_primary_guards = {p: sha(PRIMARY / p) for p in original}
    pins = {**current_primary_guards, **seed['toolPins'], **package['primaryPreparationPins']}
    origin_map = {}
    for name, digest in original.items():
        destination = graph / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes((WORKTREE / name).read_bytes())
        origin_map[str(destination.relative_to(PRIMARY))] = {'gitCommit': SOURCE_COMMIT, 'original': name, 'originalSha256': digest}
    for name, proof in historical_proof.items():
        frozen = target / 'frozen-originals' / name
        frozen.parent.mkdir(parents=True, exist_ok=True)
        frozen.write_bytes((WORKTREE / name).read_bytes())
        proof['frozenCopy'] = str(frozen.relative_to(PRIMARY))
        need(sha(frozen) == proof['frozenSha256'], 'FROZEN_ORIGINAL_COPY_CHANGED')
    (target / 'historical-three-proof.json').write_text(json.dumps(historical_proof, indent=2) + '\n')
    for path, digest in package['sourcePins'].items():
        source = WORKTREE / path
        destination = prep / source.name
        need(not destination.exists(), 'UNIQUE_PREPARATION_BASENAME_REQUIRED')
        destination.write_bytes(source.read_bytes())
        need(sha(destination) == digest, 'EXACT_TOOL_COPY_REQUIRED')
        pins[str(destination.relative_to(PRIMARY))] = digest
    for name in ['common.py', 'bounded-child-v2.py', 'owned-group-v2.py']:
        (target / name).write_bytes((tools_dir / name).read_bytes())
    bounded = load('boot_source_render_bounds', target / 'bounded-child-v2.py')
    env = common.environment(seed['tools'])
    result = bounded.run([seed['tools']['node']['path'], str(prep / 'render.mjs'), str(target)], PRIMARY, env, 90)
    (target / 'source-render.stdout').write_text(result.pop('stdout'))
    (target / 'source-render.stderr').write_text(result.pop('stderr'))
    (target / 'source-render-result.json').write_text(json.dumps(result, indent=2) + '\n')
    need(common.successful(result), 'SOURCE_RENDER_FAILED')
    changed = {str((graph / p).relative_to(PRIMARY)) for p in ['apps/api/main.ts', 'apps/api/device201/runtime.ts']}
    for path, origin in origin_map.items():
        if path not in changed:
            need(sha(PRIMARY / path) == origin['originalSha256'], 'UNDECLARED_PRODUCT_COPY_DELTA')
    expected_graph_files = set(origin_map) | {str((graph / 'apps/api/device201' / p).relative_to(PRIMARY))
                                             for p in ['boot-timing-observer.ts', 'boot-timing-export.ts']}
    need({str(p.relative_to(PRIMARY)) for p in graph.rglob('*') if p.is_file()} == expected_graph_files,
         'EXACT_GRAPH_FILE_ROSTER_REQUIRED')
    need(not (graph / 'package.json').exists(), 'NO_COPIED_PACKAGE_ROOT_REQUIRED')
    entry = str((graph / 'apps/api/main.ts').relative_to(PRIMARY))
    native = replace_once((tools_dir / 'compile.py').read_text(), "'--source', 'apps/api/main.ts'", "'--source', " + repr(entry))
    native = replace_once(native, "c.git_tree(ROOT, a['gitCommit'])", "c.git_tree(Path(a['frozenSourceRoot']), a['gitCommit'])")
    native = replace_once(native, "need(bool(actual_names) and all(name in a['inputs'] for name in actual_names), 'UNPINNED_ACTUAL_IMPORT')", "need(bool(actual_names) and actual_names == a['expectedActualImports'] and all(name in a['inputs'] for name in actual_names), 'EXACT_DIAGNOSTIC_IMPORT_SET_REQUIRED')")
    (target / 'compile.py').write_text(native)
    closure = replace_once((tools_dir / 'build-closure.mjs').read_text(), "entryPoints:['apps/api/main.ts']", "entryPoints:[" + repr(entry) + "]")
    (target / 'build-closure.mjs').write_text(closure)
    expected = sorted([str((graph / p).relative_to(PRIMARY)) if p.startswith(('apps/api/', 'packages/contracts/', 'apps/assistant-js/')) else p for p in old_actual]
                      + [str((graph / 'apps/api/device201' / p).relative_to(PRIMARY)) for p in ['boot-timing-observer.ts', 'boot-timing-export.ts']])
    preflight_builder = closure.replace('source-closure.cjs', 'preflight-closure.cjs').replace('source-closure.meta.json', 'preflight-closure.meta.json')
    (target / 'preflight-closure.mjs').write_text(preflight_builder)
    closed = bounded.run([seed['tools']['node']['path'], str(target / 'preflight-closure.mjs')], PRIMARY, env, 90)
    (target / 'preflight-closure.stdout').write_text(closed.pop('stdout'))
    (target / 'preflight-closure.stderr').write_text(closed.pop('stderr'))
    (target / 'preflight-closure-result.json').write_text(json.dumps(closed, indent=2) + '\n')
    need(common.successful(closed), 'DIAGNOSTIC_CLOSURE_PREFLIGHT_FAILED')
    actual = sorted(json.loads((target / 'preflight-closure.meta.json').read_text())['inputs'])
    need(actual == expected, 'EXACT_FROZEN360_PLUS_TWO_CLOSURE_REQUIRED')
    (target / 'closure-proof.json').write_text(json.dumps({'actualImports': actual, 'actualCount': len(actual),
                                                         'baselineCount': 360, 'newLeaves': 2, 'MainExecuted': False,
                                                         'noPrimaryHistoricalRuntimeImports': all(name not in actual for name in HISTORICAL)}, indent=2) + '\n')
    protected = {p: sha(PRIMARY / p) for p in seed['protectedPaths']}
    need(len(protected) == 164, 'PROTECTED164_REQUIRED')
    legacy = PRIMARY / '.local/dev046-entry-prepared-native-compile/review-v3.json'
    need(set(json.loads(legacy.read_text())['protectedPaths']) == set(protected), 'EXACT_LEGACY_PROTECTED_NAMES_REQUIRED')
    pins[str(legacy.relative_to(PRIMARY))] = sha(legacy)
    for path in target.rglob('*'):
        if path.is_file():
            pins[str(path.relative_to(PRIMARY))] = sha(path)
    candidate = {'format': 'integrated-native-candidate-source@1', 'gitCommit': SOURCE_COMMIT,
                 'sourcePins': dict(pins), 'trackedRuntimePins': original,
                 'actualBundleInputs': None, 'migrationCount': 54, 'diagnosticEntry': entry,
                 'scope': 'Frozen870 originals plus owned ignored diagnostic copies; two original modules transformed, two observer leaves'}
    (target / 'candidate-source-pins.json').write_text(json.dumps(candidate, indent=2) + '\n')
    pins[str((target / 'candidate-source-pins.json').relative_to(PRIMARY))] = sha(target / 'candidate-source-pins.json')
    seed['expectedMetadata']['entrypoint'] = entry
    artifact_review = {'format': 'integrated-native-compile-review@1', 'gitCommit': SOURCE_COMMIT, 'inputs': pins,
                       'protectedPins': protected, 'seed': seed, 'candidateManifestSha256': sha(target / 'candidate-source-pins.json'),
                       'frontier': {'catalogRevision': 'local-v1.32', 'operations': 133, 'migrationCount': 54},
                       'output': str((target / 'control-api').relative_to(PRIMARY)), 'compileSeconds': 360, 'closureSeconds': 90,
                       'expectedActualImports': expected, 'originals': origin_map, 'body': 'NotReleased', 'services': 'NotReleased',
                       'sourcePreparationReviewSha256': args.package_review_sha,
                       'frozenSourceRoot': str(WORKTREE), 'declaredHistoricalInputs': historical_proof,
                       'historicalInputPolicy': 'Exactly3 frozen870 worktree paths also equal f0/v7; all other primary pins unchanged; current3 are non-runtime freshness guards'}
    path = target / 'review.json'
    path.write_text(json.dumps(artifact_review, indent=2) + '\n')
    common.verify_pins(PRIMARY, pins)
    common.verify_pins(PRIMARY, protected)
    print(json.dumps({'status': 'Prepared_NotCompiled', 'review': str(path.relative_to(PRIMARY)), 'reviewSha256': sha(path),
                      'expectedActualImports': len(expected), 'changedOriginalModules': 2, 'newObserverLeaves': 2,
                      'outputSink': 'Existing owned0600 main-private.log', 'services': False}))


if __name__ == '__main__':
    main()
