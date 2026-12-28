"""Materialize one artifact-bound original-read successor. Never runs it."""
from pathlib import Path
import argparse
import difflib
import hashlib
import json
import os
import re

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
SOURCE = ROOT / 'tests/fixtures/native_v6_read_command'


def need(value, code):
    if not value:
        raise RuntimeError(code)


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    for key in ['namespace', 'build-namespace', 'binary-sha', 'metadata-sha', 'compile-report-sha', 'package-review-sha']:
        parser.add_argument('--' + key, required=True)
    args = parser.parse_args()
    need(os.environ.get('EVLAB_DEVICE_INTEGRATED_READ_PREP') == 'root-preparation-approved', 'EXPLICIT_READ_PREP_RELEASE_REQUIRED')
    need(re.fullmatch('native-integrated-read-[a-z0-9-]{1,48}', args.namespace)
         and re.fullmatch('device-integrated-main-[a-z0-9-]{1,48}', args.build_namespace), 'OWN_NAMESPACES_REQUIRED')
    package_path = HERE / 'package-review.json'
    need(sha(package_path) == args.package_review_sha, 'EXACT_PACKAGE_REVIEW_REQUIRED')
    package = json.loads(package_path.read_text())
    need(all(sha(ROOT / p) == h for p, h in package['files'].items()), 'PREPARATION_TOOL_CHANGED')
    seed = json.loads((HERE / 'seed.json').read_text())
    need(all(sha(ROOT / p) == h for p, h in seed['originalReadPins'].items()), 'ORIGINAL_READ_FIXTURE_CHANGED')
    build = ROOT / '.local' / args.build_namespace
    binary, metadata, report_path = build / 'control-api', build / 'control-api.build.json', build / 'compile-round1/report.json'
    for path, expected in [(binary, args.binary_sha), (metadata, args.metadata_sha), (report_path, args.compile_report_sha)]:
        need(re.fullmatch('[0-9a-f]{64}', expected) and path.resolve() == path
             and path.is_file() and not path.is_symlink() and sha(path) == expected, 'EXACT_APPROVED_ARTIFACT_REQUIRED')
    report = json.loads(report_path.read_text())
    need(report['status'] == 'Passed' and report['inputsUnchanged'] and report['protected164Unchanged']
         and report['ownedGroupsGone'] and report['metadataValidated'], 'ACTUAL_PASSED_COMPILE_REQUIRED')
    source_path = build / 'source-pins.json'
    manifest = json.loads(source_path.read_text())
    need(sha(source_path) == report['sourceManifestSha256'] and manifest['actualBundleInputs'] > 0
         and manifest['actualBundleInputs'] == len(manifest['actualImportNames']) == report['actualBundleInputs']
         and manifest['migrationCount'] == 54, 'ACTUAL_IMPORT_INVENTORY_REQUIRED')
    need(all(sha(ROOT / p) == h for p, h in manifest['sourcePins'].items()), 'COMPILED_SOURCE_CHANGED')
    destination = ROOT / '.local' / args.namespace
    need(not destination.exists() and not destination.is_symlink(), 'FRESH_READ_NAMESPACE_REQUIRED')
    original_artifact = json.loads((SOURCE / 'artifact.json').read_text())
    artifact = {**original_artifact, 'format': 'integrated-native-read-artifact@1',
                'status': 'RootReviewedCompiledNativeIntegrated', 'binary': str(binary.relative_to(ROOT)),
                'binarySha256': args.binary_sha, 'buildMetadata': str(metadata.relative_to(ROOT)),
                'buildMetadataSha256': args.metadata_sha, 'sourceManifest': str(source_path.relative_to(ROOT)),
                'sourceManifestSha256': sha(source_path), 'actualBundleInputs': manifest['actualBundleInputs'],
                'sourceCount': len(manifest['sourcePins']), 'catalogRevision': 'local-v1.32', 'operations': 133,
                'migrationCount': 54, 'gitCommit': manifest['gitCommit'], 'compileReportSha256': args.compile_report_sha,
                'diagnosticSourcePins': {p: manifest['sourcePins'][p] for p in original_artifact['diagnosticSourcePins']}}
    files = {}
    origins = {}
    patch = []
    names = ['owner.py', 'consumer.py', 'support.py', 'resources.py', 'safe_log.py', 'bodies.py',
             'qualified-resources.json', 'expectation_tests.py', 'preflight.py', 'SPEC.md']
    target = str(destination.relative_to(ROOT))
    for name in names:
        original = ROOT / 'tests/native_v6_device_read_http_test.py' if name == 'owner.py' else SOURCE / name
        before = original.read_text()
        value = before
        if name == 'owner.py':
            value = value.replace('parents[1]', 'parents[2]')
        elif name in ['consumer.py', 'support.py', 'resources.py', 'preflight.py']:
            value = value.replace('parents[3]', 'parents[2]')
        value = value.replace('tests/fixtures/native_v6_read_command', target)
        value = value.replace('.local/native-v6-read-command', target)
        value = value.replace('tests/native_v6_device_read_http_test.py', target + '/owner.py')
        value = value.replace('EVLAB_NATIVE_V6_DEVICE_READ', 'EVLAB_NATIVE_INTEGRATED_DEVICE_READ')
        value = value.replace('EVLAB_NATIVE_V6_READ_PREFLIGHT', 'EVLAB_NATIVE_INTEGRATED_READ_PREFLIGHT')
        value = value.replace('RootReviewedCompiledNativeV6', 'RootReviewedCompiledNativeIntegrated')
        value = value.replace('evlab-owned-native-v6-idle-iam@1', 'evlab-owned-native-integrated-read-iam@1')
        value = value.replace('native-v6-original-read-journal@1', 'native-integrated-original-read-journal@1')
        if name == 'owner.py':
            value = value.replace('NativeV6MainReadCommandIAM', 'NativeIntegratedMainReadCommandIAM')
            value = value.replace('test_native_v6_original_read_command', 'test_native_integrated_original_read_command')
            value = value.replace('Current117Catalog', 'Current133Catalog').replace('CURRENT117_CATALOG_REQUIRED', 'CURRENT133_CATALOG_REQUIRED')
            value = value.replace('ActualNativeMainMFAAnd117Catalog', 'ActualNativeMainMFAAnd133Catalog')
            value = value.replace("len(actual_source['sourcePins'])==405", "len(actual_source['sourcePins'])==ARTIFACT['sourceCount']")
            value = value.replace("actual_source['actualBundleInputs']==349", "actual_source['actualBundleInputs']==ARTIFACT['actualBundleInputs']")
            value = value.replace("actual_source['migrationCount']==52", "actual_source['migrationCount']==ARTIFACT['migrationCount']")
            value = value.replace("catalog.get('revision')=='local-v1.30'", "catalog.get('revision')=='local-v1.32'")
            value = value.replace("len(catalog.get('operations',[]))==117", "len(catalog.get('operations',[]))==133")
        if name == 'preflight.py':
            value = value.replace("len(manifest['sourcePins']) == 405", "len(manifest['sourcePins']) == artifact['sourceCount']")
            value = value.replace("manifest['actualBundleInputs'] == 349", "manifest['actualBundleInputs'] == artifact['actualBundleInputs']")
            value = value.replace("manifest['migrationCount'] == 52", "manifest['migrationCount'] == artifact['migrationCount']")
        if name == 'support.py':
            need(value.count("=='52'") == 1, 'EXACT_SCHEMA_COUNT_SELECTOR_REQUIRED')
            value = value.replace("=='52'", "=='54'")
        if name == 'safe_log.py':
            line = "FAULTS=FAULTS|frozenset({'RuntimeMessageTimeout','RuntimeCaptureUnavailable','RuntimePeerUnavailable','RuntimeEvidenceUnavailable'})\n"
            need(value.count('def extract(text):') == 1, 'EXACT_CLOSED_PARSER_SELECTOR_REQUIRED')
            value = value.replace('def extract(text):', line + 'def extract(text):')
        files[name] = value
        origins[name] = {'path': str(original.relative_to(ROOT)), 'sha256': sha(original)}
        patch.extend(difflib.unified_diff(before.splitlines(True), value.splitlines(True),
                     fromfile=str(original.relative_to(ROOT)), tofile=target + '/' + name))
    consumer_hash = hashlib.sha256(files['consumer.py'].encode()).hexdigest()
    files['owner.py'], substitutions = re.subn(r"CONSUMER_SHA='[0-9a-f]{64}'", "CONSUMER_SHA='" + consumer_hash + "'", files['owner.py'])
    need(substitutions == 1, 'EXACT_CONSUMER_PIN_SELECTOR_REQUIRED')
    # Record final bytes after the consumer pin substitution, and prove the
    # inverse mechanically for every copied fixture file.
    patch = []
    recovery = {}
    for name, value in files.items():
        before = (ROOT / origins[name]['path']).read_text()
        inverse, edits = [], []
        for tag, i, j, k, l in difflib.SequenceMatcher(a=before, b=value, autojunk=False).get_opcodes():
            if tag == 'equal':
                inverse.append(value[k:l])
            else:
                inverse.append(before[i:j])
                edits.append({'newStart': k, 'newEnd': l, 'inserted': value[k:l], 'original': before[i:j]})
        need(''.join(inverse) == before, 'FIXTURE_BYTE_INVERSE_FAILED')
        recovery[name] = {**origins[name], 'candidateSha256': hashlib.sha256(value.encode()).hexdigest(),
                          'inverseVerified': True, 'inverseSplices': edits}
        patch.extend(difflib.unified_diff(before.splitlines(True), value.splitlines(True),
                     fromfile=origins[name]['path'], tofile=target + '/' + name))
    # Preserve the original two-field diagnostic schema. Own elapsed remains a
    # separately labelled future fixture observation; no product clock is read.
    destination.mkdir(mode=0o700)
    for name, value in files.items():
        (destination / name).write_text(value)
    (destination / 'artifact.json').write_text(json.dumps(artifact, indent=2) + '\n')
    (destination / 'fixture-only.patch').write_text(''.join(patch))
    (destination / 'source-recovery.json').write_text(json.dumps(recovery, indent=2) + '\n')
    bound = json.loads((build / 'review.json').read_text())
    pins = {**manifest['sourcePins'], str(source_path.relative_to(ROOT)): sha(source_path),
            str(binary.relative_to(ROOT)): args.binary_sha, str(metadata.relative_to(ROOT)): args.metadata_sha,
            str(report_path.relative_to(ROOT)): args.compile_report_sha,
            **{str(p.relative_to(ROOT)): sha(p) for p in destination.iterdir() if p.is_file()}}
    review = {'format': 'integrated-native-read-preparation@1', 'status': 'Prepared_NotExecuted',
              'sourcePins': pins, 'protectedPins': bound['protectedPins'], 'artifact': artifact,
              'originalReadOrigins': origins, 'compileReviewSha256': report['reviewSha256'],
              'expectedClosedFaultAdditions': ['RuntimeMessageTimeout', 'RuntimeCaptureUnavailable', 'RuntimePeerUnavailable', 'RuntimeEvidenceUnavailable'],
              'limits': {'ownerSeconds': 600, 'consumerSeconds': 120, 'HTTPSeconds': 10,
                         'readyObservationSeconds': 30, 'caseSeconds': 30, 'RPCSeconds': 3, 'runSeconds': 300},
              'elapsedScope': 'Existing whole-owner and own-consumer intervals only; exact Boot/RPC elapsed unavailable',
              'services': 'NotReleased', 'actualCommand': 'NotRun'}
    path = destination / 'review.json'
    path.write_text(json.dumps(review, indent=2) + '\n')
    need(all(sha(ROOT / p) == h for p, h in pins.items())
         and all(sha(ROOT / p) == h for p, h in bound['protectedPins'].items()), 'POST_PREPARATION_PINS_CHANGED')
    print(json.dumps({'status': 'Prepared_NotExecuted', 'review': str(path.relative_to(ROOT)),
                      'reviewSha256': sha(path), 'sourceCount': artifact['sourceCount'],
                      'actualImports': artifact['actualBundleInputs'], 'consumerSha256': consumer_hash}))


if __name__ == '__main__':
    main()
