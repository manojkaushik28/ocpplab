"""After reviewed compile only: reuse the exact qualified read owner, no body."""
from pathlib import Path
import argparse
import hashlib
import importlib.util
import json
import os
import sys

ROOT = Path(__file__).resolve().parents[3]
PRIMARY = ROOT.parent / 'ocpplab' if ROOT.name == 'ocpplab-boot-timing' else ROOT
BUILD_NAME = 'device-integrated-main-boot-v8'
READ_NAME = 'native-integrated-read-boot-v8'
PACKAGE_SHA = '3a2adfccae6d2aa84b1f8b63e9c3acc0d243593c298acab61a9f3aea022f30ea'


def need(value, code):
    if not value:
        raise RuntimeError(code)


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def main():
    parser = argparse.ArgumentParser()
    for name in ['binary-sha', 'metadata-sha', 'compile-report-sha', 'compile-review-sha']:
        parser.add_argument('--' + name, required=True)
    args = parser.parse_args()
    need(os.environ.get('EVLAB_BOOT_DIAGNOSTIC_BODY_PREP') == 'root-preparation-approved', 'EXPLICIT_BOOT_BODY_PREPARATION_REQUIRED')
    build = PRIMARY / '.local' / BUILD_NAME
    review_path = build / 'review.json'
    need(sha(review_path) == args.compile_review_sha, 'EXACT_DIAGNOSTIC_COMPILE_REVIEW_REQUIRED')
    review = json.loads(review_path.read_text())
    for path, expected in [(build / 'control-api', args.binary_sha), (build / 'control-api.build.json', args.metadata_sha),
                           (build / 'compile-round1/report.json', args.compile_report_sha)]:
        need(path.resolve() == path and not path.is_symlink() and sha(path) == expected, 'APPROVED_DIAGNOSTIC_ARTIFACT_REQUIRED')
    need(json.loads((build / 'compile-round1/report.json').read_text())['status'] == 'Passed', 'PASSED_NATIVE_COMPILE_REQUIRED')
    tools = PRIMARY / 'tests/fixtures/native_device_integrated_checkpoint'
    need(sha(tools / 'package-review.json') == PACKAGE_SHA, 'QUALIFIED_READ_PREPARER_CHANGED')
    package = json.loads((tools / 'package-review.json').read_text())
    need(all(sha(PRIMARY / p) == h for p, h in package['files'].items()), 'QUALIFIED_PREPARER_INPUT_CHANGED')
    bounded = load('boot_body_prepare_bounds', build / 'bounded-child-v2.py')
    common = load('boot_body_prepare_common', build / 'common.py')
    command = [review['seed']['tools']['python']['path'], '-I', str(tools / 'prepare_read.py'),
               '--namespace', READ_NAME, '--build-namespace', BUILD_NAME,
               '--binary-sha', args.binary_sha, '--metadata-sha', args.metadata_sha,
               '--compile-report-sha', args.compile_report_sha, '--package-review-sha', PACKAGE_SHA]
    environment = common.environment(review['seed']['tools'])
    environment['EVLAB_DEVICE_INTEGRATED_READ_PREP'] = 'root-preparation-approved'
    value = bounded.run(command, PRIMARY, environment, 90)
    (build / 'body-materialization.stdout').write_text(value.pop('stdout'))
    (build / 'body-materialization.stderr').write_text(value.pop('stderr'))
    need(common.successful(value), 'QUALIFIED_BODY_MATERIALIZATION_FAILED')
    body = PRIMARY / '.local' / READ_NAME
    # New parser and wrapper supplement the unchanged qualified owner. They are
    # not retroactively added to its existing review.
    extra = {}
    for name in ['boot_log.py', 'run_body.py']:
        source = build / 'preparation' / name
        destination = body / name
        need(not destination.exists(), 'FRESH_BODY_SUPPLEMENT_REQUIRED')
        destination.write_bytes(source.read_bytes())
        extra[str(destination.relative_to(PRIMARY))] = sha(destination)
    legacy = PRIMARY / '.local/dev046-entry-prepared-native-compile/review-v3.json'
    protected = review['protectedPins']
    need(set(json.loads(legacy.read_text())['protectedPaths']) == set(protected), 'LEGACY164_NAMES_CHANGED')
    extra[str(legacy.relative_to(PRIMARY))] = sha(legacy)
    extra[str((body / 'review.json').relative_to(PRIMARY))] = sha(body / 'review.json')
    extra[str(review_path.relative_to(PRIMARY))] = args.compile_review_sha
    supplement = {'format': 'boot-discriminator-body-supplement@1', 'status': 'Prepared_NotExecuted',
                  'readReviewSha256': sha(body / 'review.json'), 'compileReviewSha256': args.compile_review_sha,
                  'extraPins': extra, 'protectedPins': protected, 'sourceCommit': '870c75488c5c3684ce473e85a838ccb183edeba6',
                  'legacyReaderSha256': sha(legacy), 'expectedExportPrefix': 'EVLAB_BOOT_COHORT ',
                  'exportSink': 'Each owned round/main-private.log,0600,maximum1MiB',
                  'limits': {'ownerSeconds': 600, 'cleanupAllowanceSeconds': 90, 'consumerSeconds': 120,
                             'HTTPSeconds': 10, 'RPCSeconds': 3, 'caseSeconds': 30, 'runSeconds': 300},
                  'successObservation': 'NotRun_NoSuccessHook', 'actualOwner': 'NotReleased'}
    path = body / 'body-supplement.json'
    need(not path.exists(), 'BODY_SUPPLEMENT_ONCE_REQUIRED')
    path.write_text(json.dumps(supplement, indent=2) + '\n')
    common.verify_pins(PRIMARY, extra)
    common.verify_pins(PRIMARY, protected)
    print(json.dumps({'status': 'Prepared_NotExecuted', 'supplement': str(path.relative_to(PRIMARY)),
                      'supplementSha256': sha(path), 'readReviewSha256': supplement['readReviewSha256'], 'ownerUnchanged': True}))


if __name__ == '__main__':
    main()
