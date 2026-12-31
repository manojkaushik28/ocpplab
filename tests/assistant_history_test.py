"""Actual contract/UI reducer/expiry code. Controlled clock only; no PG/model/IAM."""
from pathlib import Path
import hashlib,importlib.util,json,os,shutil,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
class AssistantHistoryPure(unittest.TestCase):
 def test_local_contract_privacy_and_incomplete_output(self):
  spec=importlib.util.spec_from_file_location('history_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
  node=str(Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node');self.assertTrue(Path(node).is_file());out=ROOT/'.local/qualification'/('dev098-pure-'+uuid.uuid4().hex[:12]);out.mkdir(parents=True)
  names=['packages/contracts/assistant_history.ts','packages/contracts/local.ts','apps/console/assistant_history.ts','apps/api/assistant_history/expiry.ts','tests/fixtures/assistant_history/clock.ts','tests/fixtures/assistant_history/pure.ts','tests/fixtures/assistant_history/build.mjs'];sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();pins={p:sha(ROOT/p)for p in names};env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']='/usr/bin:/bin:/usr/sbin:/sbin';stages=[];started=time.monotonic()
  try:
   for name,cmd in [('build',[node,str(ROOT/'tests/fixtures/assistant_history/build.mjs'),str(out/'tests.cjs')]),('controls',[node,'--test',str(out/'tests.cjs')])]:
    r=bounded.run(cmd,ROOT,env,15);(out/(name+'.stdout')).write_text(r.pop('stdout'));(out/(name+'.stderr')).write_text(r.pop('stderr'));stages.append({'name':name,**r});self.assertEqual(r['returncode'],0);self.assertEqual(r['stderrBytes'],0);self.assertTrue(r['ownedProcessGroupGone'])
   text=(out/'controls.stdout').read_text()
   for label,count in [('tests',25),('pass',25),('fail',0),('skipped',0)]:self.assertRegex(text,rf'(?m)^# {label} {count}$')
  finally:
   stable=all(sha(ROOT/p)==h for p,h in pins.items());(out/'report.json').write_text(json.dumps({'format':'dev098-history-pure@1','seconds':round(time.monotonic()-started,3),'stages':stages,'sourcePins':pins,'sourceUnchanged':stable,'classification':'ControlledClockActualContractsUIReducerExpiry;NoPGModelIAMOrHTTP'},indent=2)+'\n');self.assertTrue(stable)
 def test_legacy_shared_quota_and_compatible_absence(self):
  spec=importlib.util.spec_from_file_location('legacy_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
  node=str(Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node');out=ROOT/'.local/qualification'/('dev098-legacy-'+uuid.uuid4().hex[:12]);out.mkdir(parents=True)
  env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']='/usr/bin:/bin:/usr/sbin:/sbin';stages=[]
  try:
   for name,cmd in [('build',[node,str(ROOT/'tests/fixtures/assistant_history/legacy-build.mjs'),str(out/'tests.cjs')]),('controls',[node,'--test',str(out/'tests.cjs')])]:
    r=bounded.run(cmd,ROOT,env,15);(out/(name+'.stdout')).write_text(r.pop('stdout'));(out/(name+'.stderr')).write_text(r.pop('stderr'));stages.append({'name':name,**r});self.assertEqual(r['returncode'],0);self.assertTrue(r['ownedProcessGroupGone']);self.assertEqual(r['stderrBytes'],0)
   text=(out/'controls.stdout').read_text()
   for label,count in [('tests',6),('pass',6),('fail',0),('skipped',0)]:self.assertRegex(text,rf'(?m)^# {label} {count}$')
  finally:(out/'report.json').write_text(json.dumps({'stages':stages,'scope':'ControlledAvailabilityIdentityEvidenceSQL;ActualLegacyAndSharedQuotaCode;NoProvider'},indent=2)+'\n')
 def test_source_deadline_lock_rollover_and_mutation_races(self):
  spec=importlib.util.spec_from_file_location('correction_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
  node=str(Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node');out=ROOT/'.local/qualification'/('dev098-corrections-'+uuid.uuid4().hex[:12]);out.mkdir(parents=True)
  env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']='/usr/bin:/bin:/usr/sbin:/sbin';stages=[]
  try:
   for name,cmd in [('build',[node,str(ROOT/'tests/fixtures/assistant_history/corrections-build.mjs'),str(out/'tests.cjs')]),('controls',[node,'--test',str(out/'tests.cjs')])]:
    r=bounded.run(cmd,ROOT,env,15);(out/(name+'.stdout')).write_text(r.pop('stdout'));(out/(name+'.stderr')).write_text(r.pop('stderr'));stages.append({'name':name,**r});self.assertEqual(r['returncode'],0);self.assertTrue(r['ownedProcessGroupGone']);self.assertEqual(r['stderrBytes'],0)
   text=(out/'controls.stdout').read_text()
   for label,count in [('tests',13),('pass',13),('fail',0),('skipped',0)]:self.assertRegex(text,rf'(?m)^# {label} {count}$')
  finally:(out/'report.json').write_text(json.dumps({'stages':stages,'scope':'ActualHistoryServiceConfigUI_ControlledAuthoritySQLClockDOM;NoPGIAMBrowserOrModel'},indent=2)+'\n')
if __name__=='__main__':unittest.main(verbosity=2)
