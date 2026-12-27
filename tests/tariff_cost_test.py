"""Actual native/PG original test prices and retained endpoint cost evidence."""
from concurrent.futures import ThreadPoolExecutor
from fractions import Fraction
import json,sys,time,unittest,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

def tariff_body(parts=None,tax=1800):
 return {'format':'local-test-tariff@1','name':'Original owned tariff','description':'Authored local price; never billing','store':'StationTest','protocol':'OCPP 1.6J','currency':'INR','validFrom':'2020-01-01T00:00:00.000Z','validUntil':None,'components':parts or [{'kind':'Energy','rate':'8.50'},{'kind':'ElapsedTime','rate':'60'},{'kind':'Flat','rate':'1'}],'tax':{'mode':'Exclusive','basisPoints':tax},'calculationRevision':'local-test-cost@1'}
class TariffCost(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
  status,_,cls.model=cls.lab.request('POST',cls.base+'/models',{'name':'Owned explicit cost topology','kind':'AC','maxPowerKw':7.4,'connectorType':'Type2'},key=uuid.uuid4().hex);assert status==201
 def call(self,method,path,body=None,status=200,identity='engineer',key=None):
  actual,headers,value=self.lab.request(method,path,body,key=key or uuid.uuid4().hex,identity=identity);self.assertEqual(actual,status,value);return value
 def tariff(self,body=None,key=None):return self.call('POST',self.base+'/test-tariffs',body or tariff_body(),201,key=key)
 def station(self,legacy=False):return self.call('POST',self.base+'/stations',{'identity':'COST-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1' if legacy else self.model['revisionId'],'targetRevisionId':'internal-reference@1'},201)
 def association(self,tariff=None,station=None,**overrides):
  tariff=tariff or self.tariff();station=station or self.station();body={'format':'local-test-tariff-association@1','name':'Owned connector association','description':'Explicit immutable fixture','store':'StationTest','protocol':'OCPP 1.6J','stationId':station['id'],'expectedStationRevision':station['revision'],'evseId':1,'connectorId':1,'tariffRevisionId':tariff['revisionId'],'validFrom':tariff['definition']['validFrom'],'validUntil':tariff['definition']['validUntil'],**overrides};return self.call('POST',self.base+'/test-tariff-associations',body,201)
 def executed(self,station=None,definition=None):
  station=station or self.station();suite=self.call('POST',self.base+'/suites',definition,201)['revisionId'] if definition else 'local-charge@1';run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite,'seed':0},202)
  until=time.monotonic()+12
  while time.monotonic()<until:
   result=self.call('GET',self.base+'/runs/'+run['id'])
   if result['state'] not in ['Queued','Running']:break
   time.sleep(.03)
  self.assertNotIn(result['state'],['Queued','Running']);sessions=self.call('GET',self.base+'/session-history?runId='+run['id'])['items'];self.assertTrue(sessions);return result,sessions[0]
 def preview(self,session,association,status=200):return self.call('POST',self.base+'/session-history/'+session['id']+'/cost-preview',{'associationRevisionId':association['revisionId'] if association else None},status)
 def seal(self,session,preview,key=None,status=201):return self.call('POST',self.base+'/session-history/'+session['id']+'/cost-estimates',{'associationRevisionId':preview['association']['revisionId'],'expectedEvidenceFingerprint':preview['evidenceFingerprint']},status,key=key)
 def fixture(self,body=None,definition=None):
  t=self.tariff(body);s=self.station();a=self.association(t,s);r,session=self.executed(s,definition);return t,s,a,r,session
 def test_01_authored_exact_examples_validate_without_persistence_or_dispatch(self):
  before=self.lab.sql('SELECT json_build_array((SELECT count(*) FROM evlab.test_tariffs),(SELECT count(*) FROM evlab.runs),(SELECT count(*) FROM evlab.frames));')
  body=tariff_body();valid=self.call('POST',self.base+'/test-tariffs/validate',body);self.assertEqual(valid['definition']['components'][0]['rate'],'8.5');self.assertFalse(valid['persisted']);self.assertFalse(valid['dispatched'])
  fixtures=[(body,{'energyWh':'1500','elapsedMs':'90000'},'18.00'),(tariff_body([{'kind':'Energy','rate':'0.05'},{'kind':'Flat','rate':'0.005'}],0),{'energyWh':'100'},'0.02'),(tariff_body([{'kind':'Energy','rate':'100'}],0),{'energyWh':'0.1'},'0.01'),(tariff_body([{'kind':'ElapsedTime','rate':'1'}],0),{'elapsedMs':'1800000'},'0.50'),(tariff_body([{'kind':'Energy','rate':'0'}],0),{'energyWh':'0'},'0.00'),(tariff_body([{'kind':'ElapsedTime','rate':'1'}],0),{'elapsedMs':'1'},'0.00')]
  for definition,quantities,total in fixtures:
   p=self.call('POST',self.base+'/test-tariffs/preview',{'definition':definition,'quantities':quantities});self.assertEqual((p['source'],p['breakdown']['total']),('AuthoredPreview',total));self.assertFalse(p['persisted'])
  self.assertEqual(self.lab.sql('SELECT json_build_array((SELECT count(*) FROM evlab.test_tariffs),(SELECT count(*) FROM evlab.runs),(SELECT count(*) FROM evlab.frames));'),before)
 def test_02_strict_decimal_types_precision_fields_and_rule_boundaries_have_no_effect(self):
  body=tariff_body();invalid=[{**body,'currency':'GBP'},{**body,'currency':['INR']},{**body,'partyId':'unapproved'},{**body,'store':'RoamingTest'},{**body,'validUntil':body['validFrom']},{**body,'validFrom':'2026-02-30T00:00:00.000Z'},{**body,'components':body['components']*2},{**body,'tax':{'mode':'Inclusive','basisPoints':18}},{**body,'tax':{'mode':'Exclusive','basisPoints':'18'}}]
  for rate in [1,None,{},['1'],'-1','+1','1e2','1,00',' 1','01','0.0000001','1000000','Infinity','1.0000000']:invalid.append({**body,'components':[{'kind':'Energy','rate':rate}]})
  for value in invalid:self.call('POST',self.base+'/test-tariffs/validate',value,400);self.call('POST',self.base+'/test-tariffs',value,400)
 def test_03_concurrent_receipts_current_parent_retirement_and_immutable_definitions(self):
  key=uuid.uuid4().hex
  with ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(lambda _:self.tariff(key=key),range(4)))
  self.assertEqual(len({r['revisionId'] for r in rows}),1);first=rows[0];second=self.call('POST',self.base+'/test-tariffs/'+first['revisionId']+'/revisions',{**tariff_body(),'name':'Revised owned tariff'},201);self.assertEqual(second['revision'],2);self.assertEqual(self.tariff(key=key),first);self.call('POST',self.base+'/test-tariffs/'+first['revisionId']+'/revisions',tariff_body(),409)
  with self.assertRaisesRegex(RuntimeError,'immutable'):self.lab.sql("UPDATE evlab.test_tariffs SET definition=jsonb_set(definition,'{currency}','\"USD\"') WHERE revision_id='"+first['revisionId']+"';")
  retired=self.call('POST',self.base+'/test-tariffs/'+first['revisionId']+'/retire',{'expectedAvailabilityRevision':0});self.assertEqual(retired['availability']['state'],'Retired');self.assertEqual(retired['fingerprint'],first['fingerprint']);self.assertEqual(retired['definition'],first['definition']);self.call('POST',self.base+'/test-tariffs/'+first['revisionId']+'/retire',{'expectedAvailabilityRevision':0},409)
 def test_04_viewer_foreign_and_unavailable_source_counts_do_not_grant_writes(self):
  t=self.tariff();self.call('GET',self.base+'/test-tariffs/'+t['revisionId'],identity='viewer');self.call('POST',self.base+'/test-tariffs',tariff_body(),403,'viewer');self.call('GET','/v1/workspaces/foreign/environments/local/test-tariffs/'+t['revisionId'],status=404)
  for collection in ['test-tariffs','test-tariff-associations']:
   for store in ['ProxyTest','RoamingTest']:
    page=self.call('GET',self.base+'/'+collection+'?store='+store);self.assertEqual(page['source']['status'],'NotImplemented');self.assertIsNone(page['matchedCount']);self.assertEqual(page['items'],[])
  self.call('GET',self.base+'/test-tariffs?q=a&q=b',status=400)
 def test_05_connector_revision_and_party_association_guards_are_explicit(self):
  t=self.tariff();s=self.station();a=self.association(t,s);body=a['definition']
  for change in [{'evseId':2},{'connectorId':0},{'expectedStationRevision':s['revision']+1},{'partyId':'invented'}]:self.call('POST',self.base+'/test-tariff-associations',{**body,**change},409 if 'expectedStationRevision' in change else 400)
  self.assertEqual(a['partyContext'],{'kind':'WorkspaceTest','workspaceId':'pilot','environmentId':'local'})
 def test_06_competing_heads_overlap_atomically_and_adjacent_intervals_are_allowed(self):
  t=self.tariff();s=self.station();one=self.association(t,s,validUntil='2027-01-01T00:00:00.000Z');other=self.station();body={**one['definition'],'name':'Competing association','stationId':other['id'],'expectedStationRevision':other['revision']}
  with ThreadPoolExecutor(max_workers=2) as pool:rows=list(pool.map(lambda _:self.lab.request('POST',self.base+'/test-tariff-associations',body,key=uuid.uuid4().hex)[0],range(2)))
  self.assertEqual(sorted(rows),[201,409]);two=self.association(t,s,validFrom='2027-01-01T00:00:00.000Z');self.assertNotEqual(one['familyId'],two['familyId']);self.call('POST',self.base+'/test-tariff-associations/'+one['revisionId']+'/revisions',{**one['definition'],'validUntil':'2028-01-01T00:00:00.000Z'},409)
 def test_07_real_native_endpoint_cost_has_exact_math_stable_fingerprint_and_original_seal(self):
  t,s,a,r,session=self.fixture();p=self.preview(session,a);self.assertEqual((p['state'],p['basis']['originalBinding']['state']),('Known','Known'));self.assertEqual(p['basis']['energyWh'],'123');self.assertEqual(p,self.preview(session,a));self.assertIsNone(p['basis']['originalBinding']['historicalStationRevision']);self.assertEqual(p['basis']['clock'],'ElapsedCaptureTime')
  self.assertEqual(p['breakdown']['components'][0]['amount'],'1.05');self.assertNotIn('transactionId',json.dumps(p));self.assertNotIn('messageId',json.dumps(p));key=uuid.uuid4().hex;estimate=self.seal(session,p,key);self.assertEqual(self.seal(session,p,key),estimate);self.assertEqual(self.call('GET',self.base+'/session-cost-estimates/'+estimate['id']),estimate);self.assertEqual(self.call('GET',self.base+'/session-cost-estimates/'+estimate['id']+'/export'),estimate);self.assertEqual(self.call('GET',self.base+'/session-history/'+session['id'])['measurements']['pricing']['state'],'Unavailable')
  subtotal=0
  for line in p['breakdown']['components']:
   exact=Fraction(int(line['numerator']),int(line['denominator']));q,rem=divmod(exact.numerator,exact.denominator);self.assertEqual(int(line['amountMinor']),q+(2*rem>=exact.denominator));subtotal+=int(line['amountMinor'])
  self.assertEqual(int(p['breakdown']['subtotalMinor']),subtotal);self.assertEqual(self.call('GET',self.base+'/runs/'+r['id'])['gate'],'Passed')
 def test_08_no_association_is_unknown_and_real_explicit_zero_is_known(self):
  s=self.station();r,session=self.executed(s);p=self.preview(session,None);self.assertEqual(p['state'],'Unknown');self.assertIn('NO_ASSOCIATION',p['reasonCodes']);self.assertIsNone(p['breakdown'])
  definition={'name':'Owned zero endpoint workflow','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start','value':0},{'kind':'local-stop'}]};t,s,a,r,session=self.fixture(tariff_body([{'kind':'Energy','rate':'0'}],0),definition);p=self.preview(session,a);self.assertEqual((p['state'],p['basis']['energyWh'],p['breakdown']['total']),('Known','0','0.00'))
 def test_09_legacy_binding_does_not_infer_missing_original_topology_or_station_revision(self):
  t=self.tariff();s=self.station(True);a=self.association(t,s);r,session=self.executed(s);p=self.preview(session,a);self.assertEqual(p['state'],'Unknown');self.assertIn('LEGACY_PROVENANCE',p['reasonCodes']);self.assertIsNone(p['basis']['originalBinding']['historicalStationRevision']);self.assertIsNone(p['breakdown'])
 def test_10_unrelated_failed_assertion_does_not_erase_qualified_endpoint_quantities(self):
  definition={'name':'Owned known quantity but failed comparison','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':123},{'kind':'assert-energy','value':124},{'kind':'local-stop'}]};t,s,a,r,session=self.fixture(definition=definition);self.assertEqual(r['gate'],'Blocked');p=self.preview(session,a);self.assertEqual(p['state'],'Known');self.assertEqual(p['basis']['recordedGate'],'Blocked');self.assertEqual(p['basis']['energyWh'],'123');self.seal(session,p);self.assertEqual(self.call('GET',self.base+'/runs/'+r['id'])['gate'],'Blocked')
 def test_11_missing_stop_response_never_uses_the_last_meter_as_a_final_cost(self):
  t,s,a,r,session=self.fixture();before=self.preview(session,a);stop=session['stopResponseSequence'];self.lab.sql("UPDATE evlab.run_checks SET frame_sequence=NULL WHERE run_id='"+r['id']+"' AND frame_sequence="+stop+";DELETE FROM evlab.frames WHERE run_id='"+r['id']+"' AND sequence="+stop+';');p=self.preview(session,a);self.assertEqual(p['state'],'Unknown');self.assertIsNone(p['breakdown']);self.assertIsNone(p['basis']['energyWh']);self.assertIn('SOURCE_INCOMPLETE',p['reasonCodes']);self.seal(session,before,status=409);self.assertEqual(self.call('GET',self.base+'/session-history/'+session['id']+'/cost-estimates')['matchedCount'],0)
 def test_12_evidence_changed_after_review_requires_a_fresh_preview_before_sealing(self):
  t,s,a,r,session=self.fixture();before=self.preview(session,a);self.lab.sql("UPDATE evlab.frames SET captured_at=captured_at+INTERVAL '1 millisecond' WHERE run_id='"+r['id']+"' AND sequence="+session['startRequestSequence']+';');after=self.preview(session,a);self.assertEqual(after['state'],'Known');self.assertNotEqual(after['evidenceFingerprint'],before['evidenceFingerprint']);self.seal(session,before,status=409);self.seal(session,after)
 def test_13_current_station_revision_changes_block_new_cost_but_keep_historical_seal(self):
  t,s,a,r,session=self.fixture();p=self.preview(session,a);saved=self.seal(session,p);self.lab.sql("UPDATE evlab.stations SET revision=revision+1 WHERE id='"+s['id']+"';");new=self.preview(session,a);self.assertEqual(new['state'],'Unknown');self.assertIn('ASSOCIATION_INELIGIBLE',new['reasonCodes']);self.assertEqual(self.call('GET',self.base+'/session-cost-estimates/'+saved['id']),saved)
 def test_14_retirement_and_new_tariff_revisions_never_reprice_prior_estimates(self):
  t,s,a,r,session=self.fixture();p=self.preview(session,a);saved=self.seal(session,p);next=self.call('POST',self.base+'/test-tariffs/'+t['revisionId']+'/revisions',{**tariff_body(),'components':[{'kind':'Flat','rate':'999'}]},201);current=self.preview(session,a);self.assertEqual((current['state'],current['breakdown'],current['evidenceFingerprint']),(p['state'],p['breakdown'],p['evidenceFingerprint']));self.assertNotEqual(next['revisionId'],t['revisionId']);self.call('POST',self.base+'/test-tariffs/'+t['revisionId']+'/retire',{'expectedAvailabilityRevision':0});self.assertEqual(self.preview(session,a)['state'],'Unknown');self.assertEqual(self.call('GET',self.base+'/session-cost-estimates/'+saved['id']),saved)
 def test_15_expiry_denies_all_derived_surfaces_and_actual_worker_purges_payload_only(self):
  t,s,a,r,session=self.fixture();p=self.preview(session,a);key=uuid.uuid4().hex;saved=self.seal(session,p,key);receipt=json.loads(self.lab.sql("SELECT result FROM evlab.idempotency WHERE operation='sessioncost.create' AND key='"+key+"';"));self.assertEqual(receipt,{'id':saved['id']});self.lab.sql("UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE id='"+r['id']+"';")
  self.preview(session,a,410);self.seal(session,p,key,status=410)
  for path in ['/session-cost-estimates/'+saved['id'],'/session-cost-estimates/'+saved['id']+'/export','/session-history/'+session['id']+'/cost-estimates']:self.call('GET',self.base+path,status=410)
  try:
   self.lab.stop_api();self.lab.retention_enabled=True;self.lab.start_api();until=time.monotonic()+8
   while time.monotonic()<until:
    remaining=self.lab.sql("SELECT count(*) FROM evlab.test_session_cost_payloads WHERE id='"+saved['id']+"';")
    if remaining=='0':break
    time.sleep(.04)
   self.assertEqual(remaining,'0');self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.test_session_cost_estimates WHERE id='"+saved['id']+"';"),'1');self.assertEqual(json.loads(self.lab.sql("SELECT result FROM evlab.idempotency WHERE operation='sessioncost.create' AND key='"+key+"';")),{'id':saved['id']})
  finally:self.lab.stop_api();self.lab.retention_enabled=False;self.lab.start_api()
 def test_16_chart_range_and_unknown_fields_do_not_change_complete_session_pricing(self):
  t,s,a,r,session=self.fixture();p=self.preview(session,a);self.call('POST',self.base+'/session-history/'+session['id']+'/cost-preview?from=2020-01-01T00:00:00Z',{'associationRevisionId':a['revisionId']},400);self.call('POST',self.base+'/session-history/'+session['id']+'/cost-preview',{'associationRevisionId':a['revisionId'],'energyWh':'9999'},400);self.call('GET',self.base+'/session-history/'+session['id']+'?from=2099-01-01T00:00:00Z');self.assertEqual(self.preview(session,a),p)
 def test_17_viewer_cannot_seal_or_export_without_entitlement_and_foreign_reads_are_hidden(self):
  t,s,a,r,session=self.fixture();p=self.call('POST',self.base+'/session-history/'+session['id']+'/cost-preview',{'associationRevisionId':a['revisionId']},identity='viewer');self.assertEqual(p['state'],'Known');self.call('POST',self.base+'/session-history/'+session['id']+'/cost-estimates',{'associationRevisionId':a['revisionId'],'expectedEvidenceFingerprint':p['evidenceFingerprint']},403,'viewer');saved=self.seal(session,p);self.call('GET',self.base+'/session-cost-estimates/'+saved['id'],identity='viewer');self.call('GET',self.base+'/session-cost-estimates/'+saved['id']+'/export',status=403,identity='viewer');self.call('GET','/v1/workspaces/foreign/environments/local/session-cost-estimates/'+saved['id'],status=404)
 def test_18_estimate_payload_and_metadata_are_immutable_and_missing_payload_is_unavailable(self):
  t,s,a,r,session=self.fixture();saved=self.seal(session,self.preview(session,a))
  for statement in ["UPDATE evlab.test_session_cost_payloads SET observation=jsonb_set(observation,'{breakdown,total}','\"0.00\"')", "UPDATE evlab.test_session_cost_estimates SET evidence_fingerprint=repeat('0',64)"]:
   with self.assertRaisesRegex(RuntimeError,'immutable'):self.lab.sql(statement+" WHERE id='"+saved['id']+"';")
  self.lab.sql("DELETE FROM evlab.test_session_cost_payloads WHERE id='"+saved['id']+"';");self.call('GET',self.base+'/session-cost-estimates/'+saved['id'],status=503);self.assertEqual(self.call('GET',self.base+'/session-history/'+session['id']+'/cost-estimates')['items'][0]['payloadState'],'Unavailable')
 def test_19_restart_replays_original_saved_estimate_without_new_quantity_or_tariff_selection(self):
  t,s,a,r,session=self.fixture();p=self.preview(session,a);key=uuid.uuid4().hex;saved=self.seal(session,p,key);self.lab.stop_api();self.lab.start_api();self.assertEqual(self.seal(session,p,key),saved);self.assertEqual(self.call('GET',self.base+'/session-history/'+session['id']+'/cost-estimates')['matchedCount'],1)
 def test_20_source_clock_disorder_can_leave_a_partial_energy_component_without_total(self):
  t,s,a,r,session=self.fixture();self.lab.sql("UPDATE evlab.frames SET captured_at=(SELECT captured_at+INTERVAL '1 millisecond' FROM evlab.frames WHERE run_id='"+r['id']+"' AND sequence="+session['stopRequestSequence']+") WHERE run_id='"+r['id']+"' AND sequence="+session['startResponseSequence']+';');p=self.preview(session,a);self.assertEqual(p['state'],'Unknown');self.assertEqual(p['basis']['energyWh'],'123');self.assertIsNone(p['basis']['elapsedMs']);self.assertEqual(next(c for c in p['components'] if c['kind']=='Energy')['state'],'Known');self.assertEqual(next(c for c in p['components'] if c['kind']=='ElapsedTime')['state'],'Unknown');self.assertIsNone(p['breakdown'])
 def test_21_unconfirmed_start_reply_never_creates_a_flat_or_energy_price(self):
  definition={'name':'Owned start error evidence','formatRevision':'local-suite@2','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start','expectError':'InternalError'}],'reference':{'rules':[{'action':'StartTransaction','onCall':1,'errorCode':'InternalError'}]}};t,s,a,r,session=self.fixture(definition=definition);p=self.preview(session,a);self.assertEqual(p['state'],'Unknown');self.assertIn('START_NOT_ACCEPTED',p['reasonCodes']);self.assertIsNone(p['breakdown']);self.assertTrue(all(c['state']!='Known' for c in p['components']))
 def test_22_wrong_transaction_stop_is_not_the_selected_attempt_endpoint(self):
  t,s,a,r,session=self.fixture();self.lab.sql("UPDATE evlab.frames SET wire=jsonb_set(wire,'{3,transactionId}',to_jsonb((wire#>>'{3,transactionId}')::bigint+1)) WHERE run_id='"+r['id']+"' AND sequence="+session['stopRequestSequence']+';');p=self.preview(session,a);self.assertEqual(p['state'],'Unknown');self.assertIn('STOP_NOT_ACKNOWLEDGED',p['reasonCodes']);self.assertIsNone(p['basis']['energyWh']);self.assertIsNone(p['breakdown'])
 def test_23_capture_projection_bound_is_a_native_service_error_without_truncated_cost(self):
  t,s,a,r,session=self.fixture();self.lab.sql("INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,redaction_revision,captured_at) SELECT 'pilot','local','"+r['id']+"','"+str(uuid.uuid4())+"','out','Heartbeat','[2,\"owned-bound\",\"Heartbeat\",{}]'::jsonb,true,'local-redaction@2',clock_timestamp() FROM generate_series(1,4097);");self.preview(session,a,503);self.assertEqual(self.call('GET',self.base+'/session-history/'+session['id']+'/cost-estimates')['matchedCount'],0)

if __name__=='__main__':unittest.main(verbosity=2)
