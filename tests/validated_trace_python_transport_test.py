"""Actual Python serialization/read boundaries with controlled opener; no HTTP or grants."""
import importlib.util,json,sys,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('validated_transport_sdk',ROOT/'packages/clients/python/evcharginglab/__init__.py',submodule_search_locations=[str(ROOT/'packages/clients/python/evcharginglab')])
sdk=importlib.util.module_from_spec(spec);sys.modules[spec.name]=sdk;spec.loader.exec_module(sdk)
REQUEST=33554944
RESPONSE=33587200
def encoded(value):return json.dumps(value,ensure_ascii=False,separators=(',',':')).encode('utf8')
class Response:
 status=200
 def __init__(self,raw=b'{}'):self.raw=raw;self.counts=[]
 def read(self,count):self.counts.append(count);return self.raw[:count]
 def __enter__(self):return self
 def __exit__(self,*args):pass
class Opener:
 def __init__(self,response):self.response=response;self.calls=[]
 def open(self,request,timeout):self.calls.append((request,timeout));return self.response
def client(response=None):
 c=sdk.Client(base_url='http://127.0.0.1:61234',token='controlled-fixture-token',workspace_id='w',environment_id='e');c.opener=Opener(response or Response());return c
class ValidatedTracePythonTransport(unittest.TestCase):
 def test_raw_remote_destination_denied_before_token_and_serialization(self):
  class Unserializable:pass
  for base in ['https://example.invalid','https://localhost.example.invalid','https://127.0.0.1.example.invalid','https://[2001:db8::1]']:
   def forbidden_token():self.fail('Remote raw validation must not read credentials')
   c=sdk.Client(base_url=base,token=forbidden_token,workspace_id='w',environment_id='e');c.opener=Opener(Response())
   with self.assertRaises(sdk.LabError)as error:c.call('traceImports.validateCreate',body=Unserializable(),idempotency_key='original')
   self.assertEqual(error.exception.code,'CLIENT_CONFIG');self.assertEqual(c.opener.calls,[])
 def test_loopback_hosts_and_other_remote_operations_preserved(self):
  for scheme in ['http','https']:
   for host in ['localhost','127.0.0.1','[::1]']:
    c=sdk.Client(base_url=scheme+'://'+host+':61234',token='controlled-fixture-token',workspace_id='w',environment_id='e');c.opener=Opener(Response());c.call('traceImports.validateCreate',body={},idempotency_key='original');self.assertEqual(len(c.opener.calls),1)
  c=sdk.Client(base_url='https://example.invalid',token='controlled-fixture-token',workspace_id='w',environment_id='e');c.opener=Opener(Response());c.call('traceImports.list');self.assertEqual(len(c.opener.calls),1)
 def test_large_unicode_raw_body_transmitted_compact_and_timeout_unchanged(self):
  body={'rawNDJSON':'é🔐'*8192,'consent':'TransientLocalProcessing','baselineId':'ocpp201-ed4-errata-2026-11-app15'};raw=encoded(body);self.assertGreater(len(raw),16384)
  c=client();c.call('traceImports.validateCreate',body=body,idempotency_key='original')
  request,timeout=c.opener.calls[0];self.assertEqual(request.data,raw);self.assertEqual(timeout,10);self.assertIn('é🔐'.encode(),request.data);self.assertNotIn(b'\\u00e9',request.data)
 def test_exact_serialized_utf8_request_ceiling_and_plus_one_no_dispatch(self):
  body={'rawNDJSON':'','consent':'TransientLocalProcessing','baselineId':'ocpp201-ed4-errata-2026-11-app15'};space=REQUEST-len(encoded(body));body['rawNDJSON']='é'*(space//2)+'x'*(space%2)
  self.assertEqual(len(encoded(body)),REQUEST);c=client();c.call('traceImports.validateCreate',body=body,idempotency_key='original');self.assertEqual(len(c.opener.calls[0][0].data),REQUEST)
  body['rawNDJSON']+='x'
  with self.assertRaises(sdk.LabError)as e:c.call('traceImports.validateCreate',body=body,idempotency_key='original')
  self.assertEqual(e.exception.code,'VALIDATION_FAILED');self.assertEqual(len(c.opener.calls),1)
 def test_all_four_actual_large_json_responses_are_complete(self):
  # This is a transport entity, not a claimed valid projection schema.
  raw=b'{"padding":"'+b'x'*(RESPONSE-len(b'{"padding":""}'))+b'"}'
  for operation in ['validateCreate','projection','reviewProjection','exportProjection']:
   response=Response(raw);c=client(response);options={'body':{},'idempotency_key':'original'}if operation=='validateCreate'else{'id':'resource','body':{},'headers':{'If-Match':'"1"'}}if operation=='reviewProjection'else{'id':'resource'}
   value=c.call('traceImports.'+operation,**options);self.assertEqual(len(value['padding']),RESPONSE-len(b'{"padding":""}'));self.assertEqual(response.counts,[RESPONSE+1]);self.assertEqual(c.opener.calls[0][1],10)
 def test_plus_one_response_rejected_before_json_decode_not_truncated(self):
  response=Response(b' '*(RESPONSE+1));c=client(response)
  with self.assertRaises(sdk.LabError)as e:c.call('traceImports.projection',id='resource')
  self.assertEqual(e.exception.code,'RESULT_TOO_LARGE');self.assertEqual(response.counts,[RESPONSE+1])
 def test_large_invalid_json_is_not_silently_accepted(self):
  response=Response(b'{' + b' '*(5242880+1));c=client(response)
  with self.assertRaises(sdk.LabError)as e:c.call('traceImports.exportProjection',id='resource')
  self.assertEqual(e.exception.code,'INVALID_RESPONSE')
 def test_old_response_limits_and_default_request_boundary_remain(self):
  for operation,limit in [('traceImports.get',33570880),('traceImports.export',16777216),('traceImports.list',5242880)]:
   response=Response();c=client(response);c.call(operation,**({'id':'resource'}if operation!='traceImports.list'else{}));self.assertEqual(response.counts,[limit+1])
  c=client()
  with self.assertRaises(sdk.LabError)as e:c.call('models.create',body={'x':'x'*16384},idempotency_key='original')
  self.assertEqual(e.exception.code,'VALIDATION_FAILED');self.assertEqual(c.opener.calls,[])
if __name__=='__main__':unittest.main(verbosity=2)
