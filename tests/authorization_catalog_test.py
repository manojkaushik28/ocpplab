"""Real native authorization revisions, expiry, concurrency and fixture-control evidence."""
import json,sys,time,unittest,uuid
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
def graph(steps):
 nodes=[{'id':'start','type':'start'}]+[{'id':'step_'+str(i+1),'type':'fixture' if s['kind']=='test-cache-reset' else 'delay' if s['kind']=='wait' else 'assert' if s['kind']=='assert' else 'call','step':i+1} for i,s in enumerate(steps)]+[{'id':'end','type':'end'}]
 return {'revision':'local-workflow@1','nodes':nodes,'edges':[{'from':a['id'],'to':b['id']} for a,b in zip(nodes,nodes[1:])]}
def catalog_body(status='Accepted',expiry=None,cache=True):
 return {'revision':'local-authorization-catalog@1','name':'Original owned authorization','description':'Project test aliases only','store':'StationTest','protocol':'OCPP 1.6J','cacheEnabled':cache,'entries':[{'alias':'LAB_MEMBER','status':status,'concurrency':'single-active',**({'expiresAt':expiry} if expiry else {})}]}
class AuthorizationCatalog(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer',key=None):
  actual,headers,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def catalog(self,body=None,key=None):return self.call('POST',self.base+'/authorization-catalogs',body or catalog_body(),201,key=key)
 def suite(self,steps,v4=True,reference=None):
  body={'name':'Original authorization workflow','steps':steps,**({'formatRevision':'local-suite@4','workflow':graph(steps)} if v4 else {}),**({'reference':reference} if reference else {})};return self.call('POST',self.base+'/suites',body,201)
 def station(self):return self.call('POST',self.base+'/stations',{'identity':'AUTH-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
 def admitted(self,catalog,suite,station=None,**extra):return self.call('POST',self.base+'/runs',{'stationId':(station or self.station())['id'],'suiteRevisionId':suite['revisionId'],'seed':0,**({'authorizationSelection':{'catalogRevisionId':catalog['revisionId'],'alias':'LAB_MEMBER'}} if catalog else {}),**extra},202)
 def finished(self,run):
  deadline=time.monotonic()+10
  while time.monotonic()<deadline:
   value=self.call('GET',self.base+'/runs/'+run['id'])
   if value['state'] not in ['Queued','Running']:return value
   time.sleep(.03)
  self.fail('Owned authorization run did not finish.')
 def frames(self,run):return self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
 def test_01_strict_aliases_validation_has_no_write_or_dispatch_side_effect(self):
  before=self.lab.sql("SELECT json_build_array((SELECT count(*) FROM evlab.authorization_catalogs),(SELECT count(*) FROM evlab.runs),(SELECT count(*) FROM evlab.frames));");body=catalog_body();body['entries'][0]['alias']='lab_member';validated=self.call('POST',self.base+'/authorization-catalogs/validate',body);self.assertEqual(validated['definition']['entries'][0]['alias'],'LAB_MEMBER');self.assertFalse(validated['persisted']);self.assertFalse(validated['dispatched'])
  invalid=[{**body,'secret':'forbidden'},{**body,'store':'ProxyTest'},{**body,'protocol':'OCPP 2.0.1'},{**body,'entries':[]},{**body,'entries':body['entries']*65},{**body,'entries':body['entries']*2}]
  for change in [{'alias':'real-card-id'},{'status':'Expired'},{'status':'ConcurrentTx'},{'status':['Accepted']},{'status':['Blocked']},{'status':['Invalid']},{'status':None},{'status':{}},{'status':1},{'concurrency':'allow'},{'status':'Blocked','expiresAt':'2026-01-01T00:00:00.000Z'},{'expiresAt':'2026-02-30T00:00:00.000Z'}]:invalid.append({**body,'entries':[{**body['entries'][0],**change}]})
  for value in invalid:
   self.call('POST',self.base+'/authorization-catalogs/validate',value,400);self.call('POST',self.base+'/authorization-catalogs',value,400)
  self.assertEqual(self.lab.sql("SELECT json_build_array((SELECT count(*) FROM evlab.authorization_catalogs),(SELECT count(*) FROM evlab.runs),(SELECT count(*) FROM evlab.frames));"),before)
 def test_02_concurrent_idempotency_immutable_revisions_stale_parent_and_durable_location(self):
  key=uuid.uuid4().hex
  with ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(lambda _:self.catalog(key=key),range(4)))
  self.assertEqual(len({r['revisionId'] for r in rows}),1);first=rows[0];body=catalog_body('Blocked');second=self.call('POST',self.base+'/authorization-catalogs/'+first['revisionId']+'/revisions',body,201);self.assertEqual(second['revision'],2);self.assertEqual(self.catalog(key=key),first);self.call('POST',self.base+'/authorization-catalogs/'+first['revisionId']+'/revisions',body,409);self.assertEqual(self.call('GET',self.base+'/authorization-catalogs/'+first['revisionId']),first)
  with self.assertRaisesRegex(RuntimeError,'immutable'):self.lab.sql("UPDATE evlab.authorization_catalogs SET definition=jsonb_set(definition,'{name}','\"Changed\"') WHERE revision_id='"+first['revisionId']+"';")
 def test_03_viewer_foreign_queries_and_unavailable_stores_cannot_mutate_or_imply_empty_sources(self):
  row=self.catalog();self.call('GET',self.base+'/authorization-catalogs',identity='viewer');self.call('POST',self.base+'/authorization-catalogs',catalog_body(),403,'viewer');self.call('GET','/v1/workspaces/foreign/environments/local/authorization-catalogs/'+row['revisionId'],status=404)
  for store in ['ProxyTest','RoamingTest']:
   page=self.call('GET',self.base+'/authorization-catalogs?store='+store);self.assertEqual(page['source']['status'],'NotImplemented');self.assertIsNone(page['matchedCount']);self.assertEqual(page['items'],[])
  self.call('GET',self.base+'/authorization-catalogs?store=Unknown',status=400);self.call('GET',self.base+'/authorization-catalogs?q=a&q=b',status=400)
 def test_04_bound_catalog_executes_actual_charge_and_never_exports_the_wire_identifier(self):
  row=self.catalog();suite=self.suite([{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':12},{'kind':'local-stop'}]);run=self.finished(self.admitted(row,suite));self.assertEqual((run['state'],run['cleanup'],run['gate']),('Passed','Complete','Passed'));self.assertEqual(run['snapshot']['testIdentityFixture']['alias'],'LAB_MEMBER');wire='lab-'+run['id'][:12];self.assertNotIn(wire,json.dumps(run));report=self.call('GET',self.base+'/runs/'+run['id']+'/report');self.assertNotIn(wire,json.dumps(report));self.assertEqual(run['referenceState']['testIdentity']['cacheEntries'][0]['status'],'Accepted');self.assertTrue(all(f['schemaValid'] for f in self.frames(run)))
 def test_05_expected_blocked_invalid_and_derived_expired_authorization_never_start_transactions(self):
  for status,expiry,expected in [('Blocked',None,'Blocked'),('Invalid',None,'Invalid'),('Accepted','2026-01-01T00:00:02.000Z','Expired')]:
   row=self.catalog(catalog_body(status,expiry));suite=self.suite([{'kind':'connect'},{'kind':'authorize','expect':expected}]);run=self.finished(self.admitted(row,suite));self.assertEqual(run['gate'],'Passed');self.assertFalse(any(f['action']=='StartTransaction' for f in self.frames(run)));self.assertIsNone(run['referenceState']['transactionId']);self.assertEqual(run['checks'][1]['actual'],expected)
 def test_06_expiry_between_authorize_and_start_is_observed_on_the_actual_start_response(self):
  row=self.catalog(catalog_body(expiry='2026-01-01T00:00:04.000Z'));suite=self.suite([{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start','expect':'Expired'}]);run=self.finished(self.admitted(row,suite));self.assertEqual(run['gate'],'Passed');responses=[f for f in self.frames(run) if f['direction']=='in' and f['action'] in ['Authorize','StartTransaction']];self.assertEqual([f['wire'][2]['idTagInfo']['status'] for f in responses],['Accepted','Expired']);self.assertIsNone(run['referenceState']['transactionId']);self.assertEqual(run['referenceState']['meterWh'],0)
 def test_07_second_start_concurrent_rejection_preserves_original_transaction_and_owned_cleanup(self):
  row=self.catalog();suite=self.suite([{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start','value':10},{'kind':'local-start','expect':'ConcurrentTx'},{'kind':'assert','assertion':{'type':'state','field':'transactionActive','equals':True}}]);run=self.finished(self.admitted(row,suite));self.assertEqual((run['state'],run['cleanup'],run['gate']),('Passed','Complete','Passed'));frames=self.frames(run);starts=[f['wire'][2] for f in frames if f['direction']=='in' and f['action']=='StartTransaction'];self.assertEqual([r['idTagInfo']['status'] for r in starts],['Accepted','ConcurrentTx']);stops=[f['wire'][3]['transactionId'] for f in frames if f['direction']=='out' and f['action']=='StopTransaction'];self.assertEqual(stops,[starts[0]['transactionId']]);self.assertIsNone(run['referenceState']['transactionId'])
 def test_08_actual_test_cache_reset_has_separate_journal_and_missing_observation_blocks_every_gate(self):
  row=self.catalog();suite=self.suite([{'kind':'connect'},{'kind':'authorize'},{'kind':'test-cache-reset'},{'kind':'heartbeat'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'local-stop'}]);run=self.finished(self.admitted(row,suite));self.assertEqual(run['gate'],'Passed');observation=self.call('GET',self.base+'/runs/'+run['id']+'/authorization');self.assertEqual(observation['observed']['resetRevision'],1);self.assertEqual((observation['operations'][0]['beforeCount'],observation['operations'][0]['afterCount']),(1,0));self.assertEqual(run['fixtureOperations'],observation['operations']);self.assertFalse(any(f['action']=='ClearCache' for f in self.frames(run)));self.lab.sql("DELETE FROM evlab.authorization_fixture_operations WHERE run_id='"+run['id']+"';");self.assertEqual(self.call('GET',self.base+'/runs/'+run['id'])['gate'],'Blocked');self.assertEqual(self.call('GET',self.base+'/runs/'+run['id']+'/report')['gate'],'Blocked');self.assertEqual(next(r for r in self.call('GET',self.base+'/runs')['items'] if r['id']==run['id'])['gate'],'Blocked')
 def test_09_reset_requires_a_bound_enabled_cache_and_disallows_legacy_format_or_active_transaction(self):
  suite=self.suite([{'kind':'connect'},{'kind':'test-cache-reset'},{'kind':'heartbeat'}]);station=self.station();body={'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':0};self.call('POST',self.base+'/runs',body,400);disabled=self.catalog(catalog_body(cache=False));self.call('POST',self.base+'/runs',{**body,'authorizationSelection':{'catalogRevisionId':disabled['revisionId'],'alias':'LAB_MEMBER'}},400)
  for steps in [[{'kind':'connect'},{'kind':'test-cache-reset'}],[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start','expect':'ConcurrentTx'}]]:self.call('POST',self.base+'/suites',{'name':'Invalid legacy extension','steps':steps},400)
 def test_10_catalog_revise_and_safe_reconnect_preserve_original_binding_and_live_run_context(self):
  row=self.catalog();suite=self.suite([{'kind':'connect'},{'kind':'test-cache-reset'},{'kind':'reconnect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'local-stop'}]);run=self.finished(self.admitted(row,suite));self.assertEqual(run['gate'],'Passed');self.assertEqual(run['referenceState']['testIdentity']['resetRevision'],1);before=run['snapshot']['testIdentityFixture'];self.call('POST',self.base+'/authorization-catalogs/'+row['revisionId']+'/revisions',catalog_body('Blocked'),201);self.assertEqual(self.call('GET',self.base+'/runs/'+run['id'])['snapshot']['testIdentityFixture'],before)
 def test_11_fixture_reset_persistence_failure_never_passes_or_blindly_retries(self):
  row=self.catalog();suite=self.suite([{'kind':'connect'},{'kind':'authorize'},{'kind':'test-cache-reset'},{'kind':'heartbeat'}]);self.lab.sql("CREATE FUNCTION evlab.owned_reset_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Owned fixture reset storage failure';END $$;CREATE TRIGGER owned_reset_fault BEFORE INSERT ON evlab.authorization_fixture_operations FOR EACH ROW EXECUTE FUNCTION evlab.owned_reset_fault();")
  try:
   run=self.finished(self.admitted(row,suite));self.assertEqual((run['state'],run['gate']),('InfrastructureError','Blocked'));self.assertEqual(run['fixtureOperations'],[]);self.assertFalse(any(f['action']=='Heartbeat' for f in self.frames(run)))
  finally:self.lab.sql('DROP TRIGGER owned_reset_fault ON evlab.authorization_fixture_operations;DROP FUNCTION evlab.owned_reset_fault();')
 def test_12_legacy_profile_shape_and_sealed_snapshots_remain_unchanged(self):
  suite=self.suite([{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'local-stop'}],False);before=self.call('GET',self.base+'/suites/'+suite['revisionId']);run=self.finished(self.admitted(None,suite));self.assertEqual(run['gate'],'Passed');self.assertNotIn('testIdentityFixture',run['snapshot']);self.assertNotIn('fixtureOperations',run);self.assertNotIn('testIdentity',run['referenceState']);self.catalog();self.assertEqual(self.call('GET',self.base+'/suites/'+suite['revisionId']),before);self.assertEqual(self.call('GET',self.base+'/runs/'+run['id'])['snapshot'],run['snapshot'])
 def test_13_expired_fixture_state_is_unavailable_before_sweep(self):
  row=self.catalog();suite=self.suite([{'kind':'connect'},{'kind':'authorize'}]);run=self.finished(self.admitted(row,suite));self.lab.sql("UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE id='"+run['id']+"';");self.call('GET',self.base+'/runs/'+run['id']+'/authorization',status=410);self.assertIsNone(self.call('GET',self.base+'/runs/'+run['id'])['referenceState'])
 def test_14_actual_retention_sweep_removes_reset_journal_and_cache_observations(self):
  row=self.catalog();suite=self.suite([{'kind':'connect'},{'kind':'authorize'},{'kind':'test-cache-reset'},{'kind':'heartbeat'}]);run=self.finished(self.admitted(row,suite));self.assertEqual(run['gate'],'Passed');self.lab.sql("UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE id='"+run['id']+"';")
  try:
   self.lab.stop_api();self.lab.retention_enabled=True;self.lab.start_api();deadline=time.monotonic()+8
   while time.monotonic()<deadline:
    remaining=self.lab.sql("SELECT (SELECT count(*) FROM evlab.authorization_fixture_operations WHERE run_id='"+run['id']+"')+(SELECT count(*) FROM evlab.runs WHERE id='"+run['id']+"' AND reference_state IS NOT NULL);")
    if remaining=='0':break
    time.sleep(.05)
   self.assertEqual(remaining,'0');self.call('GET',self.base+'/runs/'+run['id']+'/authorization',status=410)
  finally:self.lab.stop_api();self.lab.retention_enabled=False;self.lab.start_api()
 def test_15_queued_source_substitution_blocks_dispatch_before_any_capture(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api();row=self.catalog();suite=self.suite([{'kind':'connect'},{'kind':'authorize'}]);run=self.admitted(row,suite);encoded=json.dumps(row['definition']).replace("'","''")
  try:
   statement="UPDATE evlab.authorization_catalogs SET definition=jsonb_set(definition,'{entries,0,status}','\"Blocked\"') WHERE revision_id='"+row['revisionId']+"';"
   with self.assertRaisesRegex(RuntimeError,'immutable'):self.lab.sql(statement)
   self.lab.sql('BEGIN;ALTER TABLE evlab.authorization_catalogs DISABLE TRIGGER immutable_authorization_catalog;'+statement+'ALTER TABLE evlab.authorization_catalogs ENABLE TRIGGER immutable_authorization_catalog;COMMIT;');self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api();result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['gate']),('InfrastructureError','AUTHORIZATION_CHANGED','Blocked'));self.assertEqual(self.frames(run),[])
  finally:self.lab.sql("BEGIN;ALTER TABLE evlab.authorization_catalogs DISABLE TRIGGER immutable_authorization_catalog;UPDATE evlab.authorization_catalogs SET definition='"+encoded+"'::jsonb WHERE revision_id='"+row['revisionId']+"';ALTER TABLE evlab.authorization_catalogs ENABLE TRIGGER immutable_authorization_catalog;COMMIT;");self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def test_16_maximum_aliases_and_bounded_query_keep_an_exact_total(self):
  body=catalog_body();body['entries']=[{'alias':'LAB_MEMBER_'+str(i),'status':'Accepted','concurrency':'single-active'} for i in range(64)];self.assertEqual(len(self.catalog(body)['definition']['entries']),64)
  prefix='Bounded-'+uuid.uuid4().hex
  for i in range(201):self.catalog({**catalog_body(),'name':prefix+'-'+str(i)})
  page=self.call('GET',self.base+'/authorization-catalogs?q='+prefix);self.assertEqual((page['matchedCount'],page['returnedCount'],page['truncated']),(201,200,True));self.assertEqual(len({r['revisionId'] for r in page['items']}),200)
 def test_17_recorded_reset_metadata_is_immutable_and_cannot_silently_change_a_passing_observation(self):
  row=self.catalog();suite=self.suite([{'kind':'connect'},{'kind':'authorize'},{'kind':'test-cache-reset'},{'kind':'heartbeat'}]);run=self.finished(self.admitted(row,suite));before=self.call('GET',self.base+'/runs/'+run['id']+'/authorization');self.assertEqual(before['integrity'],'Complete')
  for change in ['before_count=64','revision=32',"logical_at='2099-01-01T00:00:00.000Z'",'recorded_at=clock_timestamp()',"source_fingerprint=repeat('0',64)"]:
   with self.assertRaisesRegex(RuntimeError,'immutable'):self.lab.sql("UPDATE evlab.authorization_fixture_operations SET "+change+" WHERE run_id='"+run['id']+"';")
  self.assertEqual(self.call('GET',self.base+'/runs/'+run['id']+'/authorization'),before);self.assertEqual(self.call('GET',self.base+'/runs/'+run['id']+'/report')['gate'],'Passed');self.assertEqual(next(r for r in self.call('GET',self.base+'/runs')['items'] if r['id']==run['id'])['gate'],'Passed')

if __name__=='__main__':unittest.main(verbosity=2)
