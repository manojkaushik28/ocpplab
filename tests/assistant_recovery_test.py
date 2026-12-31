"""Exercise mounted history handlers with controlled DOM, account notices and requests."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import shutil
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / 'tests/fixtures/assistant_recovery'


class HistoryRecovery(unittest.TestCase):
    def test_private_history_recovery(self):
        helper = ROOT / 'tests/fixtures/shared_worker_isolation/bounded-child-v2.py'
        spec = importlib.util.spec_from_file_location('recovery_bounds', helper)
        bounded = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bounded)
        node = shutil.which('node')
        self.assertIsNotNone(node)
        out = ROOT / '.local/qualification' / ('dev098-recovery-' + uuid.uuid4().hex[:12])
        out.mkdir(mode=0o700, parents=True)
        inputs = [helper, *FIXTURE.glob('*'), ROOT / 'tests/fixtures/fleet_recovery/dom.ts',
                  ROOT / 'apps/console/context.ts', ROOT / 'apps/console/assistant.ts',
                  ROOT / 'apps/console/assistant_history.ts', Path(__file__)]
        def pins():
            return {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in inputs}
        before = pins()
        stages = []
        success = False
        env = {k:os.environ[k] for k in ('HOME','LANG','TMPDIR') if k in os.environ}
        env['PATH'] = '/usr/bin:/bin:/usr/sbin:/sbin'
        try:
            for stage, args in [('build',[node,str(FIXTURE/'build.mjs'),str(out/'tests.cjs')]),
                                ('controls',[node,'--test',str(out/'tests.cjs')])]:
                result = bounded.run(args,ROOT,env,15)
                (out/(stage+'.stdout')).write_text(result.pop('stdout'))
                (out/(stage+'.stderr')).write_text(result.pop('stderr'))
                stages.append({'name':stage,**result})
                self.assertTrue(result['ownedProcessGroupGone'])
                self.assertEqual(result['returncode'],0)
                self.assertEqual(result['stderrBytes'],0)
            check = (out/'controls.stdout').read_text()
            for name, count in [('tests',19),('pass',19),('fail',0),('skipped',0)]:
                self.assertRegex(check,fr'(?m)^# {name} {count}$')
            success = True
        finally:
            stable = pins() == before
            receipt = {'format':'dev098-history-recovery@1','passed':success and stable,
                       'scope':'ControlledDOMRequestsAuthNoticesAndTimers','stages':stages,
                       'sourcePins':before,'sourceUnchanged':stable}
            (out/'report.json').write_text(json.dumps(receipt,indent=2)+'\n')
            self.assertTrue(stable)


if __name__ == '__main__':
    unittest.main(verbosity=2)
