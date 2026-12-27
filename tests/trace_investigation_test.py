"""DEV-024 scoped committed trace snapshots using native runs and guarded PostgreSQL."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager,redirect_stderr
from io import StringIO
from pathlib import Path
from urllib.parse import urlencode
import importlib.util,json,sys,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
from job_recovery_test import Holder

class TraceInvestigation(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize()
 def setUp(self):
  self.w='trace-'+uuid.uuid4().hex[:10];self.base=f'/v1/workspaces/{self.w}/environments/local';w=self.w
  self.lab.sql(f"""BEGIN;INSERT INTO evlab.workspaces(id,name) VALUES('{w}','Owned trace investigation');
   INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{w}','engineering','Engineering');
   INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{w}','local','engineering','Local');
   INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{w}','engineer','Operator'),('{w}','viewer','Viewer'),('{w}','admin','Administrator');
   INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind)
    SELECT '{w}','local',revision_id,name,protocol,configuration,model_id,kind FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1';
   INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES('{w}','local','internal-reference@1','Internal reference CSMS','internal');
   INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id)
    SELECT '{w}','local',revision_id,name,definition,'engineer',series_id FROM evlab.suites WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='local-charge@1';COMMIT;""")
 def call(self,method,path,body=None,status=200,identity='engineer'):
  actual,_,value=self.lab.request(method,path,body,identity=identity,key=uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def admit(self):
  station=self.call('POST',self.base+'/stations',{'identity':'TRACE-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
  return self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':7},202)
 def wait(self,reader,predicate,seconds=10):
  end=time.monotonic()+seconds
  while time.monotonic()<end:
   value=reader()
   if predicate(value):return value
   time.sleep(.025)
  self.fail('Owned trace boundary was not observed.')
 def finish(self,run):return self.wait(lambda:self.call('GET',self.base+'/runs/'+run['id']),lambda r:r['state'] not in ('Queued','Running'))
 def actual(self):
  run=self.admit();self.assertEqual(self.finish(run)['state'],'Passed');return run
 def search(self,**params):return self.call('GET',self.base+'/traces?'+urlencode(params))
 def pages(self,page,params):
  ids=[]
  for _ in range(100):
   ids.extend(str(f['sequence']) for f in page['items'])
   if not page['nextCursor']:return ids
   page=self.search(**params,cursor=page['nextCursor'])
  self.fail('Trace pagination exceeded the owned bound.')
 def test_01_lower_identity_later_commit_is_excluded_until_explicit_new_search(self):
  self.lab.guard();lock=uuid.uuid4().int%(2**62);holder=Holder(self.lab,f'SELECT pg_advisory_xact_lock({lock})');name='owned_trace_'+uuid.uuid4().hex[:8]
  self.lab.sql(f"CREATE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.workspace_id='{self.w}' AND NEW.action='BootNotification' AND NEW.direction='out' AND NOT EXISTS(SELECT 1 FROM evlab.frames WHERE workspace_id='{self.w}' AND run_id<>NEW.run_id) THEN PERFORM pg_advisory_xact_lock({lock});END IF;RETURN NEW;END $$;CREATE TRIGGER {name} AFTER INSERT ON evlab.frames FOR EACH ROW EXECUTE FUNCTION evlab.{name}();")
  try:
   first=self.admit();self.wait(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event='advisory';"),lambda n:int(n)>0)
   # Avoid holding the second native run: only the already admitted run is paused.
   self.lab.sql(f"CREATE OR REPLACE FUNCTION evlab.{name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.run_id='{first['id']}' AND NEW.action='BootNotification' AND NEW.direction='out' THEN PERFORM pg_advisory_xact_lock({lock});END IF;RETURN NEW;END $$;")
   second=self.actual();page=self.search(limit=7);frozen=self.pages(page,{'limit':7});self.assertEqual(len(frozen),20);holder.release();self.finish(first)
   replay=self.pages(self.search(limit=7,cursor=page['pageCursor']),{'limit':7});self.assertEqual(replay,frozen)
   fresh=self.search(limit=100);late=[f for f in fresh['items'] if f['runId']==first['id']];self.assertEqual(len(late),20);self.assertLess(min(int(f['sequence']) for f in late),min(map(int,frozen)));self.assertEqual(len(fresh['items']),40)
  finally:holder.release();self.lab.sql(f'DROP TRIGGER {name} ON evlab.frames;DROP FUNCTION evlab.{name}();')
 def test_02_exact_same_query_page_tokens_restore_first_previous_and_next(self):
  self.actual();first=self.search(limit=3);second=self.search(limit=3,cursor=first['nextCursor']);self.assertEqual(second['firstCursor'],first['pageCursor']);self.assertEqual(second['previousCursor'],first['pageCursor']);self.assertEqual(second['querySnapshot']['pageOffset'],3);self.assertEqual(self.search(limit=3,cursor=second['previousCursor'])['items'],first['items']);self.assertEqual(len(self.pages(first,{'limit':3})),20)
 def test_03_later_native_run_does_not_change_existing_page_membership(self):
  self.actual();first=self.search(limit=4);original=self.pages(first,{'limit':4});self.actual();self.assertEqual(self.pages(self.search(limit=4,cursor=first['pageCursor']),{'limit':4}),original);self.assertEqual(self.search(limit=100)['querySnapshot']['selectedCount'],40)
 def test_04_filter_and_page_size_changes_reject_without_widening(self):
  self.actual();first=self.search(limit=1)
  for params in [{'limit':2},{'limit':1,'action':'Heartbeat'},{'limit':1,'direction':'out'},{'limit':1,'schemaValid':'false'}]:
   value=self.call('GET',self.base+'/traces?'+urlencode({**params,'cursor':first['nextCursor']}),status=400);self.assertEqual(value['error']['code'],'TRACE_CURSOR_UNAVAILABLE')
 def test_05_principal_role_and_membership_revision_are_bound(self):
  self.actual();first=self.search();url=self.base+'/traces?cursor='+first['pageCursor'];self.call('GET',url,status=400,identity='viewer')
  self.lab.sql(f"UPDATE evlab.members SET role='Viewer',revision=revision+1 WHERE workspace_id='{self.w}' AND identity='engineer';");self.call('GET',url,status=400)
  self.lab.sql(f"UPDATE evlab.members SET role='Operator',revision=revision+1 WHERE workspace_id='{self.w}' AND identity='engineer';");self.call('GET',url,status=400)
 def test_06_revoked_and_foreign_scope_never_leak_saved_entries(self):
  self.actual();first=self.search();self.call('GET','/v1/workspaces/pilot/environments/local/traces?cursor='+first['pageCursor'],status=400)
  self.lab.sql(f"UPDATE evlab.members SET active=false,revision=revision+1 WHERE workspace_id='{self.w}' AND identity='engineer';");self.call('GET',self.base+'/traces?cursor='+first['pageCursor'],status=404)
 def test_07_durable_positions_survive_actual_owned_api_restart(self):
  self.actual();first=self.search(limit=2);expected=self.search(limit=2,cursor=first['nextCursor']);self.lab.stop_api();self.lab.start_api();self.assertEqual(self.search(limit=2,cursor=first['nextCursor']),expected)
 def test_08_expired_cursor_requires_explicit_reset_and_metadata_is_pruned(self):
  self.actual();first=self.search();self.lab.sql(f"UPDATE evlab.trace_queries SET created_at=statement_timestamp()-INTERVAL '2 hours',expires_at=statement_timestamp()-INTERVAL '1 hour' WHERE workspace_id='{self.w}';");self.call('GET',self.base+'/traces?cursor='+first['pageCursor'],status=400);fresh=self.search();self.assertNotEqual(fresh['pageCursor'],first['pageCursor']);self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.trace_queries WHERE workspace_id='{self.w}';"),'1')
 def test_09_pruned_member_is_an_explicit_gap_without_replacement(self):
  self.actual();first=self.search(limit=2);seq=first['items'][0]['sequence'];self.lab.sql(f'DELETE FROM evlab.frames WHERE sequence={int(seq)};');replay=self.search(limit=2,cursor=first['pageCursor']);self.assertEqual((len(replay['items']),replay['querySnapshot']['missingOnPage'],replay['querySnapshot']['gap']),(1,1,True));self.assertEqual(replay['items'][0]['sequence'],first['items'][1]['sequence'])
 def test_10_retention_applies_to_saved_positions_without_sweep(self):
  run=self.actual();first=self.search();self.lab.sql(f"UPDATE evlab.runs SET finished_at=clock_timestamp()-INTERVAL '8 days' WHERE id='{run['id']}';");page=self.search(cursor=first['pageCursor']);self.assertEqual((page['items'],page['querySnapshot']['selectedCount'],page['querySnapshot']['missingOnPage'],page['querySnapshot']['gap']),([],20,20,True))
 def test_11_empty_snapshot_stays_empty_until_explicit_refresh(self):
  empty=self.search();self.actual();self.assertEqual(self.search(cursor=empty['pageCursor'])['items'],[]);self.assertEqual(len(self.search()['items']),20)
 def test_12_equivalent_query_reuses_bounded_identity_metadata_without_raw_filters(self):
  run=self.actual();first=self.search(runId=run['id']);second=self.search(runId=run['id']);self.assertEqual(first['pageCursor'],second['pageCursor']);stored=json.loads(self.lab.sql(f"SELECT row_to_json(q) FROM evlab.trace_queries q WHERE workspace_id='{self.w}';"));self.assertNotIn(run['id'],json.dumps(stored));self.assertEqual(len(stored['query_fingerprint']),64);self.assertEqual(len(stored['sequence_ids']),20)
 def test_13_unique_original_request_has_same_run_epoch_and_observed_latency(self):
  run=self.actual();page=self.search();request=next(f for f in page['items'] if f['action']=='MeterValues' and f['direction']=='out');response=next(f for f in page['items'] if f['action']=='MeterValues' and f['direction']=='in');self.assertEqual(str(response['requestSequence']),str(request['sequence']));self.assertEqual(response['correlationState'],'Unique original request');self.assertGreaterEqual(float(response['latencyMs']),0);self.assertEqual((response['runId'],response['epoch']),(run['id'],request['epoch']))
 def test_14_legacy_metadata_withholds_definitive_related_request_and_latency(self):
  self.actual();page=self.search();request=next(f for f in page['items'] if f['action']=='MeterValues' and f['direction']=='out');self.lab.sql(f"UPDATE evlab.frames SET capture_ordinal=NULL,validation_reference=NULL,schema_fault_code=NULL WHERE sequence={int(request['sequence'])};");response=next(f for f in self.search()['items'] if f['action']=='MeterValues' and f['direction']=='in');self.assertEqual((response['requestSequence'],response['latencyMs'],response['correlationState']),(None,None,'Unverified correlation'))
 def test_15_ambiguous_message_alias_never_chooses_an_arbitrary_request(self):
  self.actual();page=self.search();request=next(f for f in page['items'] if f['action']=='MeterValues' and f['direction']=='out');other=next(f for f in page['items'] if f['action']=='Authorize' and f['direction']=='out');self.lab.sql(f"UPDATE evlab.frames SET action='MeterValues',wire=jsonb_set(wire,'{{1}}',to_jsonb('{request['messageId']}'::text)) WHERE sequence={int(other['sequence'])};");response=next(f for f in self.search()['items'] if f['action']=='MeterValues' and f['direction']=='in');self.assertEqual((response['requestSequence'],response['latencyMs'],response['correlationState']),(None,None,'Ambiguous request'))
 def test_16_corrupt_unknown_and_duplicate_filters_are_safe(self):
  for query in ['cursor=1','cursor='+str(uuid.uuid4()),'action=Heartbeat&action=MeterValues','from=2026-02-31T00:00:00Z','limit=201','mode=live']:
   value=self.call('GET',self.base+'/traces?'+query,status=400);self.assertNotIn('items',value)
 def test_17_capacity_is_retryable_and_does_not_silently_evict_active_queries(self):
  # Metadata only; no fabricated captures or passing product run.
  self.lab.sql('DELETE FROM evlab.trace_queries;')
  self.lab.sql(f"INSERT INTO evlab.trace_queries(id,workspace_id,environment_id,principal,authority,membership_revision,role,query_fingerprint,page_size,sequence_ids,truncated) SELECT gen_random_uuid()::text,'{self.w}','local','engineer','',1,'Operator',repeat('0',64),50,'[]'::jsonb,false FROM generate_series(1,1000);")
  try:
   value=self.call('GET',self.base+'/traces?action=Heartbeat',status=429);self.assertTrue(value['error']['retryable']);self.assertEqual(value['error']['code'],'TRACE_QUERY_CAPACITY');self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.trace_queries;'),'1000')
  finally:self.lab.sql('DELETE FROM evlab.trace_queries;')
 def test_18_preview_access_log_omits_raw_query_values(self):
  from dev import PreviewHandler
  class Probe:
   command='GET';path='/v1/traces?messageId=PRIVATE-QUERY-SENTINEL';request_version='HTTP/1.1'
   def log_message(self,format,*args):self.line=format%args
  probe=Probe();PreviewHandler.log_request(probe,200,17);self.assertNotIn('PRIVATE-QUERY-SENTINEL',probe.line);self.assertIn('/v1/traces',probe.line)
 def test_19_filters_still_match_exact_original_alias_epoch_direction_and_schema(self):
  run=self.actual();page=self.search(runId=run['id'],action='MeterValues',direction='out',schemaValid='true');self.assertEqual(len(page['items']),1);f=page['items'][0];self.assertEqual(len(self.search(runId=run['id'],messageId=f['messageId'],epoch=f['epoch'])['items']),2);self.assertEqual(self.search(runId=run['id'],schemaValid='false')['items'],[])
 def test_20_capability_and_catalog_identify_implemented_snapshot_contract(self):
  self.assertTrue(self.call('GET',self.base)['supportsTraceSnapshots']);catalog=self.call('GET','/v1/catalog');self.assertEqual(catalog['revision'],'local-v1.15');self.assertIn('local-v1.11',catalog['supportedClientRevisions']);self.assertEqual(self.search()['querySnapshot']['revision'],'local-trace-query@1')
 def test_21_concurrent_capacity_allocation_cannot_exceed_the_metadata_ceiling(self):
  self.lab.sql('DELETE FROM evlab.trace_queries;')
  self.lab.sql(f"INSERT INTO evlab.trace_queries(id,workspace_id,environment_id,principal,authority,membership_revision,role,query_fingerprint,page_size,sequence_ids,truncated) SELECT gen_random_uuid()::text,'{self.w}','local','engineer','',1,'Operator',repeat('0',64),50,'[]'::jsonb,false FROM generate_series(1,999);")
  try:
   with ThreadPoolExecutor(max_workers=2) as pool:
    futures=[pool.submit(self.lab.request,'GET',self.base+'/traces?action='+action) for action in ['Heartbeat','MeterValues']]
    results=[f.result(timeout=10) for f in futures]
   self.assertEqual(sorted(r[0] for r in results),[200,429]);self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.trace_queries;'),'1000')
  finally:self.lab.sql('DELETE FROM evlab.trace_queries;')
 def test_22_query_truncation_is_explicit_and_does_not_qualify_a_corrupted_capture_inventory(self):
  run=self.actual()
  # An explicit guarded negative fixture duplicates one retained payload as
  # legacy rows. These are not native exchanges and must never qualify a run.
  self.lab.guard();self.lab.sql(f"INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,captured_at) SELECT f.workspace_id,f.environment_id,f.run_id,f.epoch,f.direction,f.action,f.wire,f.schema_valid,f.captured_at FROM (SELECT * FROM evlab.frames WHERE run_id='{run['id']}' ORDER BY sequence LIMIT 1) f CROSS JOIN generate_series(1,4097);")
  self.assertEqual(self.call('GET',self.base+'/runs/'+run['id'])['verification']['gate'],'Blocked')
  page=self.search(limit=200);self.assertEqual((page['querySnapshot']['selectedCount'],page['querySnapshot']['truncated']),(4096,True));ids=self.pages(page,{'limit':200});self.assertEqual((len(ids),len(set(ids))),(4096,4096));self.assertTrue(all(f['provenanceState']=='LegacyUnavailable' for f in page['items']))
 def test_23_authority_binding_cannot_be_reused_by_the_same_principal_under_another_authority(self):
  self.actual();page=self.search();self.lab.sql(f"UPDATE evlab.trace_queries SET authority='owned-negative-other-authority' WHERE workspace_id='{self.w}';")
  value=self.call('GET',self.base+'/traces?cursor='+page['pageCursor'],status=400);self.assertEqual(value['error']['code'],'TRACE_CURSOR_UNAVAILABLE');self.assertNotIn('items',value)
if __name__=='__main__':unittest.main(verbosity=2)
