"""Actual Python SDK with controlled urllib ports and monotonic frontier receipts."""
from pathlib import Path
import importlib.util,json,math,sys,threading,unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('owned_observation_sdk',ROOT/'packages/clients/python/evcharginglab/__init__.py',submodule_search_locations=[str(ROOT/'packages/clients/python/evcharginglab')]);sdk=importlib.util.module_from_spec(spec);sys.modules[spec.name]=sdk;spec.loader.exec_module(sdk)
class Response:
 def __init__(self,value,status=200,reading=None):self.data=json.dumps(value).encode();self.status=status;self.reading=reading;self.closed=False;self.requested=[]
 def __enter__(self):return self
 def __exit__(self,*args):self.closed=True
 def read(self,n):
  self.requested.append(n)
  if self.reading:self.reading()
  return self.data[:n]
class Opener:
 def __init__(self,reply):self.reply=reply;self.calls=[]
 def open(self,request,timeout):self.calls.append((request,timeout));return self.reply(request,timeout)
def run(state='Passed'):return{'id':'run-one','state':state,'gate':'Blocked','cleanup':'Uncertain','evidenceState':'Unavailable','checks':[]}
class PythonObservation(unittest.TestCase):
 def client(self,reply,token='synthetic-fixture-only',request_timeout=10):
  c=sdk.Client(base_url='http://127.0.0.1:1',workspace_id='owned',environment_id='local',token=token,request_timeout=request_timeout);c.opener=Opener(reply);return c
 def clock(self):
  self.now=0;self.enterContext(patch.object(sdk.time,'monotonic',side_effect=lambda:self.now));self.enterContext(patch.object(sdk.time,'sleep',side_effect=lambda seconds:setattr(self,'now',self.now+seconds)))
 def code(self,fn,expected):
  with self.assertRaises(sdk.LabError)as caught:fn()
  self.assertEqual(caught.exception.code,expected);return caught.exception
 def test_01_terminal_state_keeps_independent_gate_and_cleanup(self):
  r=Response(run());c=self.client(lambda *_:r);value=c.wait_run('run-one');self.assertEqual(value,run());self.code(lambda:sdk.require_complete_pass(value),'RUN_GATE_BLOCKED');self.assertTrue(r.closed);self.assertEqual(len(c.opener.calls),1)
 def test_02_pre_cancelled_wait_has_no_token_or_http(self):
  event=threading.Event();event.set();tokens=[];c=self.client(lambda *_:self.fail('NO_HTTP_EXPECTED'),token=lambda:tokens.append('called'));self.code(lambda:c.runs.wait('run-one',cancel_event=event),'ABORTED');self.assertEqual(tokens,[]);self.assertEqual(c.opener.calls,[])
 def test_03_cancel_event_must_be_supported_stdlib_type(self):
  c=self.client(lambda *_:self.fail('NO_HTTP_EXPECTED'))
  for event in[True,object(),lambda:False]:self.code(lambda:c.wait_run('run-one',cancel_event=event),'VALIDATION_FAILED')
 def test_04_watch_bounds_reject_nonfinite_bool_and_huge_without_io(self):
  c=self.client(lambda *_:self.fail('NO_HTTP_EXPECTED'))
  for seconds in[0,-1,True,None,math.nan,math.inf,3601,10**1000]:self.code(lambda:c.wait_run('run-one',timeout_seconds=seconds),'VALIDATION_FAILED')
 def test_05_each_get_uses_only_remaining_watch_and_original_request_ceiling(self):
  self.clock();rows=iter([run('Running'),run()]);c=self.client(lambda *_:Response(next(rows)));self.assertEqual(c.wait_run('run-one',timeout_seconds=1)['state'],'Passed');self.assertEqual([round(t,3)for _,t in c.opener.calls],[1,.75]);self.assertTrue(all(req.method=='GET'and req.full_url.endswith('/runs/run-one')for req,_ in c.opener.calls))
 def test_06_configured_shorter_request_budget_is_preserved(self):
  self.clock();c=self.client(lambda *_:Response(run()),request_timeout=2);c.wait_run('run-one',timeout_seconds=30);self.assertEqual(c.opener.calls[0][1],2)
 def test_07_watch_never_expands_default_ten_second_request_budget(self):
  self.clock();c=self.client(lambda *_:Response(run()),request_timeout=30);c.wait_run('run-one',timeout_seconds=120);self.assertEqual(c.opener.calls[0][1],10)
 def test_08_late_terminal_response_cannot_be_returned(self):
  self.clock();r=Response(run(),reading=lambda:setattr(self,'now',1));c=self.client(lambda *_:r);self.code(lambda:c.wait_run('run-one',timeout_seconds=.5),'WATCH_TIMEOUT');self.assertTrue(r.closed);self.assertEqual(len(c.opener.calls),1)
 def test_09_late_token_callback_prevents_http_dispatch(self):
  self.clock()
  def token():self.now=1;return'synthetic-fixture-only'
  c=self.client(lambda *_:self.fail('NO_HTTP_EXPECTED'),token=token);self.code(lambda:c.wait_run('run-one',timeout_seconds=.5),'WATCH_TIMEOUT');self.assertEqual(c.opener.calls,[])
 def test_10_early_api_and_transport_errors_keep_identity_and_metadata(self):
  self.clock();api=sdk.LabError('ACCESS_DENIED','Controlled denial',403,{'scope':'Denied'},'original-request',False)
  def deny(*_):raise api
  c=self.client(deny)
  with self.assertRaises(sdk.LabError)as caught:c.wait_run('run-one',timeout_seconds=1)
  self.assertIs(caught.exception,api);self.assertEqual(api.request_id,'original-request');self.assertEqual(len(c.opener.calls),1)
  error=TimeoutError('controlled early transport')
  def broken(*_):raise error
  c=self.client(broken)
  with self.assertRaises(TimeoutError)as caught:c.wait_run('run-one',timeout_seconds=1)
  self.assertIs(caught.exception,error);self.assertEqual(len(c.opener.calls),1)
 def test_11_late_api_and_transport_errors_are_timeout_not_retries(self):
  for error in[sdk.LabError('ACCESS_DENIED','Controlled denial',403),TimeoutError('controlled late transport')]:
   self.now=0
   def broken(*_):self.now=1;raise error
   c=self.client(broken)
   with patch.object(sdk.time,'monotonic',side_effect=lambda:self.now):self.code(lambda:c.wait_run('run-one',timeout_seconds=.5),'WATCH_TIMEOUT')
   self.assertEqual(len(c.opener.calls),1)
 def test_12_cancellation_during_response_discards_late_result_and_closes(self):
  event=threading.Event();r=Response(run(),reading=event.set);c=self.client(lambda *_:r);self.code(lambda:c.wait_run('run-one',cancel_event=event),'ABORTED');self.assertTrue(r.closed);self.assertEqual(len(c.opener.calls),1)
 def test_13_cooperative_pause_cancellation_prevents_next_get(self):
  class CancelOnPause(threading.Event):
   def wait(self,timeout=None):self.set();return True
  event=CancelOnPause();c=self.client(lambda *_:Response(run('Running')));self.code(lambda:c.wait_run('run-one',cancel_event=event),'ABORTED');self.assertEqual(len(c.opener.calls),1)
 def test_14_token_provider_is_refreshed_per_authorized_get_not_cached(self):
  self.clock();tokens=[];rows=iter([run('Running'),run()]);c=self.client(lambda *_:Response(next(rows)),token=lambda:tokens.append('read')or'synthetic-fixture-only');c.wait_run('run-one',timeout_seconds=1);self.assertEqual(tokens,['read','read'])
 def test_15_expiry_during_pause_starts_no_further_request(self):
  self.clock();c=self.client(lambda *_:Response(run('Queued')));self.code(lambda:c.wait_run('run-one',timeout_seconds=.1),'WATCH_TIMEOUT');self.assertEqual(len(c.opener.calls),1)
 def test_16_explicit_server_cancel_remains_separate_single_post(self):
  c=self.client(lambda *_:Response(run('Cancelled')));self.assertEqual(c.runs.cancel('run-one')['state'],'Cancelled');request,_=c.opener.calls[0];self.assertEqual(request.method,'POST');self.assertTrue(request.full_url.endswith('/runs/run-one/cancel'));self.assertEqual(request.data,b'{}');self.assertEqual(len(c.opener.calls),1)
 def test_17_late_body_transport_error_closes_response_and_becomes_timeout(self):
  self.clock()
  def broken():self.now=1;raise TimeoutError('controlled late read')
  response=Response(run(),reading=broken);c=self.client(lambda *_:response);self.code(lambda:c.wait_run('run-one',timeout_seconds=.5),'WATCH_TIMEOUT');self.assertTrue(response.closed);self.assertEqual(len(c.opener.calls),1)
 def test_18_actual_error_body_decoding_preserves_status_fields_and_request(self):
  response=Response({'error':{'code':'ACCESS_DENIED','message':'Controlled denial','fieldErrors':{'scope':'Denied'},'requestId':'original-request','retryable':False}},403);c=self.client(lambda *_:response);error=self.code(lambda:c.wait_run('run-one'),'ACCESS_DENIED');self.assertEqual((error.status,error.field_errors,error.request_id,error.retryable),(403,{'scope':'Denied'},'original-request',False));self.assertTrue(response.closed);self.assertEqual(len(c.opener.calls),1)
if __name__=='__main__':unittest.main(verbosity=2)
