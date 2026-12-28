"""Explicit pure constructors/expectations/noargs only; never starts services."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import shutil
import socket
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
BASE = ROOT / '.local/native-v6-read-command'
OWNER = ROOT / 'tests/native_v6_device_read_http_test.py'
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()


def need(value, code):
    if not value:
        raise RuntimeError(code)


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    need(os.environ.get('EVLAB_NATIVE_V6_READ_PREFLIGHT') == 'root-slot-approved'
         and sys.flags.optimize == 0, 'EXPLICIT_READ_PREFLIGHT_REQUIRED')
    need(not (BASE / 'preflight-report.json').exists(), 'PREFLIGHT_ONCE_REQUIRED')
    review = json.loads((BASE / 'review.json').read_text())
    need(all(sha(ROOT / p) == h for p, h in review['sourcePins'].items()), 'PREPARED_SOURCES_CHANGED')
    for path in [OWNER, *HERE.glob('*.py')]:
        compile(path.read_text(), str(path), 'exec')
    artifact = json.loads((HERE / 'artifact.json').read_text())
    for name, key in [('binary', 'binarySha256'), ('buildMetadata', 'buildMetadataSha256'),
                      ('sourceManifest', 'sourceManifestSha256')]:
        path = ROOT / artifact[name]
        need(path.resolve() == path and not path.is_symlink() and path.is_file()
             and sha(path) == artifact[key], 'EXACT_V6_ARTIFACT_REQUIRED')
    manifest = json.loads((ROOT / artifact['sourceManifest']).read_text())
    need(len(manifest['sourcePins']) == 405 and manifest['actualBundleInputs'] == 349
         and manifest['migrationCount'] == 52, 'EXACT405_349_52_REQUIRED')
    need(all(sha(ROOT / p) == h for p, h in manifest['sourcePins'].items()), 'CURRENT_V6_SOURCE_CHANGED')
    need(shutil.disk_usage(ROOT).free >= 1024**3, 'DISK_FLOOR_REQUIRED')
    sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests')]
    support = load('owned_read_preflight_support', HERE / 'support.py')
    for section in ['externalTools', 'pgTools']:
        for row in support.CONFIG[section].values():
            need(sha(Path(row['path'])) == row['sha256'], 'EXACT_OWNED_TOOL_REQUIRED')
    bounded = load('owned_read_preflight_bounds', ROOT / 'tests/fixtures/shared_worker_isolation/bounded-child-v2.py')
    env = {k: os.environ[k] for k in ['PATH', 'HOME', 'USER', 'LOGNAME', 'LANG'] if k in os.environ}
    env.update(PYTHONOPTIMIZE='0', PYTHONDONTWRITEBYTECODE='1')
    result = bounded.run([sys.executable, '-I', str(HERE / 'expectation_tests.py')], ROOT, env, 90)
    stdout, stderr = result.pop('stdout'), result.pop('stderr')
    need(result['returncode'] == 0 and result['ownedProcessGroupGone'] and stdout == ''
         and 'Ran 7 tests' in stderr and '\nOK\n' in stderr, 'SEVEN_CONTROLLED_EXPECTATIONS_REQUIRED')
    old_popen, old_socket, old_free = subprocess.Popen, socket.socket, support.resources.free_port
    old_environment = dict(os.environ)
    values = iter([49500, 49501, 49502, 49503, 49504])
    out = db = None

    def deny(*args, **kwargs):
        raise RuntimeError('PREFLIGHT_PROCESS_OR_SOCKET_FORBIDDEN')

    try:
        subprocess.Popen, socket.socket = deny, deny
        support.resources.free_port = lambda excluded: next(values)
        out = BASE / ('round-preflight-' + str(os.getpid()))
        need(not out.exists(), 'FRESH_PREFLIGHT_NAMESPACE_REQUIRED')
        out.mkdir(mode=0o700)
        db = support.Database(out, support.CONFIG, lambda: None)
        identity = support.Identity(out, support.CONFIG, lambda: None, db.port)
        native = support.Main(out, db, identity, lambda: None, artifact['binarySha256'])
        db.guard()
        need(native.expected == artifact['binarySha256'] and support.BINARY == ROOT / artifact['binary'],
             'EXACT_NATIVE_CONSTRUCTOR_REQUIRED')
    finally:
        subprocess.Popen, socket.socket, support.resources.free_port = old_popen, old_socket, old_free
        os.environ.clear()
        os.environ.update(old_environment)
        if db and db.socket.exists():
            need(not db.socket.is_symlink() and not any(db.socket.iterdir()), 'OWN_EMPTY_PREFLIGHT_SOCKET_REQUIRED')
            db.socket.rmdir()
        if out and out.exists():
            need(out.parent == BASE and not out.is_symlink(), 'OWN_PREFLIGHT_OUTPUT_REQUIRED')
            shutil.rmtree(out)
    poison = {**env, 'LAB_DB_PORT': 'not-a-port', 'LAB_IDENTITY_CONFIG': '/forbidden-config',
              'DOCKER_HOST': 'unix:///forbidden-endpoint'}
    skipped = bounded.run([sys.executable, '-I', str(OWNER)], ROOT, poison, 15)
    stdout, stderr = skipped.pop('stdout'), skipped.pop('stderr')
    need(skipped['returncode'] == 0 and skipped['ownedProcessGroupGone'] and 'skipped=1' in stderr,
         'POISON_NOARGS_SKIP_REQUIRED')
    unchanged = all(sha(ROOT / p) == h for p, h in review['sourcePins'].items())
    protected = all(sha(ROOT / p) == h for p, h in review['protectedPins'].items())
    need(unchanged and protected, 'SOURCE_OR_PROTECTED_CHANGED')
    report = {'status': 'Passed', 'controlledExpectationTests': 7, 'expectationResult': result,
              'constructorsNoPopenNoSocket': 3, 'poisonNoargsSkipped': True, 'poisonResult': skipped,
              'sourceUnchanged': unchanged, 'protected164Unchanged': protected,
              'actualCommandAndServices': 'NotRun'}
    path = BASE / 'preflight-report.json'
    path.write_text(json.dumps(report, indent=2) + '\n')
    path.chmod(0o600)
    print(str(path.relative_to(ROOT)))


if __name__ == '__main__':
    main()
