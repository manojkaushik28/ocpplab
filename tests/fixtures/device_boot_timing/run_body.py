"""Exactly one reviewed owner; postprocess only its closed log after cleanup."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import re
import subprocess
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
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def main():
    need(BASE.parent == ROOT / '.local' and BASE.name == 'native-integrated-read-boot-v8', 'OWN_BOOT_BODY_NAMESPACE_REQUIRED')
    need(os.environ.get('EVLAB_BOOT_DISCRIMINATOR_BODY') == 'root-slot-approved'
         and len(sys.argv) == 5 and sys.argv[1] == '--review-sha' and sys.argv[3] == '--preflight-sha', 'EXPLICIT_BOOT_BODY_RELEASE_REQUIRED')
    supplement_path = BASE / 'body-supplement.json'
    need(sha(supplement_path) == sys.argv[2], 'EXACT_BODY_SUPPLEMENT_REQUIRED')
    a = json.loads(supplement_path.read_text())
    need(a['format'] == 'boot-discriminator-body-supplement@1'
         and all(sha(ROOT / p) == h for p, h in a['extraPins'].items()), 'BODY_SUPPLEMENT_INPUT_CHANGED')
    read_path = BASE / 'review.json'
    need(sha(read_path) == a['readReviewSha256'], 'QUALIFIED_READ_REVIEW_CHANGED')
    read = json.loads(read_path.read_text())
    need(all(sha(ROOT / p) == h for p, h in read['sourcePins'].items())
         and all(sha(ROOT / p) == h for p, h in a['protectedPins'].items()), 'BODY_SOURCE_OR_PROTECTED_CHANGED')
    preflight = BASE / 'preflight-report.json'
    need(preflight.is_file() and not preflight.is_symlink(), 'BODY_PREFLIGHT_REQUIRED')
    need(re.fullmatch('[0-9a-f]{64}', sys.argv[4]) and sha(preflight) == sys.argv[4], 'EXACT_BODY_PREFLIGHT_REQUIRED')
    pure = json.loads(preflight.read_text())
    need(pure.get('status') == 'Passed' and pure.get('constructorsNoPopenNoSocket') == 3
         and pure.get('poisonNoargsSkipped') is True and pure.get('sourceUnchanged') is True
         and pure.get('protected164Unchanged') is True, 'QUALIFIED_BODY_PREFLIGHT_REQUIRED')
    need(not (BASE / 'attempt-1.json').exists() and not list(BASE.glob('round-*')), 'ONE_BOOT_BODY_ONLY')
    compile_review = ROOT / '.local/device-integrated-main-boot-v8/review.json'
    build = json.loads(compile_review.read_text())
    need(str(Path(sys.executable).resolve()) == build['seed']['tools']['python']['path'], 'PINNED_PYTHON_REQUIRED')
    common = load('boot_actual_common', compile_review.parent / 'common.py')
    common.verify_tools(ROOT, build['seed'])
    common.verify_pins(ROOT, build['inputs'])
    groups = load('boot_actual_groups', compile_review.parent / 'owned-group-v2.py')
    environment = common.environment(build['seed']['tools'])
    environment['EVLAB_NATIVE_INTEGRATED_DEVICE_READ_IAM'] = 'root-slot-approved'
    command = [build['seed']['tools']['python']['path'], '-I', str(BASE / 'owner.py')]
    (BASE / 'attempt-1.json').write_text(json.dumps({'command': command, 'environment': environment,
                                                  'bodySupplementSha256': sys.argv[2], 'preflightSha256': sys.argv[4], 'ownerSeconds': 600,
                                                  'cleanupAllowanceSeconds': 90}, indent=2) + '\n')
    started = time.monotonic()
    child = None
    group = None
    failure = None
    try:
        with (BASE / 'owner-private.stdout').open('x') as stdout, (BASE / 'owner-private.stderr').open('x') as stderr:
            os.chmod(stdout.name, 0o600)
            os.chmod(stderr.name, 0o600)
            child = subprocess.Popen(command, cwd=ROOT, env=environment, stdout=stdout, stderr=stderr, start_new_session=True)
            try:
                child.wait(timeout=690)
            except subprocess.TimeoutExpired:
                failure = 'OWNER600_CLEANUP90_EXHAUSTED'
    finally:
        if child is not None:
            group = groups.finish_owned_group(child)
    rounds = [p for p in BASE.glob('round-*') if p.is_dir() and not p.is_symlink()]
    owner = consumer = None
    observation = {'kind': 'NoObservation', 'records': [], 'invalidMarkers': 0}
    classification = {'classification': 'NotEstablished', 'functionalOutcomeIndependent': True}
    if len(rounds) == 1:
        directory = rounds[0]
        owner_path, consumer_path = directory / 'report.json', directory / 'read-command-consumer-report.json'
        if owner_path.is_file():
            owner = json.loads(owner_path.read_text())
        if consumer_path.is_file():
            consumer = json.loads(consumer_path.read_text())
        parser = load('boot_closed_export_parser', BASE / 'boot_log.py')
        observation = parser.read_owned(directory / 'main-private.log', directory)
        admissions = sum(1 for row in (consumer or {}).get('httpObservations', [])
                         if type(row) is dict and row.get('purpose') == 'ActualAssessedSession' and row.get('status') == 202)
        classification = parser.classify(observation, (owner or {}).get('startupDiagnostics'), admissions)
    stable = (all(sha(ROOT / p) == h for p, h in read['sourcePins'].items())
              and all(sha(ROOT / p) == h for p, h in a['extraPins'].items()))
    protected = all(sha(ROOT / p) == h for p, h in a['protectedPins'].items())
    report = {'format': 'one-shot-native-boot-discriminator@1',
              'functionalOutcome': (owner or {}).get('functionalOutcome', 'NotRun'),
              'functionalPassed': (owner or {}).get('passed') is True,
              'diagnosticObservation': observation, 'diagnosticClassification': classification,
              'diagnosticScope': 'Original failed Boot only; successful unmatched observationNotRun',
              'ownerReturnCode': None if child is None else child.returncode, 'outerGroup': group,
              'seconds': round(time.monotonic() - started, 3), 'failure': failure,
              'sourceAndExternalPinsUnchanged': stable, 'protected164Unchanged': protected,
              'originalOwnerCleanup': (owner or {}).get('cleanup'),
              'originalIndependentCleanup': (owner or {}).get('independentCleanup'),
              'privateInputsAbsent': (owner or {}).get('privateInputFilesAbsent'),
              'ownerReport': None if len(rounds) != 1 else str((rounds[0] / 'report.json').relative_to(ROOT)),
              'ownerReportSha256': None if owner is None else sha(rounds[0] / 'report.json'),
              'noOriginalAssertionChanged': True, 'noRetry': True}
    (BASE / 'discriminator-report.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'functionalOutcome': report['functionalOutcome'], 'functionalPassed': report['functionalPassed'],
                      'diagnosticClassification': classification['classification'],
                      'report': str((BASE / 'discriminator-report.json').relative_to(ROOT)),
                      'reportSha256': sha(BASE / 'discriminator-report.json'), 'sourceStable': stable,
                      'protected164Stable': protected, 'outerGroupGone': group is not None and group['gone']}))
    clean = ((owner or {}).get('privateInputFilesAbsent') is True
             and (owner or {}).get('cleanup', {}).get('pgStatusBeforeDelete') == 3
             and all((owner or {}).get('independentCleanup', {}).get(k) is True
                     for k in ['portsAbsent', 'mainGroupGone', 'databaseDataAbsent', 'socketAbsent'])
             and all(v == 0 for v in (owner or {}).get('independentCleanup', {}).get('identityLabelCounts', {'unknown': -1}).values()))
    raise SystemExit(0 if report['functionalPassed'] and clean and stable and protected
                     and group is not None and group['gone'] and failure is None else 1)


if __name__ == '__main__':
    main()
