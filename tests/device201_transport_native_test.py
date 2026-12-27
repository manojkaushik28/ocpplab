"""Explicit actual native loopback/component checks; build own helper first."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT / '.local/dev046-promoted-transport'
BINARY = PRIVATE / 'native'
SOURCE_NAMES = ['apps/api/device201/' + name for name in
                ['profile.ts', 'transport-types.ts', 'transport.ts', 'owned-pair.ts',
                 'types.ts', 'reference.ts', 'station.ts', 'model.ts', 'transactions.ts']]
SOURCE_NAMES += ['tests/fixtures/device201_transport/' + name for name in ['fixture.ts', 'cases.ts', 'native.ts']]
SOURCE_NAMES += ['tests/fixtures/device201/fixture.ts', 'apps/api/ocpp201_validation.ts',
                 'apps/api/ocpp201_transport.ts', 'packages/contracts/ocpp201_runtime.ts',
                 'docs/standards/ocpp201-device-action-selection.json',
                 '.local/ocpp201-runtime/runtime/private-validations.js',
                 '.local/ocpp201-runtime/runtime/pinned_build.js',
                 '.local/ocpp201-runtime/artifacts/build-manifest.json']
CASES = ['positive', 'callback-error', 'late-callback', 'close-before-callback', 'send-throw',
         'prewrite-denied', 'preexpired', 'queued-expiry', 'allocated-expiry', 'late-capture',
         'capture-failure', 'unresolved-budget', 'close-drains-late', 'close-reports-pending',
         'response-callback-error', 'response-callback-delay', 'application-callback-pending',
         'invalid-source-port', 'diagnostic-unknown', 'diagnostic-malformed', 'diagnostic-unmatched',
         'diagnostic-schema', 'diagnostic-unknown-type', 'diagnostic-positive-received',
         'diagnostic-positive-written', 'diagnostic-correlated-error']


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class Device201TransportNativeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not BINARY.is_file():
            raise RuntimeError('Build tests/fixtures/device201_transport/native.ts into the isolated own helper first; do not overwrite API/CLI.')
        cls.pins = {name: digest(ROOT / name) for name in SOURCE_NAMES}
        cls.binary_sha = digest(BINARY)
        cls.results = []

    def run_case(self, mode):
        env = dict(os.environ, LAB_MODE='local', DEVICE_TRANSPORT_QUALIFICATION='1')
        result = subprocess.run([str(BINARY), mode], cwd=ROOT, env=env,
                                capture_output=True, text=True, timeout=15)
        (PRIVATE / ('native-' + mode + '.log')).write_text(result.stdout + result.stderr)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        lines = [line for line in result.stdout.splitlines() if line.startswith('{')]
        self.assertEqual(len(lines), 1, result.stdout + result.stderr)
        value = json.loads(lines[0])
        self.assertEqual(value['mode'], mode)
        self.assertEqual(value['state'], 'Passed')
        self.assertEqual(value['sourceClass'], 'VolatileFixture')
        self.assertFalse(value['productionEnabled'])
        self.assertEqual(digest(BINARY), self.binary_sha)
        for name, expected in self.pins.items():
            self.assertEqual(digest(ROOT / name), expected, name + ' changed during qualification')
        self.results.append(value)
        (PRIVATE / 'native-report.json').write_text(json.dumps({
            'classification': 'ActualNativeLoopbackControlledCallbacks',
            'casesPassed': len(self.results), 'casesExpected': len(CASES),
            'binarySha256': self.binary_sha, 'sourcePins': self.pins,
            'results': self.results, 'physicalReceiptClaim': False,
            'retainedSourceQualified': False, 'productionActivated': False,
        }, indent=2) + '\n')


for index, mode in enumerate(CASES, 1):
    def execute(self, mode=mode):
        self.run_case(mode)
    setattr(Device201TransportNativeTests, 'test_%02d_%s' % (index, mode.replace('-', '_')), execute)


if __name__ == '__main__':
    unittest.main(verbosity=2)
