"""Actual schedule recovery handlers with controlled HTTP and DOM; no services."""
from pathlib import Path
import hashlib,importlib.util,json,os,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
class ScheduleRecovery(unittest.TestCase):
 def test_actual_schedule_recovery_handlers(self):
  spec=importlib.util.spec_from_file_location('schedule_recovery_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
  node=Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node';self.assertTrue(node.is_file());out=ROOT/'.local/qualification'/('dev039-recovery-'+uuid.uuid4().hex[:12]);out.mkdir(parents=True)
  names=['apps/console/schedules.ts',*[str(p.relative_to(ROOT))for p in sorted((ROOT/'tests/fixtures/schedule_recovery').glob('*'))if p.is_file()]];sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest();pins={p:sha(ROOT/p)for p in names};env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']='/usr/bin:/bin:/usr/sbin:/sbin';stages=[];passed=False;start=time.monotonic()
  try:
   for name,command in [('build',[str(node),str(ROOT/'tests/fixtures/schedule_recovery/build.mjs'),str(out/'tests.cjs')]),('controls',[str(node),'--test',str(out/'tests.cjs')])]:
    r=bounded.run(command,ROOT,env,15)
    for key in ['stdout','stderr']:(out/(name+'.'+key)).write_text(r.pop(key))
    stages.append({'name':name,**r});self.assertEqual(r['returncode'],0,'SCHEDULE_RECOVERY_STAGE_FAILED');self.assertEqual(r['stderrBytes'],0);self.assertTrue(r['ownedProcessGroupGone'])
   text=(out/'controls.stdout').read_text()
   for label,count in [('tests',29),('pass',29),('fail',0),('skipped',0)]:self.assertRegex(text,rf'(?m)^# {label} {count}$')
   passed=True
  finally:
   stable=all(sha(ROOT/p)==h for p,h in pins.items());(out/'report.json').write_text(json.dumps({'format':'dev039-schedule-recovery-proof@1','passed':passed and stable,'seconds':round(time.monotonic()-start,3),'stages':stages,'sourcePins':pins,'sourceUnchanged':stable,'classification':'ActualScheduleHandlers_ControlledHTTPAuthNotificationsAndDOM_NoServicesOrScheduler','notRun':['ActualHTTPCurrentIAM','SchedulerDispatchRecovery','RealBrowserAccessibilityAndZoom','NativeBackend']},indent=2)+'\n');self.assertTrue(stable)
if __name__=='__main__':unittest.main(verbosity=2)
