"""Actual retained initial factory/PG/owned sockets. Admission/registry/cleanup-intent remain controlled."""
from pathlib import Path
import hashlib,json,os,shutil,subprocess,time,unittest,uuid
from device201_evidence_volume_sql_test import OwnedPG,PROTECTION,SCHEMA_PATHS,filehash
from fixtures.device201_volume.fixture import VolumeFixture,text,sha
from device201_source_store_test import protected_hashes
ROOT=Path(__file__).resolve().parents[1]
@unittest.skipUnless(os.environ.get('EVLAB_RETAINED_PG')=='root-slot-approved','Root owned PostgreSQL slot required')
class RetainedInitialIntegrationTests(unittest.TestCase):
 def test_actual_retained_factory_ready_and_owned_close(self):self.run_case('Initial')
 def test_actual_retained_idle_controls(self):self.run_case('IdleControls')
 def test_actual_retained_common_terminal(self):self.run_case('CommonTerminal')
 def test_actual_retained_local_steps(self):self.run_case('LocalSteps')
 def test_actual_drain_deadline_floor_near_run_end(self):
  """SQL deadline predicate only: synthetic rows do not constitute a live Disconnect/cap proof."""
  output=ROOT/'.local/qualification'/('device201-deadline-evidence-'+uuid.uuid4().hex[:12]);output.mkdir(parents=True);before=protected_hashes();lab=None;started=time.monotonic()
  try:
   lab=OwnedPG();lab.initialize();f=VolumeFixture(lab);x=f.seed(start=False);key=','.join(text(x['context'][k]) for k in ['workspaceId','environmentId','runId'])
   lab.sql(f"BEGIN;UPDATE evlab.runs SET state='Running',execution_phase='Executing',started_at=date_trunc('milliseconds',statement_timestamp())-INTERVAL '4 minutes 50 seconds'+INTERVAL '123 microseconds',fence={text(x['fence'])},lease_until=clock_timestamp()+INTERVAL '3 minutes' WHERE {f.runscope(x)};INSERT INTO evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence,started_at,source_fingerprint) SELECT workspace_id,environment_id,id,fence,started_at,{text(x['fingerprint'])} FROM evlab.runs WHERE {f.runscope(x)};INSERT INTO evlab.device201_runtime_state(workspace_id,environment_id,run_id,execution_fence,phase,revision) VALUES({key},{text(x['fence'])},'Connecting',1);UPDATE evlab.device201_runtime_state SET phase='Ready',revision=2 WHERE {f.scope(x)};UPDATE evlab.run_reservations SET online_reserved_at=clock_timestamp() WHERE {f.scope(x)};COMMIT;")
   def insert(offset):return f"INSERT INTO evlab.device201_drain_metadata(workspace_id,environment_id,run_id,id,execution_fence,wire_epoch,reason,runtime_revision,source_fingerprint,fingerprint,frontier,frontier_fingerprint,deadline,recorded_at) SELECT workspace_id,environment_id,id,{text(str(uuid.uuid4()))}::uuid,fence,1,'Disconnect',2,{text(x['fingerprint'])},{text(sha({'structuralDeadlineOnly':True}))},0,{text(sha([]))},date_trunc('milliseconds',started_at+INTERVAL '5 minutes')+INTERVAL '{offset} milliseconds',date_trunc('milliseconds',clock_timestamp()) FROM evlab.runs WHERE {f.runscope(x)};"
   positive=lab.psql(insert(0));self.assertEqual(positive.returncode,0,positive.stderr)
   boundary=lab.sql(f"SELECT d.deadline=date_trunc('milliseconds',r.started_at+INTERVAL '5 minutes') AND d.deadline<r.started_at+INTERVAL '5 minutes' FROM evlab.device201_drain_metadata d JOIN evlab.runs r ON(r.workspace_id,r.environment_id,r.id)=(d.workspace_id,d.environment_id,d.run_id) WHERE {f.scope(x).replace('workspace_id','d.workspace_id').replace('environment_id','d.environment_id').replace('run_id','d.run_id')};");self.assertEqual(boundary,'t')
   for offset in [1,-1]:
    result=lab.psql(insert(offset));self.assertNotEqual(result.returncode,0);self.assertIn('23514',result.stderr)
   self.assertEqual(before,protected_hashes());(output/'report.json').write_text(json.dumps({'scope':'Actual PostgreSQL drain deadline predicate only; synthetic admission and bare metadata, no traffic/cap/authority claim','passed':3,'originalStartFractionMicroseconds':123,'approvedRunLimitMs':300000,'guard':'Exact conservative floor of earlier original run end; +/-1ms denied','effectsSchemaSha256':filehash(ROOT/'apps/api/device201/effects/schema.proposal.sql'),'protectedUnchanged':164,'seconds':round(time.monotonic()-started,3)},indent=2)+'\n')
  finally:
   if lab:
    lab.close();lab.guard();stopped=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True).returncode!=0
    if stopped and not (lab.db.DATA/'postmaster.pid').exists() and lab.db.DATA.resolve().is_relative_to(lab.output.resolve()):shutil.rmtree(lab.db.DATA)
    (output/'cleanup.json').write_text(json.dumps({'stopped':stopped,'dataRemoved':not lab.db.DATA.exists(),'port':int(lab.db.PORT)}))
   self.assertEqual(before,protected_hashes())
 def run_case(self,mode):
  output=ROOT/'.local/qualification'/('device201-retained-evidence-'+uuid.uuid4().hex[:12]);output.mkdir(parents=True)
  before=protected_hashes();lab=None;started=time.monotonic()
  try:
   lab=OwnedPG();lab.initialize();fixture=VolumeFixture(lab);original=fixture.seed(start=False);c=original['context']
   lab.sql(f"UPDATE evlab.runs SET state='Running',execution_phase='Executing',started_at=date_trunc('milliseconds',clock_timestamp()),fence={text(original['fence'])},lease_until=clock_timestamp()+INTERVAL '3 minutes' WHERE {fixture.runscope(original)};")
   path=output/'input.json';path.write_text(json.dumps({'port':int(lab.db.PORT),'dataDirectory':str(lab.db.DATA.resolve()),'context':c,'fence':original['fence'],'fingerprint':original['fingerprint'],'logicalEpoch':original['seal']['sourceFixture']['logicalEpoch'],'mode':mode}));path.chmod(0o600)
   bundle=output/'probe.cjs';subprocess.run(['node',str(ROOT/'tests/fixtures/device201_retained_factory/build_pg.mjs'),str(ROOT),str(bundle)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
   meta=json.loads(Path(str(bundle)+'.meta.json').read_text());source_names=[*meta['inputs'],*SCHEMA_PATHS,'apps/api/device201/volume/schema.proposal.sql','package.json','package-lock.json','tests/device201_retained_integration_test.py'];pins={p:filehash(ROOT/p) for p in source_names};(output/'source-pins.json').write_text(json.dumps(pins,indent=2)+'\n')
   result=subprocess.run(['node',str(bundle),str(path),str(ROOT)],cwd=ROOT,capture_output=True,text=True,timeout=30);(output/'probe.stdout').write_text(result.stdout);(output/'probe.stderr').write_text(result.stderr)
   self.assertEqual(result.returncode,0,result.stdout+'; inspect ignored probe.stderr if needed');observed=json.loads(result.stdout.strip().splitlines()[-1]);self.assertTrue(observed['ok']);self.assertEqual(observed['frames'],8);self.assertEqual(len(observed['controls']),4 if mode=='IdleControls' else 0)
   if mode=='LocalSteps':self.assertEqual([o['local'] for o in observed['stepOutcomes']],['Applied','Unchanged'])
   self.assertEqual(pins,{p:filehash(ROOT/p) for p in pins});self.assertEqual(before,protected_hashes())
   (output/'report.json').write_text(json.dumps({'format':'local-device201-retained-initial-integration@1','status':'PassedScopedControlledAdmissionRegistry','seconds':round(time.monotonic()-started,3),'observed':observed,'schemaPins':{p:filehash(ROOT/p) for p in SCHEMA_PATHS},'sourceFiles':len(pins),'sourceInventorySha256':filehash(output/'source-pins.json'),'normalProtectedUnchanged':True,'protectedFiles':len(before),'normalActivated':False},indent=2)+'\n')
  finally:
   if lab:
    lab.close();lab.guard();stopped=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True).returncode!=0
    if stopped and not (lab.db.DATA/'postmaster.pid').exists() and lab.db.DATA.resolve().is_relative_to(lab.output.resolve()):shutil.rmtree(lab.db.DATA)
    (output/'cleanup.json').write_text(json.dumps({'stopped':stopped,'dataRemoved':not lab.db.DATA.exists(),'port':int(lab.db.PORT)}))
   self.assertEqual(before,protected_hashes())
if __name__=='__main__':unittest.main(verbosity=2)
