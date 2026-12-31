"""Actual Python client and exact JSON report bytes; controlled urllib only."""
from pathlib import Path
import importlib.util,json,sys,unittest
ROOT=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('report_download_sdk',ROOT/'packages/clients/python/evcharginglab/__init__.py',submodule_search_locations=[str(ROOT/'packages/clients/python/evcharginglab')]);sdk=importlib.util.module_from_spec(spec);sys.modules[spec.name]=sdk;spec.loader.exec_module(sdk)
def report():return{'schemaVersion':1,'redacted':True,'run':{'id':'run-one','checks':[]},'gate':'Blocked','evidenceComplete':False,'manifest':{'revision':'local-evidence-manifest@1','kind':'Export','runId':'run-one','scope':{'workspaceId':'owned','environmentId':'local'},'gate':'Blocked','evidenceComplete':False}}
class Response:
 def __init__(self,body,status=200):self.body=body;self.status=status;self.closed=False
 def __enter__(self):return self
 def __exit__(self,*args):self.closed=True
 def read(self,limit):return self.body[:limit]
class PythonDownloads(unittest.TestCase):
 def client(self,body,status=200):
  c=sdk.Client(base_url='http://127.0.0.1:1',token='synthetic-fixture-only',workspace_id='owned',environment_id='local');self.calls=[];self.response=Response(body,status)
  class Opener:
   def open(inner,req,timeout):self.calls.append((req,timeout));return self.response
  c.opener=Opener();return c
 def invalid(self,body):
  c=self.client(body)
  with self.assertRaises(sdk.LabError)as caught:c.download_run_report('run-one')
  self.assertEqual(caught.exception.code,'INVALID_RESPONSE');self.assertTrue(self.response.closed)
 def test_01_exact_utf8_bytes_single_scoped_get_and_blocked_metadata(self):
  body=('  '+json.dumps({**report(),'label':'é…'},ensure_ascii=False)+'\n').encode();c=self.client(body);artifact=c.runs.download_report('run-one');self.assertEqual(artifact.data,body);self.assertEqual((artifact.file_name,artifact.media_type,artifact.gate,artifact.evidence_complete),('run-run-one.json','application/json','Blocked',False));self.assertEqual(len(self.calls),1);self.assertTrue(self.calls[0][0].full_url.endswith('/owned/environments/local/runs/run-one/report?format=json'));self.assertEqual(self.calls[0][0].method,'GET');self.assertEqual(self.calls[0][1],10);self.assertTrue(self.response.closed)
 def test_02_wrong_run_workspace_environment_kind_refuse(self):
  for path,value in[(['run','id'],'foreign'),(['manifest','runId'],'foreign'),(['manifest','scope','workspaceId'],'foreign'),(['manifest','scope','environmentId'],'foreign'),(['manifest','kind'],'Inspection')]:
   body=report();target=body
   for key in path[:-1]:target=target[key]
   target[path[-1]]=value;self.invalid(json.dumps(body).encode())
 def test_03_unsupported_or_inconsistent_metadata_refuse(self):
  for change in[{'schemaVersion':True},{'schemaVersion':2},{'redacted':False},{'gate':'Passed'},{'evidenceComplete':True}]:self.invalid(json.dumps({**report(),**change}).encode())
 def test_04_invalid_utf8_and_json_are_fixed_errors(self):
  for data in[b'\xff',b'<html>Unavailable</html>',b'null']:self.invalid(data)
 def test_05_denial_and_expiry_preserve_structured_api_errors(self):
  for status,code in[(403,'ACCESS_DENIED'),(410,'EVIDENCE_EXPIRED')]:
   c=self.client(json.dumps({'error':{'code':code,'message':'Controlled refusal','requestId':'original-request'}}).encode(),status)
   with self.assertRaises(sdk.LabError)as caught:c.download_run_report('run-one')
   self.assertEqual((caught.exception.status,caught.exception.code,caught.exception.request_id),(status,code,'original-request'));self.assertTrue(self.response.closed)
 def test_06_unchanged_byte_ceiling_rejects_plus_one(self):
  c=self.client(b' '*5242881)
  with self.assertRaises(sdk.LabError)as caught:c.download_run_report('run-one')
  self.assertEqual(caught.exception.code,'RESULT_TOO_LARGE');self.assertTrue(self.response.closed)
 def test_07_invalid_id_makes_no_transport_request(self):
  c=self.client(b'{}')
  for id in['bad/id','run-one\n']:
   with self.assertRaises(sdk.LabError):c.download_run_report(id)
  self.assertEqual(self.calls,[])
 def test_08_original_scope_not_relabelled_by_token_callback_mutation(self):
  c=self.client(json.dumps(report()).encode())
  def token():c.workspace_id='foreign';return'synthetic-fixture-only'
  c.token=token;file=c.download_run_report('run-one');self.assertEqual(file.workspace_id,'owned')
 def test_09_existing_json_and_junit_interfaces_remain_unchanged(self):
  body=report();self.assertEqual(self.client(json.dumps(body).encode()).runs.report('run-one'),body);self.assertEqual(self.client(b'<testsuites/>').runs.report('run-one',format='junit'),'<testsuites/>')
 def test_10_download_record_is_immutable_and_no_file_is_written(self):
  c=self.client(json.dumps(report()).encode());result=c.download_run_report('run-one')
  with self.assertRaises(AttributeError):result.file_name='other'
  self.assertIsInstance(result.data,bytes)
 def test_11_other_resource_download_cannot_accidentally_read_run_report(self):
  c=self.client(json.dumps(report()).encode())
  with self.assertRaises(sdk.LabError)as caught:c.stations.download_report('run-one')
  self.assertEqual(caught.exception.code,'UNKNOWN_OPERATION');self.assertEqual(self.calls,[])
if __name__=='__main__':unittest.main(verbosity=2)
