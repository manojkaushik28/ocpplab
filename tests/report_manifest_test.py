"""DEV-026 native coherent inspections, artifact manifests and preparation guards."""
from pathlib import Path
from contextlib import contextmanager
from concurrent.futures import ThreadPoolExecutor
import copy,json,os,subprocess,sys,time,unittest,uuid
import xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));sys.path.insert(0,str(ROOT/'tests'))
import trace_investigation_test as fixture
import result_consistency_test as races
class ReportManifests(unittest.TestCase):
 setUpClass=fixture.TraceInvestigation.__dict__['setUpClass']
 call=fixture.TraceInvestigation.call
 admit=fixture.TraceInvestigation.admit
 wait=fixture.TraceInvestigation.wait
 finish=fixture.TraceInvestigation.finish
 actual=fixture.TraceInvestigation.actual
 pause_integrity=races.ResultConsistency.pause_integrity
 blocked=races.ResultConsistency.blocked
 def setUp(self):
  fixture.TraceInvestigation.setUp(self);self.lab.sql(f"INSERT INTO evlab.export_grants(workspace_id,environment_id,identity) VALUES('{self.w}','local','engineer'),('{self.w}','local','admin');")
 def read(self,run,include=False):return self.call('GET',self.base+'/runs/'+run['id']+('?includeEvidence=true' if include else ''))
 def report(self,run,**kwargs):return self.call('GET',self.base+'/runs/'+run['id']+'/report',**kwargs)
 def custom(self,steps):
  suite=self.call('POST',self.base+'/suites',{'name':'Owned artifact observation','steps':steps},201)['revisionId'];station=self.call('POST',self.base+'/stations',{'identity':'ARTIFACT-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
  return self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite,'seed':7},202)
 def test_01_actual_inspection_has_one_scoped_source_manifest_and_twenty_original_frames(self):
  run=self.actual();d=self.read(run,True);m=d['evidenceManifest'];self.assertEqual((m['revision'],m['kind'],m['preparationId']),('local-evidence-manifest@1','Inspection',None));self.assertEqual(m['scope'],{'workspaceId':self.w,'environmentId':'local'});self.assertEqual((m['runId'],m['evaluatedAt']),(run['id'],d['evaluatedAt']));self.assertEqual((m['evidenceComplete'],m['gate'],len(d['evidenceFrames'])),(True,'Passed',20));self.assertEqual(m['inventory']['recordedChecks'],6);self.assertEqual(m['versions']['model'],'generic-ac@1');self.assertEqual(m['versions']['target'],'internal-reference@1');self.assertEqual(m['versions']['suite'],'local-charge@1');self.assertTrue(all(f['provenanceState']=='Observed' for f in d['evidenceFrames']));self.assertEqual([int(f['sequence']) for f in d['evidenceFrames']],sorted(int(f['sequence']) for f in d['evidenceFrames']))
 def test_02_default_read_stays_compatible_and_invalid_or_duplicate_inclusion_is_rejected(self):
  run=self.actual();d=self.read(run);self.assertNotIn('evidenceFrames',d);self.assertNotIn('evidenceManifest',d)
  for query in ['includeEvidence=1','includeEvidence=true&includeEvidence=false','unknown=true']:
   self.call('GET',self.base+'/runs/'+run['id']+'?'+query,status=400)
  self.assertNotIn('evidenceFrames',self.call('GET',self.base+'/runs/'+run['id']+'?includeEvidence=false'));self.call('GET',self.base+'/runs/'+run['id']+'/frames?includeEvidence=true',status=400)
 def test_03_viewer_can_inspect_without_an_export_entitlement_or_export_audit(self):
  run=self.actual();d=self.call('GET',self.base+'/runs/'+run['id']+'?includeEvidence=true',identity='viewer');self.assertEqual(len(d['evidenceFrames']),20);self.report(run,status=403,identity='viewer');self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.audit WHERE resource_id='{run['id']}' AND action='report.exported';"),'0')
 def test_04_json_export_identity_matches_the_actual_committed_preparation_audit(self):
  run=self.actual();r=self.report(run);m=r['manifest'];self.assertEqual((r['schemaVersion'],m['kind'],m['gate']),(1,'Export','Passed'));self.assertTrue(m['preparationId']);self.assertEqual(self.lab.sql(f"SELECT request_id FROM evlab.audit WHERE resource_id='{run['id']}' AND action='report.exported' ORDER BY captured_at DESC LIMIT 1;"),m['preparationId']);self.assertEqual(m['inventory']['returnedFrames'],len(r['frames']));self.assertEqual(m['redaction'],r['redactionPolicy']);self.assertNotIn('authority',r['run']['snapshot'])
 def test_05_parsed_junit_exposes_manifest_source_counts_revisions_and_gate(self):
  run=self.actual();xml=self.call('GET',self.base+'/runs/'+run['id']+'/report?format=junit');suite=ET.fromstring(xml).find('testsuite');props={p.attrib['name']:p.attrib['value'] for p in suite.find('properties')};self.assertEqual((props['manifestRevision'],props['workspaceId'],props['environmentId']),('local-evidence-manifest@1',self.w,'local'));self.assertEqual((props['frameCount'],props['recordedCheckCount'],props['gate'],props['evidenceComplete']),('20','6','Passed','true'));self.assertTrue(props['preparationId']);self.assertEqual(props['modelRevision'],'generic-ac@1');self.assertEqual((suite.attrib['failures'],suite.attrib['errors']),('0','0'))
 def test_06_actual_failed_comparison_keeps_complete_evidence_and_a_blocked_gate(self):
  run=self.custom([{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':42},{'kind':'local-stop'},{'kind':'assert-energy','value':43}]);self.assertEqual(self.finish(run)['state'],'Failed');d=self.read(run,True);r=self.report(run);self.assertEqual((d['evidenceManifest']['evidenceComplete'],r['manifest']['evidenceComplete'],r['manifest']['gate']),(True,True,'Blocked'));self.assertEqual(r['manifest']['execution']['state'],'Failed');self.assertFalse(d['assertionCoverage']['complete']);self.assertTrue(d['assertionEvidence']['complete']);self.assertEqual(d['wireEvidence']['status'],'Complete')
 def test_07_skipped_selection_cannot_be_a_complete_or_passing_empty_artifact(self):
  station=self.call('POST',self.base+'/stations',{'identity':'SKIP-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201);run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':1,'caseSelection':'none'},202);d=self.read(run,True);r=self.report(run);self.assertEqual((d['evidenceFrames'],r['manifest']['gate'],r['manifest']['evidenceComplete']),([],'Blocked',False));self.assertEqual(r['manifest']['inventory']['recordedChecks'],0);self.assertGreater(r['manifest']['inventory']['unrecordedChecks'],0)
 def test_08_active_snapshot_is_explicitly_nonterminal_and_does_not_qualify(self):
  run=self.custom([{'kind':'connect'},{'kind':'wait','value':3000}]);self.wait(lambda:self.read(run),lambda d:d['state']=='Running');d=self.read(run,True);self.assertFalse(d['evidenceManifest']['execution']['terminal']);self.assertFalse(d['evidenceManifest']['evidenceComplete']);self.assertEqual(d['evidenceManifest']['gate'],'Blocked');self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{});self.finish(run)
 def test_09_expired_evidence_returns_gone_while_historical_summary_remains(self):
  run=self.actual();self.lab.sql(f"UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '8 days' WHERE id='{run['id']}';");self.call('GET',self.base+'/runs/'+run['id']+'?includeEvidence=true',status=410);self.report(run,status=410);d=self.read(run);self.assertEqual((d['state'],d['evidenceState'],d['verification']['gate']),('Passed','Expired','Blocked'));self.assertTrue(all(c['actual'] is None for c in d['checks']))
 def test_10_missing_original_frame_is_explicitly_incomplete_without_reconstruction(self):
  run=self.actual();before=self.read(run,True);seq=before['evidenceFrames'][-1]['sequence'];self.lab.sql(f'DELETE FROM evlab.frames WHERE sequence={int(seq)};');d=self.read(run,True);r=self.report(run);self.assertEqual((len(d['evidenceFrames']),r['manifest']['inventory']['retainedFrames']),(19,19));self.assertEqual((d['state'],d['gate'],d['evidenceManifest']['evidenceComplete']),('Passed','Blocked',False));self.assertIn('REPORT_EVIDENCE_INCOMPLETE',r['verification']['blockers'])
 def test_11_missing_required_comparison_keeps_unrecorded_inventory_and_blocked_gate(self):
  run=self.actual();self.lab.sql(f"DELETE FROM evlab.run_checks WHERE run_id='{run['id']}' AND ordinal=2;");d=self.read(run,True);m=d['evidenceManifest'];self.assertEqual((m['inventory']['expectedChecks'],m['inventory']['recordedChecks'],m['inventory']['unrecordedChecks']),(6,5,1));self.assertEqual(m['gate'],'Blocked');self.assertFalse(m['evidenceComplete'])
 def test_12_foreign_revoked_or_unentitled_access_never_returns_a_manifest(self):
  run=self.actual();self.call('GET','/v1/workspaces/foreign/environments/local/runs/'+run['id']+'?includeEvidence=true',status=404);self.lab.sql(f"UPDATE evlab.export_grants SET active=false WHERE workspace_id='{self.w}' AND identity='engineer';");self.report(run,status=403);self.assertEqual(self.read(run,True)['evidenceManifest']['kind'],'Inspection');self.lab.sql(f"UPDATE evlab.members SET active=false,revision=revision+1 WHERE workspace_id='{self.w}' AND identity='engineer';");self.call('GET',self.base+'/runs/'+run['id']+'?includeEvidence=true',status=404)
 def test_13_guarded_legacy_duplication_truncates_without_a_passing_artifact(self):
  run=self.actual();self.lab.guard();self.lab.sql(f"INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,captured_at) SELECT f.workspace_id,f.environment_id,f.run_id,f.epoch,f.direction,f.action,f.wire,f.schema_valid,f.captured_at FROM(SELECT * FROM evlab.frames WHERE run_id='{run['id']}' ORDER BY sequence LIMIT 1)f CROSS JOIN generate_series(1,4097);");d=self.read(run,True);r=self.report(run);self.assertEqual((len(d['evidenceFrames']),len(r['frames'])),(4096,4096));self.assertTrue(d['evidenceManifest']['inventory']['truncated']);self.assertTrue(r['manifest']['inventory']['truncated']);self.assertEqual(r['manifest']['inventory']['retainedFrames'],4117);self.assertEqual((r['gate'],r['evidenceComplete']),('Blocked',False));self.assertEqual([int(f['sequence']) for f in d['evidenceFrames']],sorted(int(f['sequence']) for f in d['evidenceFrames']))
 def test_14_owned_pruning_race_cannot_mix_old_passing_summary_with_new_missing_frames(self):
  run=self.actual()
  with self.pause_integrity(run) as holder:
   with ThreadPoolExecutor(max_workers=1) as pool:
    pending=pool.submit(self.read,run,True);self.blocked();self.lab.sql(f"DELETE FROM evlab.frames WHERE sequence=(SELECT min(sequence) FROM evlab.frames WHERE run_id='{run['id']}');");holder.release();d=pending.result(timeout=10)
   self.assertEqual((d['gate'],len(d['evidenceFrames']),d['evidenceManifest']['gate']),('Passed',20,'Passed'))
  latest=self.read(run,True);self.assertEqual((latest['gate'],len(latest['evidenceFrames']),latest['evidenceManifest']['gate']),('Blocked',19,'Blocked'))
 def test_15_invalid_source_contract_cannot_commit_a_preparation_audit(self):
  run=self.actual();original=self.lab.sql(f"SELECT snapshot FROM evlab.runs WHERE id='{run['id']}';");self.lab.sql(f"UPDATE evlab.runs SET snapshot=snapshot-'baseline' WHERE id='{run['id']}';")
  try:self.report(run,status=503);self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.audit WHERE resource_id='{run['id']}' AND action='report.exported';"),'0')
  finally:self.lab.sql(f"UPDATE evlab.runs SET snapshot='{original.replace(chr(39),chr(39)*2)}'::jsonb WHERE id='{run['id']}';")
  self.assertEqual(self.report(run)['manifest']['gate'],'Passed')
 def test_16_failed_preparation_audit_rolls_back_and_explicit_retry_is_a_new_preparation(self):
  run=self.actual();name='owned_manifest_audit_'+uuid.uuid4().hex[:8];self.lab.sql(f"CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.resource_id='{run['id']}' AND NEW.action='report.exported' THEN RAISE EXCEPTION 'Owned audit interruption';END IF;RETURN NEW;END $$;CREATE TRIGGER {name} BEFORE INSERT ON evlab.audit FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
  try:self.report(run,status=503);self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.audit WHERE resource_id='{run['id']}' AND action='report.exported';"),'0')
  finally:self.lab.sql(f'DROP TRIGGER {name} ON evlab.audit;DROP FUNCTION evlab.{name}();')
  report=self.report(run);self.assertEqual(self.lab.sql(f"SELECT request_id FROM evlab.audit WHERE resource_id='{run['id']}' AND action='report.exported';"),report['manifest']['preparationId'])
 def test_17_native_cli_can_obtain_the_coherent_inspection_and_compatible_export(self):
  run=self.actual();path=self.lab.output/'inspection-input.json';path.write_text(json.dumps({'id':run['id'],'query':{'includeEvidence':'true'}}));env=dict(os.environ);env.pop('EVLAB_TOKEN',None)
  command=[str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace',self.w,'--environment','local','--as','engineer','--operation','runs.get','--file',str(path)];p=subprocess.run(command,cwd=ROOT,env=env,capture_output=True,text=True,timeout=10);self.assertEqual(p.returncode,0,p.stdout+p.stderr);d=json.loads(p.stdout);self.assertEqual((d['evidenceManifest']['kind'],len(d['evidenceFrames'])),('Inspection',20));path.write_text(json.dumps({'id':run['id']}));command[command.index('runs.get')]='runs.report';p=subprocess.run(command,cwd=ROOT,env=env,capture_output=True,text=True,timeout=10);self.assertEqual(p.returncode,0,p.stdout+p.stderr);self.assertEqual(json.loads(p.stdout)['manifest']['kind'],'Export')
 def test_18_real_artifact_is_accepted_by_the_shipped_browser_source_validator(self):
  run=self.actual();path=self.lab.output/'browser-artifact.json';path.write_text(json.dumps(self.report(run)));script="import {readFileSync} from 'node:fs';import {artifactMatches} from './.local/browser/packages/contracts/artifacts.js';const [file,w,e,id]=process.argv.slice(1);process.stdout.write(JSON.stringify(artifactMatches(JSON.parse(readFileSync(file,'utf8')),w,e,id)));";p=subprocess.run(['node','--input-type=module','-e',script,str(path),self.w,'local',run['id']],cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(p.returncode,0,p.stderr);self.assertEqual(json.loads(p.stdout),True)
 def test_19_malformed_or_mismatched_artifact_sources_are_rejected_by_the_shipped_validator(self):
  run=self.actual();original=self.report(run);cases=[]
  for mode in ['revision','scope','run','kind','count','missing-checks','gate','truncation']:
   value=copy.deepcopy(original)
   if mode=='revision':value['manifest']['revision']='unknown'
   elif mode=='scope':value['manifest']['scope']['workspaceId']='foreign'
   elif mode=='run':value['manifest']['runId']=str(uuid.uuid4())
   elif mode=='kind':value['manifest']['kind']='Inspection'
   elif mode=='count':value['manifest']['inventory']['returnedFrames']+=1
   elif mode=='missing-checks':value['run'].pop('checks')
   elif mode=='gate':value['manifest']['verification']['gate']='Blocked'
   else:value['manifest']['inventory']['truncated']=True
   cases.append(value)
  path=self.lab.output/'browser-invalid-artifacts.json';path.write_text(json.dumps(cases));script="import {readFileSync} from 'node:fs';import {artifactMatches} from './.local/browser/packages/contracts/artifacts.js';const [file,w,e,id]=process.argv.slice(1);process.stdout.write(JSON.stringify(JSON.parse(readFileSync(file,'utf8')).map(v=>artifactMatches(v,w,e,id))));";p=subprocess.run(['node','--input-type=module','-e',script,str(path),self.w,'local',run['id']],cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(p.returncode,0,p.stderr);self.assertTrue(all(v is False for v in json.loads(p.stdout)))
 def test_20_catalog_and_generated_contracts_declare_optional_inclusion_and_manifest_revision(self):
  catalog=self.call('GET','/v1/catalog');self.assertEqual(catalog['revision'],'local-v1.14');self.assertIn('local-v1.13',catalog['supportedClientRevisions']);ops={o['id']:o for o in catalog['operations']};self.assertIn('includeEvidence',ops['runs.get']['query']);self.assertEqual(ops['runs.get']['response']['properties']['evidenceFrames']['maxItems'],4096);self.assertEqual(ops['runs.report']['response']['properties']['manifest']['properties']['revision']['const'],'local-evidence-manifest@1');self.assertTrue(self.call('GET',self.base)['supportsReportManifests'])
 def test_21_altered_plan_or_resolved_definition_cannot_claim_complete_recording(self):
  run=self.actual();original=json.loads(self.lab.sql(f"SELECT snapshot FROM evlab.runs WHERE id='{run['id']}';"));self.lab.guard()
  for mode in ['required','definition']:
   changed=copy.deepcopy(original)
   if mode=='required':changed['suiteExecution']['assertionManifest']['checks'][0]['required']=False
   else:changed['suiteExecution']['definition']['steps'][0]['expect']='Rejected'
   value=json.dumps(changed).replace("'","''");self.lab.sql(f"UPDATE evlab.runs SET snapshot='{value}'::jsonb WHERE id='{run['id']}';")
   try:
    d=self.read(run,True);r=self.report(run);self.assertEqual((d['state'],d['recordedGate']),('Passed','Passed'));self.assertEqual(d['wireEvidence']['status'],'Complete');self.assertEqual((d['assertionEvidence']['status'],r['manifest']['evidenceComplete'],r['gate']),('Incomplete',False,'Blocked'))
   finally:
    value=json.dumps(original).replace("'","''");self.lab.sql(f"UPDATE evlab.runs SET snapshot='{value}'::jsonb WHERE id='{run['id']}';")
 def test_22_a_structurally_valid_blocked_partial_artifact_is_still_downloadable(self):
  run=self.actual();self.lab.sql(f"DELETE FROM evlab.frames WHERE sequence=(SELECT max(sequence) FROM evlab.frames WHERE run_id='{run['id']}');");r=self.report(run);self.assertEqual((r['gate'],r['evidenceComplete']),('Blocked',False));path=self.lab.output/'browser-partial-artifact.json';path.write_text(json.dumps(r));script="import {readFileSync} from 'node:fs';import {artifactMatches} from './.local/browser/packages/contracts/artifacts.js';const [file,w,e,id]=process.argv.slice(1);process.stdout.write(JSON.stringify(artifactMatches(JSON.parse(readFileSync(file,'utf8')),w,e,id)));";p=subprocess.run(['node','--input-type=module','-e',script,str(path),self.w,'local',run['id']],cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(p.returncode,0,p.stderr);self.assertEqual(json.loads(p.stdout),True)
if __name__=='__main__':unittest.main(verbosity=2)
