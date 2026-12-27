"""Actual plan code with controlled registry; optional owned PG, never the normal DB."""
from pathlib import Path
import hashlib,json,os,shutil,subprocess,tempfile,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
class PlanResourceTests(unittest.TestCase):
 def test_controlled_exact_access_and_default_denial(self):
  (ROOT/'.local').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='device201-plans-',dir=ROOT/'.local') as directory:
   bundle=Path(directory)/'tests.cjs'
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_plan_resources/build.mjs'),str(ROOT),'access.ts',str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,env=dict(os.environ,LAB_AUTH_MODE='development'),capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for key,value in [('tests',19),('pass',19),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
 @unittest.skipUnless(os.environ.get('EVLAB_PLAN_RESOURCES_PG')=='root-slot-approved','Exclusive owned PostgreSQL slot required')
 def test_actual_pg_immutable_resources_and_source_loss(self):
  from device201_evidence_volume_sql_test import OwnedPG,Fixture,SCHEMA_PATHS,filehash
  from device201_source_store_test import protected_hashes
  output=ROOT/'.local/qualification'/('device201-plans-'+uuid.uuid4().hex[:12]);output.mkdir(parents=True);lab=None;before=protected_hashes();start=time.monotonic()
  if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('OWNED_PLAN_PG_DISK_FLOOR')
  try:
   lab=OwnedPG();lab.initialize();schema=ROOT/'apps/api/device201/results/schema.proposal.sql';lab.sql(schema.read_text());seed=Fixture(lab).seed(start=False)
   input=output/'input.json';input.write_text(json.dumps({'port':int(lab.db.PORT),'dataDirectory':str(lab.db.DATA.resolve()),'scope':seed['context']}));input.chmod(0o600)
   bundle=output/'probe.cjs';subprocess.run(['node',str(ROOT/'tests/fixtures/device201_plan_resources/build.mjs'),str(ROOT),'pg.ts',str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   meta=json.loads(Path(str(bundle)+'.meta.json').read_text());paths=[*meta['inputs'],*SCHEMA_PATHS,'apps/api/device201/volume/schema.proposal.sql','apps/api/device201/results/schema.proposal.sql','tests/fixtures/device201_plan_resources/minimum-plan.json'];pins={p:filehash(ROOT/p) for p in paths};(output/'source-pins.json').write_text(json.dumps(pins,indent=2)+'\n')
   result=subprocess.run(['node',str(bundle),str(input),str(ROOT)],cwd=ROOT,capture_output=True,text=True,timeout=45);(output/'probe.stdout').write_text(result.stdout);(output/'probe.stderr').write_text(result.stderr)
   self.assertEqual(result.returncode,0,result.stdout+'; inspect owned stderr if needed');observed=json.loads(result.stdout.strip().splitlines()[-1]);self.assertTrue(observed['ok']);self.assertEqual(len(observed['cases']),9);self.assertTrue(all(x['passed'] for x in observed['cases']));self.assertEqual(observed['dispatch'],0);self.assertEqual(pins,{p:filehash(ROOT/p) for p in pins})
   (output/'report.json').write_text(json.dumps({'scope':'Actual PG plan resources/all proposed SQL guards; opaque registry/catalog controlled, no OIDC/native/actor/result grant','observed':observed,'seconds':round(time.monotonic()-start,3),'sourceFiles':len(pins),'sourceInventorySha256':filehash(output/'source-pins.json'),'protectedFiles':len(before),'normalActivated':False},indent=2)+'\n')
  finally:
   if lab:
    lab.close();lab.guard();stopped=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True).returncode!=0
    if not stopped:raise RuntimeError('OWNED_PLAN_PG_STILL_RUNNING')
    if lab.db.DATA.exists() and lab.db.DATA.resolve().is_relative_to(lab.output.resolve()):shutil.rmtree(lab.db.DATA)
    (output/'cleanup.json').write_text(json.dumps({'stopped':stopped,'dataRemoved':not lab.db.DATA.exists(),'port':int(lab.db.PORT)}))
   self.assertEqual(before,protected_hashes())
if __name__=='__main__':unittest.main(verbosity=2)
