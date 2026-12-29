from pathlib import Path
import importlib.util,json,sys,unittest
ROOT=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('typed_sessions_sdk',ROOT/'packages/clients/python/evcharginglab/__init__.py',submodule_search_locations=[str(ROOT/'packages/clients/python/evcharginglab')]);sdk=importlib.util.module_from_spec(spec);sys.modules[spec.name]=sdk;spec.loader.exec_module(sdk)
ID='run-one.1'
def page(cursor=None):return{'revision':'local-session-history@1','scope':{'workspaceId':'owned','environmentId':'local'},'source':'Simulated','physicalSessions':False,'query':{'transactionState':'Start unconfirmed','runState':'Failed','limit':1},'items':[{'id':ID,'source':'Simulated','state':'Start unconfirmed','runState':'Failed','energyWh':None,'captureIntegrity':'Incomplete'}],'nextCursor':cursor,'matchedCount':2,'returnedCount':1,'denominator':{'matched':2,'loaded':1}}
class Response:
 def __init__(self,value,status=200):self.body=json.dumps(value).encode();self.status=status
 def __enter__(self):return self
 def __exit__(self,*args):pass
 def read(self,n):return self.body[:n]
class TypedSessions(unittest.TestCase):
 def client(self,reply):
  c=sdk.Client(base_url='http://127.0.0.1:1',workspace_id='owned',environment_id='local',token='synthetic-fixture-only');self.calls=[]
  class Opener:
   def open(inner,req,timeout):self.calls.append(req.full_url);return reply(req)
  c.opener=Opener();return c
 def test_01_page_filters_are_copied_and_null_energy_preserved(self):
  values=iter([page('next'),page()]);c=self.client(lambda _:Response(next(values)));q={'transactionState':'Start unconfirmed','runState':'Failed','limit':1};iterator=c.session_history.pages(q);q['limit']=2;first=next(iterator);first['nextCursor']='caller-edited';rows=[first,*iterator];self.assertEqual(len(rows),2);self.assertIsNone(rows[0]['items'][0]['energyWh']);self.assertTrue(all('limit=1'in p for p in self.calls));self.assertIn('cursor=next',self.calls[1])
 def test_02_detail_exact_identity_range_and_gap(self):
  c=self.client(lambda _:Response({**page(),'id':ID,'summary':page()['items'][0],'measurements':{'points':[{'powerW':None,'energyStatus':'Gap'}]},'range':{'from':'2026-12-28T00:00:00.000Z','to':None,'returnedPoints':1}}));value=c.session_history.get(ID,{'from':'2026-12-28T00:00:00Z'});self.assertIsNone(value['measurements']['points'][0]['powerW']);self.assertIn('/session-history/'+ID+'?from=',self.calls[0])
 def test_03_authority_expiry_bound_stale_errors_not_empty(self):
  for status,code in[(403,'ACCESS_DENIED'),(410,'EVIDENCE_EXPIRED'),(503,'EVIDENCE_LIMIT'),(400,'VALIDATION_FAILED')]:
   c=self.client(lambda _:Response({'error':{'code':code,'requestId':'original'}},status))
   with self.assertRaises(sdk.LabError)as caught:next(c.session_history.pages())
   self.assertEqual((caught.exception.code,caught.exception.status),(code,status));self.assertEqual(len(self.calls),1)
 def test_04_wrong_scope_filter_counts_and_missing_cursor_refuse(self):
  for mutation in[lambda p:p['scope'].update(workspaceId='foreign'),lambda p:p['query'].update(transactionState='Stop failed'),lambda p:p.update(returnedCount=0),lambda p:p.pop('nextCursor')]:
   p=page();mutation(p);c=self.client(lambda _:Response(p))
   with self.assertRaises(sdk.LabError)as caught:c.session_history.list({'transactionState':'Start unconfirmed'})
   self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
 def test_05_cursor_loop_stops(self):
  c=self.client(lambda _:Response(page('loop')))
  with self.assertRaises(sdk.LabError)as caught:list(c.session_history.pages())
  self.assertEqual(caught.exception.code,'CURSOR_LOOP');self.assertEqual(len(self.calls),2)
 def test_06_changed_scope_does_not_adopt_cursor(self):
  c=self.client(lambda _:Response(page('next')));iterator=c.session_history.pages();next(iterator);c.environment_id='foreign'
  with self.assertRaises(sdk.LabError)as caught:next(iterator)
  self.assertEqual(caught.exception.code,'CLIENT_CONTEXT_CHANGED');self.assertEqual(len(self.calls),1)
 def test_07_invalid_filters_and_range_make_no_request(self):
  c=self.client(lambda _:Response(page()))
  for q in[{'transactionState':'Active'},{'runState':'active'},{'limit':True},{'limit':201}]:
   with self.assertRaises(sdk.LabError):c.session_history.list(q)
  with self.assertRaises(sdk.LabError):c.session_history.get(ID,{'transactionState':'Start failed'})
  self.assertEqual(self.calls,[])
 def test_08_unknown_detail_is_invalid_not_an_empty_measurement(self):
  c=self.client(lambda _:Response({**page(),'id':'wrong','summary':{},'measurements':{},'range':{}}))
  with self.assertRaises(sdk.LabError)as caught:c.session_history.get(ID)
  self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
 def test_09_missing_query_and_null_rows_are_controlled_invalid_response(self):
  for mutate in[lambda p:p.pop('query'),lambda p:p.update(query=None),lambda p:p.update(query=[]),lambda p:p.update(items=[None]),lambda p:p.update(items=['unexpected'])]:
   p=page();mutate(p);c=self.client(lambda _:Response(p))
   with self.assertRaises(sdk.LabError)as caught:c.session_history.list()
   self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
 def test_10_selected_station_and_run_must_match_each_row(self):
  for field in['stationId','runId']:
   p=page();p['query'][field]='selected';p['items'][0][field]='foreign';c=self.client(lambda _:Response(p))
   with self.assertRaises(sdk.LabError)as caught:c.session_history.list({field:'selected'})
   self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
 def test_11_detail_source_and_normalized_both_range_boundaries(self):
  selected={'from':'2026-12-28T00:00:00Z','to':'2026-12-28T00:01:00.1Z'}
  def value():return{**page(),'id':ID,'summary':dict(page()['items'][0]),'measurements':{'points':[]},'range':{'from':'2026-12-28T00:00:00.000Z','to':'2026-12-28T00:01:00.100Z','returnedPoints':0}}
  c=self.client(lambda _:Response(value()));self.assertEqual(c.session_history.get(ID,selected)['range']['returnedPoints'],0)
  for mutate in[lambda p:p['summary'].update(source='Physical'),lambda p:p['summary'].pop('source'),lambda p:p['range'].update({'from':'2026-12-27T00:00:00.000Z'}),lambda p:p['range'].update(to=None),lambda p:p['range'].pop('to')]:
   p=value();mutate(p);c=self.client(lambda _:Response(p))
   with self.assertRaises(sdk.LabError)as caught:c.session_history.get(ID,selected)
   self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
 def test_12_no_selected_range_requires_null_and_empty_identity_is_all(self):
  p=page();p['query'].update(stationId='',runId='');c=self.client(lambda _:Response(p));self.assertEqual(c.session_history.list({'stationId':'','runId':''})['returnedCount'],1)
  c=self.client(lambda _:Response({**page(),'id':ID,'summary':page()['items'][0],'measurements':{'points':[]},'range':{'from':'2026-12-28T00:00:00.000Z','to':None,'returnedPoints':0}}))
  with self.assertRaises(sdk.LabError)as caught:c.session_history.get(ID)
  self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
if __name__=='__main__':unittest.main(verbosity=2)
