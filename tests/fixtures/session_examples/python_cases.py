from pathlib import Path
import importlib.util,json,sys,unittest
ROOT=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('evcharginglab',ROOT/'packages/clients/python/evcharginglab/__init__.py',submodule_search_locations=[str(ROOT/'packages/clients/python/evcharginglab')]);sdk=importlib.util.module_from_spec(spec);sys.modules[spec.name]=sdk;spec.loader.exec_module(sdk)
spec=importlib.util.spec_from_file_location('public_session_example',ROOT/'packages/clients/examples/session_history.py');example=importlib.util.module_from_spec(spec);spec.loader.exec_module(example)
COMMON={'revision':'local-session-history@1','scope':{'workspaceId':'owned','environmentId':'local'},'source':'Simulated','physicalSessions':False}
def summary(id):return{'id':id,'runId':'run-one','stationId':'station-one','state':'Stop acknowledged','runState':'Passed','source':'Simulated','energyWh':None,'captureIntegrity':'Incomplete'}
def page(id='run-one.1',cursor=None):return{**COMMON,'query':{'runId':'run-one','runState':'Passed','transactionState':'Stop acknowledged','limit':25},'items':[summary(id)],'nextCursor':cursor,'matchedCount':2,'returnedCount':1,'denominator':{'matched':2,'loaded':1}}
def detail(id):return{**COMMON,'id':id,'summary':summary(id),'measurements':{'points':[{'powerW':None,'energyStatus':'Gap'}]},'range':{'from':'2026-12-28T00:00:00.000Z','to':None,'returnedPoints':1}}
class Response:
 def __init__(self,v,status=200):self.body=json.dumps(v).encode();self.status=status
 def __enter__(self):return self
 def __exit__(self,*_):pass
 def read(self,n):return self.body[:n]
