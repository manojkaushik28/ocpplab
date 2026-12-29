"""Reviewed no-service export/parser preflight. Never build or launch Main."""
from pathlib import Path
import argparse
import hashlib
import importlib.util
import json
import os
import shutil
import sys
import uuid

ROOT = Path(__file__).resolve().parents[3]
PRIMARY = ROOT.parent / 'ocpplab'
HERE = Path(__file__).resolve().parent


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
    parser = argparse.ArgumentParser()
    parser.add_argument('--review-sha', required=True)
    args = parser.parse_args()
    need(os.environ.get('EVLAB_BOOT_DIAGNOSTIC_PREFLIGHT') == 'root-preparation-approved', 'EXPLICIT_PREFLIGHT_RELEASE_REQUIRED')
    review_path = HERE / 'execution-review.json'
    need(sha(review_path) == args.review_sha, 'EXACT_PREFLIGHT_REVIEW_REQUIRED')
    review = json.loads(review_path.read_text())
    need(all(sha(ROOT / p) == h for p, h in review['sourcePins'].items()), 'PREFLIGHT_SOURCE_CHANGED')
    need(all(sha(PRIMARY / p) == h for p, h in review['primaryPreparationPins'].items()), 'PREFLIGHT_TOOL_CHANGED')
    common = load('boot_export_common', PRIMARY / 'tests/fixtures/native_device_integrated_checkpoint/common.py')
    seed = json.loads((PRIMARY / 'tests/fixtures/native_device_integrated_checkpoint/seed.json').read_text())
    common.verify_tools(PRIMARY, seed)
    need(str(Path(sys.executable).resolve()) == seed['tools']['python']['path'], 'PINNED_PYTHON_REQUIRED')
    bounded = load('boot_export_bounds', PRIMARY / 'tests/fixtures/shared_worker_isolation/bounded-child-v2.py')
    need(shutil.disk_usage(ROOT).free >= 1073741824, 'ONE_GIB_FLOOR_REQUIRED')
    base = ROOT / '.local/device-boot-execution-preflight-v2'
    need(not base.exists(), 'PREFLIGHT_ONCE_REQUIRED')
    base.mkdir(parents=True, mode=0o700)
    output = base / 'export'
    environment = common.environment(seed['tools'])
    link = ROOT / 'node_modules'
    need(not link.exists() and not link.is_symlink(), 'OWN_ABSENT_DEPENDENCY_LINK_REQUIRED')
    link.symlink_to(PRIMARY / 'node_modules', target_is_directory=True)
    results = []
    passed = False
    try:
        commands = [
            ('export-build', [seed['tools']['node']['path'], str(HERE / 'export_preflight.mjs'), str(ROOT), str(output)], None),
            ('export-vectors', [seed['tools']['node']['path'], '--test', str(output / 'export-tests.cjs')], 8),
            ('parser-vectors', [seed['tools']['python']['path'], '-I', str(HERE / 'boot_log_tests.py')], 12),
            ('export-strict', [seed['tools']['node']['path'], str(PRIMARY / 'node_modules/typescript/bin/tsc'), '--noEmit', '--strict',
                               '--target', 'ES2022', '--module', 'ES2022', '--moduleResolution', 'Bundler', '--skipLibCheck',
                               str(HERE / 'observer.ts'), str(HERE / 'export.ts'), str(HERE / 'export_tests.ts')], None),
        ]
        for name, command, expected in commands:
            value = bounded.run(command, ROOT, environment, 90)
            stdout, stderr = value.pop('stdout'), value.pop('stderr')
            (base / (name + '.stdout')).write_text(stdout)
            (base / (name + '.stderr')).write_text(stderr)
            value['name'] = name
            results.append(value)
            need(value['returncode'] == 0 and value['ownedProcessGroupGone'] and not value['timedOut']
                 and not value['diskFloorAborted'], 'PREFLIGHT_STAGE_FAILED')
            if name == 'parser-vectors':
                need('Ran 12 tests' in stderr and '\nOK\n' in stderr and stdout == '', 'EXACT12_PARSER_VECTORS_REQUIRED')
            else:
                need(value['stderrBytes'] == 0, 'PREFLIGHT_STDERR_REQUIRED_EMPTY')
            if name == 'export-vectors':
                need(all(('\n# ' + key + ' ' + str(number) + '\n') in stdout for key, number in [('tests', 8), ('pass', 8), ('fail', 0)]), 'EXACT8_EXPORT_VECTORS_REQUIRED')
        passed = True
    finally:
        need(link.is_symlink() and link.resolve() == PRIMARY / 'node_modules', 'OWN_DEPENDENCY_LINK_CHANGED')
        link.unlink()
        stable = all(sha(ROOT / p) == h for p, h in review['sourcePins'].items())
        tools = all(sha(PRIMARY / p) == h for p, h in review['primaryPreparationPins'].items())
        report = {'status': 'Passed' if passed and stable and tools else 'Failed', 'stages': results,
                  'reviewSha256': args.review_sha, 'sourceStable': stable, 'parserToolsStable': tools,
                  'temporaryDependencyLinkRemoved': not link.exists(), 'Main_Native_Services': 'NotRun',
                  'exportPath': 'Existing owned0600 main-private.log only after original failed Boot marker',
                  'successObservation': 'NotRun_NoSuccessHook'}
        (base / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'status': report['status'], 'report': str((base / 'report.json').relative_to(ROOT)),
                      'reportSha256': sha(base / 'report.json')}))
    raise SystemExit(0 if report['status'] == 'Passed' else 1)


if __name__ == '__main__':
    main()
