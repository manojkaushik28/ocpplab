"""Pure transaction-composition retry fixtures. No real SQL/PG/native HTTP claim."""
from pathlib import Path
import json,os,subprocess,tempfile,unittest
import ocpp201_result_gate_test as terminal_fixtures
import ocpp201_runs_test as run_fixtures
ROOT=Path(__file__).resolve().parents[1]
class ReadRetry201Pure(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  # Reuse the original tracked seventeen-case fixture builder, not its test
  # class inheritance/collection. Only this class's focused methods execute.
  run_fixtures.Runs201Pure.setUpClass.__func__(cls)
  source=cls.driver.read_text()
  source=source.replace("async function invoke(item){const d=prepare(item.input),queries=[],operations=[];let audits=0,updates=0;global.__loaderCalls=0;", "async function invoke(item){const d=prepare(item.input),queries=[],operations=[];let audits=0,updates=0;global.__loaderCalls=0;let starts=0,rollbacks=0,commits=0,faults=0,committedAudits=0,updateAttempts=0,clock=1000,held=null;const grants=[],oldNow=Date.now;Date.now=()=>clock;")
  assert 'let starts=0' in source
  source=source.replace('const client={query:async(sql,args=[])=>{queries.push({sql,args});','const baseClient={query:async(sql,args=[])=>{queries.push({sql,args});')
  proxy=r'''
 const client={query:async(sql,args=[])=>{
  if(sql.startsWith('BEGIN')){starts++;held={row:JSON.parse(JSON.stringify(row)),audits,updates};}
  if(sql.startsWith('UPDATE evlab.runs'))updateAttempts++;
  const reply=await baseClient.query(sql,args);
  const stage=sql.includes('FOR SHARE OF r')||sql.includes('FOR UPDATE OF r')?'lock':sql==='COMMIT'?'commit':sql.startsWith('SELECT (r.evidence_expired_at')?'expiry':null;
  if(stage===(item.failAt||'lock')&&faults<(item.failures??0)){
   faults++;if(item.expireBudget)clock=6001;
   throw Object.assign(new Error('Original controlled SQL failure.'),{code:item.sqlCode||'40001'});
  }
  if(sql==='ROLLBACK'){rollbacks++;row=held.row;audits=held.audits;updates=held.updates;if(item.freshReason)row.reason='FRESH_RETRY_OBSERVATION';}
  if(sql==='COMMIT'){commits++;committedAudits=audits;}
  return reply;
 }};
'''
  source=source.replace(" const gate=async(c,s,op)=>{operations.push(op);",proxy+" const gate=async(c,s,op)=>{grants.push({attempt:starts,operation:op,scope:{...s}});if(item.controlSerialized){try{await m.api.getRun201(c,s,'../invalid',async()=>{});}catch(error){error.code='40001';throw error;}}if(item.denyAttempt===starts)throw Object.assign(new Error('Current fixture authority denied.'),{code:'ACCESS_DENIED',status:403});operations.push(op);")
  source=source.replace('return {ok:true,value,queries,operations,loaderCalls:global.__loaderCalls,audits,updates,errors};','Date.now=oldNow;return {ok:true,value,queries,operations,loaderCalls:global.__loaderCalls,audits,updates,errors,starts,rollbacks,commits,faults,grants,committedAudits,updateAttempts};')
  source=source.replace("return {ok:false,code:error.code??'UNEXPECTED',status:error.status??null,queries,operations,loaderCalls:global.__loaderCalls,audits,updates};", "Date.now=oldNow;return {ok:false,code:error.code??'UNEXPECTED',status:error.status??null,queries,operations,loaderCalls:global.__loaderCalls,audits,updates,starts,rollbacks,commits,faults,grants,committedAudits,updateAttempts};")
  cls.driver.write_text(source)
 def invoke(self,op='get',**values):
  path=self.work/'retry-input.json';path.write_text(json.dumps([{'op':op,'input':terminal_fixtures.complete(),**values}]))
  p=subprocess.run(['node',str(self.driver),str(self.module),str(path),str(ROOT/'node_modules/jsonschema')],cwd=ROOT,env={**os.environ,'LAB_AUTH_MODE':'development'},capture_output=True,text=True,timeout=15);self.assertEqual(p.returncode,0,p.stderr);self.assertEqual(p.stderr,'');return json.loads(p.stdout)[0]
 def complete(self,op='get',failures=1,**values):
  r=self.invoke(op,failures=failures,**values);self.assertTrue(r['ok'],r);self.assertEqual(r['errors'],[],r);self.assertEqual((r['starts'],r['rollbacks'],r['commits']),(failures+1,failures,1));return r
 def test_01_one_serialization_failure_restarts_snapshot_scope_and_grant(self):
  r=self.complete(failures=1);self.assertEqual(r['faults'],1);self.assertEqual([g['attempt'] for g in r['grants']],[1,2,2]);self.assertTrue(all(g['operation']=='runs201.get' for g in r['grants']));self.assertEqual(sum(q['sql'].startswith('SELECT m.role') for q in r['queries']),3);self.assertEqual(r['loaderCalls'],1)
  begin=[q['sql'] for q in r['queries'] if q['sql'].startswith('BEGIN')];self.assertEqual(begin,['BEGIN ISOLATION LEVEL REPEATABLE READ']*2)
 def test_02_two_serialization_failures_retry_at_most_three_full_reads(self):
  r=self.complete(failures=2);self.assertEqual([g['attempt'] for g in r['grants']],[1,2,3,3]);self.assertEqual(r['faults'],2);self.assertEqual(r['loaderCalls'],1)
 def test_03_list_restarts_scope_grants_and_full_count_selection(self):
  r=self.complete('list',failures=2);self.assertEqual(sum(q['sql'].startswith('SELECT count(*) AS total') for q in r['queries']),3);self.assertEqual(sum(q['sql'].startswith('SELECT m.role') for q in r['queries']),4);self.assertEqual(r['loaderCalls'],0);self.assertTrue(all(g['operation']=='runs201.list' for g in r['grants']))
 def test_04_third_serialization_failure_rolls_back_then_propagates(self):
  r=self.invoke(failures=5);self.assertFalse(r['ok']);self.assertEqual(r['code'],'40001');self.assertEqual((r['starts'],r['rollbacks'],r['commits'],r['faults']),(3,3,0,3));self.assertEqual(r['queries'][-1]['sql'],'ROLLBACK');self.assertEqual(r['loaderCalls'],0)
 def test_05_deadlock_connection_or_other_sql_errors_are_not_retried(self):
  for code in ['40P01','55P03','08006','XX000']:
   r=self.invoke(failures=1,sqlCode=code);self.assertFalse(r['ok']);self.assertEqual(r['code'],code);self.assertEqual((r['starts'],r['rollbacks'],r['commits']),(1,1,0))
 def test_06_current_authority_error_on_first_or_retried_snapshot_stops(self):
  for denied,failures in [(1,0),(2,1)]:
   r=self.invoke(failures=failures,denyAttempt=denied);self.assertFalse(r['ok']);self.assertEqual(r['code'],'ACCESS_DENIED');self.assertEqual((r['starts'],r['rollbacks'],r['commits']),(denied,denied,0));self.assertEqual(r['loaderCalls'],0)
 def test_07_after_source_failure_reloads_source_and_uses_fresh_run_metadata(self):
  r=self.complete(failures=1,failAt='expiry',freshReason=True);self.assertEqual(r['loaderCalls'],2);self.assertEqual(r['value']['reason'],'FRESH_RETRY_OBSERVATION');self.assertEqual([g['attempt'] for g in r['grants']],[1,1,2,2]);self.assertEqual(r['value']['result']['current']['gate'],'Passed')
 def test_08_report_rechecks_distinct_export_entitlement_after_each_restart(self):
  r=self.complete('report',failures=2);self.assertEqual(sum(q['sql'].startswith('SELECT 1 FROM evlab.export_grants') for q in r['queries']),4);self.assertTrue(all(g['operation']=='runs201.report' for g in r['grants']));self.assertEqual(r['loaderCalls'],1);self.assertEqual(r['value']['frames']['availability'],'Available')
 def test_09_frames_serialization_retry_preserves_original_qualified_document(self):
  r=self.complete('frames',failures=1);self.assertEqual(r['value']['availability'],'Available');self.assertEqual(r['value']['expectedCount'],r['value']['returnedCount']);self.assertEqual(r['loaderCalls'],1)
 def test_10_elapsed_five_second_budget_stops_without_blocking_sleep(self):
  r=self.invoke(failures=2,expireBudget=True);self.assertFalse(r['ok']);self.assertEqual(r['code'],'40001');self.assertEqual((r['starts'],r['rollbacks'],r['commits']),(1,1,0))
 def test_11_cancel_mutation_serialization_failure_never_auto_retries(self):
  r=self.invoke('cancel',state='Queued',failures=2);self.assertFalse(r['ok']);self.assertEqual(r['code'],'40001');self.assertEqual((r['starts'],r['rollbacks'],r['commits'],r['updateAttempts']),(1,1,0,0));self.assertEqual(r['loaderCalls'],0)
 def test_12_cancel_commit_failure_rolls_back_staged_audit_without_retry(self):
  r=self.invoke('cancel',state='Queued',failures=1,failAt='commit');self.assertFalse(r['ok']);self.assertEqual(r['code'],'40001');self.assertEqual((r['starts'],r['rollbacks'],r['commits'],r['updateAttempts']),(1,1,0,1));self.assertEqual((r['audits'],r['updates'],r['committedAudits']),(0,0,0));self.assertEqual(sum(q['sql'].startswith('INSERT INTO evlab.audit') for q in r['queries']),1)
 def test_13_nonexport_reads_emit_no_audit_report_commits_one_across_retries(self):
  for op in ['list','get','frames']:
   r=self.complete(op,failures=1);self.assertEqual((r['audits'],r['updates'],r['committedAudits'],r['updateAttempts']),(0,0,0,0))
  r=self.complete('report',failures=1);self.assertEqual((r['audits'],r['updates'],r['committedAudits'],r['updateAttempts']),(1,0,1,0))
 def test_14_read_commit_serialization_failure_repeats_whole_observation(self):
  r=self.complete(failures=1,failAt='commit');self.assertEqual(r['loaderCalls'],2);self.assertEqual([g['attempt'] for g in r['grants']],[1,1,2,2]);self.assertEqual(r['value']['result']['current']['gate'],'Passed');self.assertEqual(r['committedAudits'],0)
 def test_15_control_error_is_not_sql_retry_even_with_same_numeric_code(self):
  r=self.invoke(controlSerialized=True);self.assertFalse(r['ok']);self.assertEqual(r['code'],'40001');self.assertEqual((r['starts'],r['rollbacks'],r['commits']),(1,1,0));self.assertEqual(r['loaderCalls'],0)
if __name__=='__main__':unittest.main()