class Examples(unittest.TestCase):
 def client(self,reply):
  c=sdk.Client(base_url='http://127.0.0.1:1',token='synthetic-fixture-only',workspace_id='owned',environment_id='local');self.paths=[]
  class Opener:
   def open(inner,req,timeout):self.paths.append(req.full_url);return reply(req.full_url)
  c.opener=Opener();return c
 def test_01_filtered_page_detail_preserves_range_and_null_gap(self):
  def reply(path):
   if '/session-history?'in path:return Response(page('run-one.2')if'cursor='in path else page(cursor='original'))
   return Response(detail(path.split('?')[0].split('/')[-1]))
  rows=list(example.inspect_sessions(self.client(reply),'run-one',from_capture='2026-12-28T00:00:00Z'));self.assertEqual(len(rows),2);self.assertIsNone(rows[0]['measurements']['points'][0]['powerW']);self.assertIn('cursor=original',self.paths[2]);self.assertIn('runState=Passed',self.paths[0]);self.assertIn('transactionState=Stop+acknowledged',self.paths[0]);self.assertIn('from=',self.paths[1])
 def test_02_revocation_stops_next_page_after_one_original_detail(self):
  def reply(path):return Response({'error':{'code':'ACCESS_DENIED'}},403)if'cursor='in path else Response(page(cursor='next')if'/session-history?'in path else detail('run-one.1'))
  iterator=example.inspect_sessions(self.client(reply),'run-one',from_capture='2026-12-28T00:00:00Z');self.assertEqual(next(iterator)['id'],'run-one.1')
  with self.assertRaises(sdk.LabError)as caught:next(iterator)
  self.assertEqual((caught.exception.status,caught.exception.code),(403,'ACCESS_DENIED'));self.assertEqual(len(self.paths),3)
 def test_03_expiry_stale_bound_errors_are_not_empty(self):
  for status,code in[(401,'UNAUTHENTICATED'),(410,'EVIDENCE_EXPIRED'),(400,'VALIDATION_FAILED'),(503,'EVIDENCE_LIMIT')]:
   with self.assertRaises(sdk.LabError)as caught:next(example.inspect_sessions(self.client(lambda _:Response({'error':{'code':code}},status)),'run-one'))
   self.assertEqual(caught.exception.code,code);self.assertEqual(len(self.paths),1)
 def test_04_empty_returns_no_details_or_report(self):
  c=self.client(lambda _:Response({**page(),'items':[],'matchedCount':0,'returnedCount':0,'denominator':{'matched':0,'loaded':0}}));self.assertEqual(list(example.inspect_sessions(c,'run-one')),[]);self.assertIsNone(example.inspect_run(c,'run-one'));self.assertEqual(len(self.paths),2)
 def test_05_optional_report_is_one_separate_export_not_passed(self):
  c=self.client(lambda p:Response({'schemaVersion':1,'redacted':True,'run':{'id':'run-one'},'gate':'Blocked','evidenceComplete':False,'manifest':{'revision':'local-evidence-manifest@1','kind':'Export','runId':'run-one','scope':COMMON['scope'],'gate':'Blocked','evidenceComplete':False}})if'/report?'in p else Response(page()));file=example.inspect_run(c,'run-one');self.assertEqual(file.gate,'Blocked');self.assertEqual(len(self.paths),2)
 def test_06_report_denial_does_not_become_no_match(self):
  c=self.client(lambda p:Response({'error':{'code':'ACCESS_DENIED'}},403)if'/report?'in p else Response(page()))
  with self.assertRaises(sdk.LabError):example.inspect_run(c,'run-one')
 def test_07_wrong_detail_scope_never_yielded(self):
  c=self.client(lambda p:Response(page())if'/session-history?'in p else Response({**detail('run-one.1'),'scope':{'workspaceId':'foreign','environmentId':'local'}}))
  with self.assertRaises(sdk.LabError)as caught:next(example.inspect_sessions(c,'run-one',from_capture='2026-12-28T00:00:00Z'))
  self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
 def test_08_public_snippets_are_exact_checked_in_examples(self):
  sys.path.insert(0,str(ROOT/'scripts'));from website_content import session_history_guide
  from html import escape
  rendered=session_history_guide()
  for name in['session_history.py','session_history.ts']:self.assertIn(escape((ROOT/'packages/clients/examples'/name).read_text()),rendered)
  self.assertIn('sessionhistory.get',rendered);self.assertIn('Errors stop traversal',rendered);self.assertIn('sessionhistory.export',rendered);self.assertIn('separate current export entitlement',rendered);self.assertIn('explicit from/to UTC capture boundaries',rendered)
 def test_09_measurement_example_exports_one_original_range_and_keeps_partial_null_bytes(self):
  value=detail('run-one.1');value['measurements'].update(revision='local-session-measurements@1',units={'energy':'Wh','power':'W'},truncated=True);value['range'].update(to='2026-12-28T00:01:00.000Z',availablePoints=2048)
  response=Response(value);c=self.client(lambda path:response)
  artifact=example.export_measurements(c,'run-one.1',from_capture='2026-12-28T00:00:00Z',to_capture='2026-12-28T00:01:00Z')
  self.assertEqual(artifact.data,response.body);self.assertIsNone(json.loads(artifact.data)['measurements']['points'][0]['powerW']);self.assertTrue(artifact.truncated);self.assertEqual((artifact.returned_points,artifact.available_points),(1,2048));self.assertEqual((artifact.from_capture,artifact.to_capture),('2026-12-28T00:00:00.000Z','2026-12-28T00:01:00.000Z'))
  self.assertEqual(len(self.paths),1);self.assertIn('/session-history/run-one.1/export?',self.paths[0]);self.assertIn('from=2026-12-28T00%3A00%3A00Z',self.paths[0]);self.assertIn('to=2026-12-28T00%3A01%3A00Z',self.paths[0])
 def test_10_export_rejection_preserves_error_without_detail_or_report_fallback(self):
  for status,code in[(403,'ACCESS_DENIED'),(410,'EVIDENCE_EXPIRED'),(503,'EVIDENCE_LIMIT')]:
   c=self.client(lambda _:Response({'error':{'code':code,'requestId':'original-export','retryable':True}},status))
   with self.assertRaises(sdk.LabError)as caught:example.export_measurements(c,'run-one.1',from_capture='2026-12-28T00:00:00Z',to_capture='2026-12-28T00:01:00Z')
   self.assertEqual((caught.exception.code,caught.exception.status,caught.exception.request_id),(code,status,'original-export'));self.assertTrue(caught.exception.retryable);self.assertEqual(len(self.paths),1);self.assertIn('/session-history/run-one.1/export?',self.paths[0])
 def test_11_export_wrong_range_is_not_an_empty_or_fallback_artifact(self):
  value=detail('run-one.1');value['range'].update(to='2026-12-28T00:02:00.000Z');c=self.client(lambda _:Response(value))
  with self.assertRaises(sdk.LabError)as caught:example.export_measurements(c,'run-one.1',from_capture='2026-12-28T00:00:00Z',to_capture='2026-12-28T00:01:00Z')
  self.assertEqual(caught.exception.code,'INVALID_RESPONSE');self.assertEqual(len(self.paths),1)
 def test_12_export_transport_uncertainty_keeps_original_exception_and_no_retry(self):
  failure=OSError('Controlled transport failure')
  def reply(path):raise failure
  c=self.client(reply)
  with self.assertRaises(OSError)as caught:example.export_measurements(c,'run-one.1',from_capture='2026-12-28T00:00:00Z',to_capture='2026-12-28T00:01:00Z')
  self.assertIs(caught.exception,failure);self.assertEqual(len(self.paths),1);self.assertIn('/session-history/run-one.1/export?',self.paths[0])
if __name__=='__main__':unittest.main(verbosity=2)
