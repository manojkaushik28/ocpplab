"""Actual owned PostgreSQL source-lock query shape; synthetic source entries, no current IAM/runtime/native claim."""
from pathlib import Path
import os,sys,json,hashlib,shutil,subprocess,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tests'))
from device201_evidence_volume_sql_test import OwnedPG,SCHEMA_PATHS
from fixtures.device201_volume.fixture import VolumeFixture,text,js,encoded,sha
from device201_source_store_test import protected_hashes
hashfile=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
@unittest.skipUnless(os.environ.get('EVLAB_SOURCE_BATCH_PG')=='root-slot-approved','Central owned PostgreSQL slot release required')
class SourceBatchPostgresTests(unittest.TestCase):
 def test_actual_nested_source_share_locks_and_fresh_reads(self):
  if shutil.disk_usage(ROOT).free<1073741824:raise RuntimeError('SOURCE_BATCH_DISK_FLOOR')
  output=ROOT/'.local/qualification'/('device201-source-batch-evidence-'+uuid.uuid4().hex[:12]);output.mkdir(parents=True)
  protected=protected_hashes();lab=None;start=time.monotonic();pins={};observed=None
  try:
   bundle=output/'probe.cjs'
   subprocess.run(['node',str(ROOT/'tests/fixtures/device201_source_batch/build_pg.mjs'),str(ROOT),str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   inputs=json.loads(Path(str(bundle)+'.meta.json').read_text())['inputs'];paths=[ROOT/p for p in inputs]+[ROOT/p for p in SCHEMA_PATHS]+[ROOT/'apps/api/device201/volume/schema.proposal.sql',Path(__file__)]
   pins={str(p.relative_to(ROOT)):hashfile(p) for p in paths};(output/'source-pins.json').write_text(json.dumps(pins,indent=2)+'\n')
   lab=OwnedPG();lab.initialize();fixture=VolumeFixture(lab);runs=[]
   for _ in range(8):
    x=fixture.seed(start=True);runs.append({k:x[k] for k in ['context','fence','fingerprint']});key=','.join(text(x['context'][k]) for k in ['workspaceId','environmentId','runId'])
    for name in ['one','two','three']:
     body={'original':name};size=len(encoded(body).encode())
     lab.sql(f"BEGIN;INSERT INTO evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id,epoch,fingerprint,semantics,byte_length) VALUES({key},'BatchFixture',{text(name)},NULL,{text(sha(body))},'Observation',{size});INSERT INTO evlab.device201_entry_payloads(workspace_id,environment_id,run_id,kind,id,payload) VALUES({key},'BatchFixture',{text(name)},{js(body)});COMMIT;")
   input=output/'input.json';input.write_text(json.dumps({'port':int(lab.db.PORT),'dataDirectory':str(lab.db.DATA.resolve()),'runs':runs}));input.chmod(0o600)
   r=subprocess.run(['node',str(bundle),str(input)],cwd=ROOT,env=dict(os.environ,EVLAB_SOURCE_BATCH_PG='root-slot-approved'),capture_output=True,text=True,timeout=30);(output/'probe.stdout').write_text(r.stdout);(output/'probe.stderr').write_text(r.stderr)
   self.assertEqual(r.returncode,0,'Owned source-batch case failed; inspect private output.');observed=json.loads(r.stdout.strip().splitlines()[-1]);self.assertTrue(observed['ok']);self.assertEqual(observed['caseCount'],8)
   self.assertEqual(pins,{p:hashfile(ROOT/p) for p in pins});self.assertEqual(protected,protected_hashes())
   (output/'report.json').write_text(json.dumps({'format':'local-device201-source-batch-pg@1','status':'PassedScopedSQLOnly','seconds':round(time.monotonic()-start,3),'observed':observed,'sourceInventorySha256':hashfile(output/'source-pins.json'),'sourceFiles':len(pins),'normalProtectedUnchanged':True,'protectedFiles':len(protected),'notRun':['Native/Perry','Current IAM','Owned actor/socket protocol','Whole retained control latency improvement']},indent=2)+'\n')
  finally:
   if lab:
    lab.close();lab.guard();data=lab.db.DATA.resolve();stopped=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode!=0
    if not stopped:raise RuntimeError('OWNED_PG_STILL_RUNNING')
    if data.exists() and not (data/'postmaster.pid').exists() and data.is_relative_to(lab.output.resolve()) and data.name=='postgres':shutil.rmtree(data)
    (output/'cleanup.json').write_text(json.dumps({'stopped':stopped,'dataRemoved':not data.exists(),'port':int(lab.db.PORT),'normalExcluded':True},indent=2)+'\n')
   self.assertEqual(protected,protected_hashes())
if __name__=='__main__':unittest.main(verbosity=2)
