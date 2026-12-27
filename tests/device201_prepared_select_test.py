"""Fixed named SELECT/lifetime contract; optional actual PG metadata-only fixture, never normal DB."""
from pathlib import Path
import hashlib,json,os,shutil,subprocess,tempfile,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
class PreparedSelectTests(unittest.TestCase):
 def test_controlled_lifetime_closed_config(self):
  with tempfile.TemporaryDirectory(prefix='device201-prepared-') as directory:
   output=Path(directory)/'prepared.cjs';env=dict(os.environ,LAB_AUTH_MODE='development')
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_prepared_select/build.mjs'),str(ROOT),'lifetime_tests.ts',str(output)],cwd=ROOT,env=env,capture_output=True,text=True,check=True,timeout=30)
   result=subprocess.run(['node','--test',str(output)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
   self.assertEqual(result.returncode,0,result.stdout+result.stderr)
   for key,value in [('tests',40),('pass',40),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
 @unittest.skipUnless(os.environ.get('EVLAB_PREPARED_PG')=='root-slot-approved','Exclusive owned PostgreSQL slot required')
 def test_actual_pg_exact_queries_current_metadata_and_locks(self):
  from device201_evidence_volume_sql_test import OwnedPG,Fixture,SCHEMA_PATHS,filehash
  from device201_source_store_test import protected_hashes
  output=ROOT/'.local/qualification'/('device201-prepared-evidence-'+uuid.uuid4().hex[:12]);output.mkdir(parents=True);lab=None;before=protected_hashes();start=time.monotonic()
  if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('OWNED_PG_DISK_FLOOR')
  try:
   lab=OwnedPG();lab.initialize();f=Fixture(lab);runs=[]
   for _ in range(7):
    x=f.seed(start=True);runs.append({k:x[k] for k in ['context','fence','fingerprint']})
   path=output/'input.json';path.write_text(json.dumps({'port':int(lab.db.PORT),'dataDirectory':str(lab.db.DATA.resolve()),'runs':runs}));path.chmod(0o600)
   bundle=output/'queries.cjs';subprocess.run(['node',str(ROOT/'tests/fixtures/device201_prepared_select/build_queries.mjs'),str(ROOT),str(bundle)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
   meta=json.loads(Path(str(bundle)+'.meta.json').read_text());pins={p:filehash(ROOT/p) for p in [*meta['inputs'],*SCHEMA_PATHS,'apps/api/device201/volume/schema.proposal.sql']};(output/'source-pins.json').write_text(json.dumps(pins,indent=2)+'\n')
   env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=lab.db.PORT,LAB_DB_NAME='ev_charging_lab_test',LAB_DB_USER='lab');result=subprocess.run(['node',str(bundle),str(path)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=45);(output/'probe.stdout').write_text(result.stdout);(output/'probe.stderr').write_text(result.stderr)
   self.assertEqual(result.returncode,0,result.stdout+'; inspect owned stderr if needed');observed=json.loads(result.stdout.strip().splitlines()[-1]);self.assertTrue(observed['ok']);self.assertEqual(len(observed['cases']),14);self.assertTrue(all(c['passed'] for c in observed['cases']));self.assertEqual(observed['mode'],'auto');self.assertEqual(pins,{p:filehash(ROOT/p) for p in pins})
   (output/'report.json').write_text(json.dumps({'scope':'Actual PG static SELECTs/current metadata guard/locks with controlled original admission/current registry; no actor/IAM/native fullfactory','observed':observed,'seconds':round(time.monotonic()-start,3),'sourceFiles':len(pins),'sourceInventorySha256':filehash(output/'source-pins.json'),'protectedFiles':len(before),'normalActivated':False},indent=2)+'\n')
  finally:
   if lab:
    lab.close();lab.guard();stopped=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True).returncode!=0
    if not stopped:raise RuntimeError('OWNED_PREPARED_PG_STILL_RUNNING')
    if lab.db.DATA.exists() and lab.db.DATA.resolve().is_relative_to(lab.output.resolve()):shutil.rmtree(lab.db.DATA)
    (output/'cleanup.json').write_text(json.dumps({'stopped':stopped,'dataRemoved':not lab.db.DATA.exists(),'port':int(lab.db.PORT)}))
   self.assertEqual(before,protected_hashes())
if __name__=='__main__':unittest.main(verbosity=2)
