"""Bind a final released git source without importing/building/running Main."""
from pathlib import Path
import argparse
import hashlib
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent


def need(value, code):
    if not value:
        raise RuntimeError(code)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--git-sha', required=True)
    parser.add_argument('--namespace', required=True)
    parser.add_argument('--package-review-sha', required=True)
    args = parser.parse_args()
    need(os.environ.get('EVLAB_DEVICE_INTEGRATED_BIND') == 'root-preparation-approved', 'EXPLICIT_BIND_RELEASE_REQUIRED')
    need(re.fullmatch('[0-9a-f]{40}', args.git_sha) and re.fullmatch('device-integrated-main-[a-z0-9-]{1,48}', args.namespace), 'EXACT_COMMIT_AND_NAMESPACE_REQUIRED')
    review = HERE / 'package-review.json'
    need(sha(review) == args.package_review_sha, 'PACKAGE_REVIEW_CHANGED')
    package = json.loads(review.read_text())
    need(all(sha(ROOT / p) == h for p, h in package['files'].items()), 'PREPARATION_TOOL_CHANGED')
    spec = importlib.util.spec_from_file_location('integrated_bind_common', HERE / 'common.py')
    c = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(c)
    seed = json.loads((HERE / 'seed.json').read_text())
    need(str(Path(sys.executable).resolve()) == seed['tools']['python']['path'], 'PINNED_PYTHON_REQUIRED')
    c.verify_tools(ROOT, seed)
    c.verify_pins(ROOT, seed['originalReadPins'])
    c.verify_pins(ROOT, seed['v6History'])
    head = subprocess.run(['/usr/bin/git', 'rev-parse', 'HEAD'], cwd=ROOT, capture_output=True, text=True, timeout=15, check=True).stdout.strip()
    need(head == args.git_sha, 'RELEASED_FINAL_HEAD_REQUIRED')
    tracked = c.git_tree(ROOT, args.git_sha)
    unknown = subprocess.run(['/usr/bin/git', 'ls-files', '--others', '--exclude-standard', '-z', '--', 'apps/api', 'packages/contracts', 'apps/assistant-js'], cwd=ROOT, capture_output=True, timeout=15, check=True).stdout.split(b'\0')
    need(not any(p and Path(p.decode()).suffix in ['.ts', '.sql'] for p in unknown), 'UNTRACKED_RUNTIME_SOURCE_REFUSED')
    frontier = seed['expectedIntegratedFrontier']
    catalog = (ROOT / 'packages/contracts/catalog.ts').read_text()
    need("export const CATALOG_REVISION = '" + frontier['catalogRevision'] + "';" in catalog, 'FINAL_CATALOG_REVISION_REQUIRED')
    migrations = [p for p in tracked if p.startswith('apps/api/migrations/') and p.endswith('.sql')]
    need(len(migrations) == frontier['migrationCount'], 'FINAL54_MIGRATIONS_REQUIRED')
    need(shutil.disk_usage(ROOT).free >= 1073741824, 'ONE_GIB_FLOOR_REQUIRED')
    destination = ROOT / '.local' / args.namespace
    need(not destination.exists() and not destination.is_symlink(), 'FRESH_BIND_NAMESPACE_REQUIRED')
    protected = {p: sha(c.regular(ROOT, p)) for p in seed['protectedPaths']}
    need(len(protected) == 164, 'PROTECTED164_REQUIRED')
    pins = {**tracked, **seed['toolPins'], **package['files'], **seed['originalReadPins'], **seed['v6History'],
            str(review.relative_to(ROOT)): args.package_review_sha}
    destination.mkdir(mode=0o700)
    for name in ['compile.py', 'common.py', 'build-closure.mjs', 'bounded-child-v2.py', 'owned-group-v2.py']:
        (destination / name).write_bytes((HERE / name).read_bytes())
        pins[str((destination / name).relative_to(ROOT))] = sha(destination / name)
    candidate = {'format': 'integrated-native-candidate-source@1', 'gitCommit': args.git_sha,
                 'sourcePins': pins, 'trackedRuntimePins': tracked, 'actualBundleInputs': None,
                 'migrationCount': frontier['migrationCount'], 'scope': 'Current committed source and frozen unchanged native/private tool inputs; actual imports not yet inventoried'}
    source = destination / 'candidate-source-pins.json'
    source.write_text(json.dumps(candidate, indent=2) + '\n')
    pins[str(source.relative_to(ROOT))] = sha(source)
    bound = {'format': 'integrated-native-compile-review@1', 'gitCommit': args.git_sha,
             'inputs': pins, 'protectedPins': protected, 'seed': seed,
             'candidateManifestSha256': sha(source), 'frontier': frontier,
             'output': str((destination / 'control-api').relative_to(ROOT)),
             'compileSeconds': 360, 'closureSeconds': 90, 'actualImports': 'Pending_ParseOnly',
             'services': 'NotReleased', 'body': 'NotReleased'}
    path = destination / 'review.json'
    path.write_text(json.dumps(bound, indent=2) + '\n')
    c.verify_pins(ROOT, pins)
    c.verify_pins(ROOT, protected)
    print(json.dumps({'status': 'Bound_NotBuilt', 'review': str(path.relative_to(ROOT)), 'reviewSha256': sha(path),
                      'sourceCount': len(pins), 'actualImportCount': None, 'protectedCount': 164}))


if __name__ == '__main__':
    main()
