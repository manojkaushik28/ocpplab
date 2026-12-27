"""Fixture-state compatibility and closed auth imports only; no PostgreSQL/native/IAM proof."""
from pathlib import Path
import subprocess,os,tempfile,json,unittest
ROOT=Path(__file__).resolve().parents[1]
PRIVATE=Path(os.environ.get('EVLAB_ROOT',str(ROOT))).resolve()
class RunGuardFixtureCompatibilityTests(unittest.TestCase):
 def test_independent_fixture_rows_and_original_hooks(self):
  (ROOT/'.local').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='run-guard-fixture-',dir=ROOT/'.local') as d:
   out=Path(d)/'tests.cjs';env=dict(os.environ,LAB_AUTH_MODE='development')
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_run_guard_fixture_compat/build.mjs'),str(ROOT),str(out),str(PRIVATE)],cwd=ROOT,env=env,check=True,capture_output=True,text=True,timeout=30)
   meta=json.loads(Path(str(out)+'.meta.json').read_text());self.assertFalse(any(p=='apps/api/auth.ts' or p.endswith('/apps/api/auth.ts') or p.startswith('.local/identity/') or '/.local/identity/' in p for p in meta['inputs']))
   r=subprocess.run(['node','--test',str(out)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30);self.assertEqual(r.returncode,0,r.stdout+r.stderr)
   for k,n in [('tests',6),('pass',6),('fail',0),('skipped',0)]:self.assertRegex(r.stdout,rf'(?m)^# {k} {n}$')
 def test_both_builders_keep_closed_imports_and_reject_missing_capture_alias(self):
  (ROOT/'.local').mkdir(exist_ok=True)
  env=dict(os.environ,LAB_AUTH_MODE='development')
  with tempfile.TemporaryDirectory(prefix='run-guard-build-boundary-',dir=ROOT/'.local') as d:
   d=Path(d)
   for kind,entry,controlled in [('device201_execution_scope','tests.ts','yes'),('device201_execution_scope','default_tests.ts','no'),('device201_bound_current','tests.ts',None),('device201_bound_current','runtime_tests.ts',None),('device201_bound_current','default_tests.ts',None)]:
    with self.subTest(kind=kind,entry=entry):
     out=d/(kind+'-'+entry+'.cjs');args=['node',str(ROOT/'tests/fixtures'/kind/'build.mjs')]+([str(ROOT),entry,str(out),controlled] if controlled else [str(ROOT),str(out),entry,str(PRIVATE)])
     subprocess.run(args,cwd=ROOT,env=env,check=True,capture_output=True,text=True,timeout=30);inputs=json.loads(Path(str(out)+'.meta.json').read_text())['inputs'];self.assertFalse(any(p=='apps/api/auth.ts' or p.endswith('/apps/api/auth.ts') or p.startswith('.local/identity/') or '/.local/identity/' in p for p in inputs))
   for kind in ['device201_execution_scope','device201_bound_current']:
    text=(ROOT/'tests/fixtures'/kind/'build.mjs').read_text();bad=text.replace(",'/apps/api/device201/authority/capture.ts'",'');self.assertNotEqual(text,bad);script=d/(kind+'.mjs');script.write_text(bad);out=d/(kind+'-rejected.cjs');args=['node',str(script)]+([str(ROOT),'tests.ts',str(out),'yes'] if kind=='device201_execution_scope' else [str(ROOT),str(out),'tests.ts',str(PRIVATE)])
    r=subprocess.run(args,cwd=ROOT,env=env,capture_output=True,text=True,timeout=30);self.assertNotEqual(r.returncode,0);self.assertIn('REAL_AUTH_OR_CONFIG_IMPORT_REFUSED',r.stderr)
    # This deliberately rejected artifact is never executed.
 def test_focused_builder_rejects_relative_auth_when_runtime_mapping_missing(self):
  (ROOT/'.local').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='run-guard-focused-negative-',dir=ROOT/'.local') as d:
   d=Path(d);original=(ROOT/'tests/fixtures/device201_run_guard_fixture_compat/build.mjs').read_text()
   mapping="['/apps/api/operation_authority.ts','/apps/api/run_store.ts']"
   self.assertEqual(original.count(mapping),1);bad=original.replace(mapping,'[]')
   script=d/'focused-missing-runtime-auth.mjs';script.write_text(bad);out=d/'rejected.cjs'
   r=subprocess.run(['node',str(script),str(ROOT),str(out),str(PRIVATE)],cwd=ROOT,env=dict(os.environ,LAB_AUTH_MODE='development'),capture_output=True,text=True,timeout=30)
   self.assertNotEqual(r.returncode,0);self.assertIn('REAL_AUTH_OR_CONFIG_IMPORT_REFUSED',r.stderr)
   meta=json.loads(Path(str(out)+'.rejected-meta.json').read_text());self.assertIn('apps/api/auth.ts',meta['inputs'])
   self.assertFalse(Path(str(out)+'.meta.json').exists())
   # Build failed before the checked execution gate; deliberately rejected output is never executed.
 def test_additional_reader_builders_reject_real_auth_before_execution(self):
  env=dict(os.environ,LAB_AUTH_MODE='development')
  with tempfile.TemporaryDirectory(prefix='reader-auth-boundary-',dir=ROOT/'.local') as directory:
   d=Path(directory)
   for kind in ['device201_epoch_tail','device201_execution_selection']:
    original=(ROOT/'tests/fixtures'/kind/'build.mjs').read_text()
    out=d/(kind+'.cjs');tail=['yes'] if kind=='device201_epoch_tail' else []
    subprocess.run(['node',str(ROOT/'tests/fixtures'/kind/'build.mjs'),str(ROOT),'tests.ts',str(out),*tail],cwd=ROOT,env=env,check=True,capture_output=True,text=True,timeout=30)
    inputs=json.loads(Path(str(out)+'.meta.json').read_text())['inputs']
    self.assertFalse(any(p=='apps/api/auth.ts' or p.endswith('/apps/api/auth.ts') or p.startswith('.local/identity/') or '/.local/identity/' in p for p in inputs))
    # Remove both real dependency boundaries, so this negative actually imports auth.
    bad=original.replace('filter:/^\\.\\/established_ports$/','filter:/^UNMATCHED_CONTROLLED_PORT$/').replace('filter:/^\\.\\.\\/\\.\\.\\/auth$/','filter:/^UNMATCHED_AUTH_IMPORT$/')
    self.assertNotEqual(original,bad);script=d/(kind+'-bad.mjs');script.write_text(bad);rejected=d/(kind+'-bad.cjs')
    result=subprocess.run(['node',str(script),str(ROOT),'tests.ts',str(rejected),*tail],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
    self.assertNotEqual(result.returncode,0);self.assertIn('REAL_AUTH_OR_CONFIG_IMPORT_REFUSED',result.stderr);self.assertFalse(Path(str(rejected)+'.meta.json').exists())
    self.assertIn('apps/api/auth.ts',json.loads(Path(str(rejected)+'.rejected-meta.json').read_text())['inputs'])
    # The rejected bundle is never executed.
if __name__=='__main__':unittest.main(verbosity=2)
