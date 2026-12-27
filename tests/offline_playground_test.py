"""DEV-027 actual native private form projection, diagnostics and zero-dispatch qualification."""
from pathlib import Path
from datetime import datetime,timezone
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import copy,json,subprocess,sys,threading,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'));sys.path.insert(0,str(ROOT/'tests'))
import trace_investigation_test as fixture
class OfflinePlayground(unittest.TestCase):
 setUpClass=fixture.TraceInvestigation.__dict__['setUpClass']
 setUp=fixture.TraceInvestigation.setUp
 call=fixture.TraceInvestigation.call
 def forms(self,identity='engineer'):return self.call('GET',self.base+'/protocol/actions',identity=identity)
 def validate(self,frame,action=None,identity='engineer'):
  body={'frame':frame}
  if action is not None:body['action']=action
  return self.call('POST',self.base+'/protocol/validate',body,identity=identity)
 def example(self,action):return copy.deepcopy(next(a['example'] for a in self.forms()['items'] if a['action']==action))
 def test_01_all_twenty_eight_original_examples_pass_the_actual_pinned_native_validator(self):
  forms=self.forms();self.assertEqual((forms['revision'],forms['exampleRevision']),('local-offline-form@1','local-synthetic-example@1'));self.assertEqual(len(forms['items']),28);self.assertEqual(len(forms['executionActions']),7)
  for a in forms['items']:
   with self.subTest(action=a['action']):
    d=self.validate(a['example']);self.assertTrue(d['valid'],d);self.assertEqual((d['offline'],d['behavioralQualification']),(True,False));self.assertEqual(d['validationReference'],a['reference']);self.assertEqual(d['diagnostics'],[])
 def test_02_missing_required_fields_identify_exact_safe_field_without_values(self):
  cases=0
  for a in self.forms()['items']:
   for f in a['fields']:
    if not f['required']:continue
    with self.subTest(action=a['action'],field=f['name']):
     frame=copy.deepcopy(a['example']);del frame[3][f['name']];d=self.validate(frame);self.assertFalse(d['valid']);self.assertTrue(any(x['field']==f['name'] and x['rule']=='required' for x in d['diagnostics']),d);cases+=1
  self.assertGreaterEqual(cases,40)
 def test_03_projection_has_no_raw_normative_titles_descriptions_or_schema_bodies(self):
  forms=self.forms();self.assertTrue(forms['offline']);self.assertFalse(forms['behavioralQualification']);text=json.dumps(forms);self.assertNotIn('"$schema"',text);self.assertNotIn('"properties"',text);self.assertNotIn('"description"',text);self.assertNotIn('"title"',text)
  for a in forms['items']:
   self.assertEqual(set(a),{'action','reference','fields','example'});self.assertEqual(len(a['reference']['schemaSha256']),64)
 def test_04_empty_heartbeat_and_clear_cache_actions_have_explicit_empty_fields(self):
  forms=self.forms()
  for name in ['Heartbeat','ClearCache','GetLocalListVersion']:
   a=next(a for a in forms['items'] if a['action']==name);self.assertEqual((a['fields'],a['example'][3]),([],{}));self.assertTrue(self.validate(a['example'])['valid'])
 def test_05_nested_missing_field_reports_its_array_location(self):
  frame=self.example('MeterValues');del frame[3]['meterValue'][0]['sampledValue'][0]['value'];d=self.validate(frame);self.assertFalse(d['valid']);self.assertTrue(any(x['rule']=='required' and x['field']=='meterValue[0].sampledValue[0].value' for x in d['diagnostics']),d)
 def test_06_types_enums_and_formats_use_safe_actionable_diagnostics(self):
  for name,key,value,rule in [('StartTransaction','connectorId','not-an-integer','type'),('Reset','type','UNSUPPORTED','enum'),('StartTransaction','timestamp','not-a-date','format')]:
   with self.subTest(rule=rule):frame=self.example(name);frame[3][key]=value;d=self.validate(frame);self.assertFalse(d['valid']);self.assertTrue(any(x['field']==key and x['rule']==rule for x in d['diagnostics']),d)
 def test_07_unknown_names_and_sensitive_values_are_never_echoed_in_diagnostics(self):
  secret='SECRET-UNKNOWN-'+uuid.uuid4().hex;frame=self.example('Heartbeat');frame[3][secret]={'token':secret};d=self.validate(frame);self.assertFalse(d['valid']);self.assertNotIn(secret,json.dumps(d));self.assertTrue(any(x['rule']=='additionalProperties' and x['field']=='$' for x in d['diagnostics']))
 def test_08_nested_invalid_value_does_not_enter_diagnostic_messages(self):
  secret='SECRET-VALUE-'+uuid.uuid4().hex;frame=self.example('MeterValues');frame[3]['meterValue'][0]['sampledValue'][0]['context']=secret;d=self.validate(frame);self.assertFalse(d['valid']);self.assertNotIn(secret,json.dumps(d));self.assertIn('meterValue[0].sampledValue[0].context',[x['field'] for x in d['diagnostics']])
 def test_09_response_requires_original_action_and_uses_original_response_schema(self):
  frame=[3,'synthetic-response',{'currentTime':'2026-01-01T00:00:00Z'}];self.assertFalse(self.validate(frame)['valid']);self.assertTrue(self.validate(frame,'Heartbeat')['valid']);self.assertFalse(self.validate(frame,'Authorize')['valid']);d=self.validate([4,'synthetic-error','InternalError','Synthetic error',{}]);self.assertTrue(d['valid']);self.assertEqual(d['validationReference']['kind'],'rpc-error-envelope')
 def test_10_unsupported_actions_and_malformed_envelopes_cannot_claim_schema_success(self):
  for frame in [[2,'id','UnshippedAction',{}],[2,'','Heartbeat',{}],[2,'id','Heartbeat',[]],[5,'id',{}],[2,'id','Heartbeat',{},'extra']]:
   with self.subTest(frameType=frame[0]):d=self.validate(frame);self.assertFalse(d['valid']);self.assertTrue(d['diagnostics']);self.assertFalse(d['behavioralQualification'])
 def test_11_bounded_deep_and_oversize_frames_stay_unsent(self):
  deep={};v=deep
  for _ in range(20):v['nested']={};v=v['nested']
  self.assertFalse(self.validate([2,'id','DataTransfer',deep])['valid'])
  status,_,d=self.lab.request('POST',self.base+'/protocol/validate',{'frame':[2,'id','DataTransfer',{'vendorId':'x','data':'a'*70000}]});self.assertIn(status,(200,413));self.assertFalse(d.get('valid',False))
 def test_12_validation_has_no_workspace_execution_capture_or_audit_writes(self):
  def inventory():return self.lab.sql("SELECT jsonb_build_array("+','.join(f"(SELECT count(*) FROM evlab.{table} WHERE workspace_id='{self.w}')" for table in ['stations','runs','frames','run_checks','events','audit'])+")")
  before=inventory()
  for a in self.forms()['items']:self.assertTrue(self.validate(a['example'])['valid'])
  self.validate([2,'id','Heartbeat',{'unsupported':'synthetic'}]);self.assertEqual(inventory(),before)
 def test_13_payload_url_is_not_fetched_or_followed_by_validation(self):
  class Trap(BaseHTTPRequestHandler):
   def log_message(self,*args):pass
   def do_GET(self):self.server.hits+=1;self.send_response(200);self.end_headers()
  trap=ThreadingHTTPServer(('127.0.0.1',0),Trap);trap.hits=0;thread=threading.Thread(target=trap.serve_forever,daemon=True);thread.start()
  try:frame=self.example('GetDiagnostics');frame[3]['location']=f'http://127.0.0.1:{trap.server_port}/never-fetch';self.assertTrue(self.validate(frame)['valid']);time.sleep(.1);self.assertEqual(trap.hits,0)
  finally:trap.shutdown();thread.join();trap.server_close()
 def test_14_viewer_access_and_current_revocation_foreign_scope_are_enforced(self):
  self.assertEqual(len(self.forms('viewer')['items']),28);self.assertTrue(self.validate(self.example('Heartbeat'),identity='viewer')['valid']);self.call('GET','/v1/workspaces/foreign/environments/local/protocol/actions',status=404);self.lab.sql(f"UPDATE evlab.members SET active=false,revision=revision+1 WHERE workspace_id='{self.w}' AND identity='engineer';");self.call('GET',self.base+'/protocol/actions',status=404);self.call('POST',self.base+'/protocol/validate',{'frame':[2,'id','Heartbeat',{}]},status=404)
 def test_15_unknown_query_and_send_parameters_are_rejected(self):
  self.call('GET',self.base+'/protocol/actions?endpoint=ws://127.0.0.1:1',status=400);self.call('POST',self.base+'/protocol/validate',{'frame':[2,'id','Heartbeat',{}],'send':True},status=400);self.call('POST',self.base+'/protocol/send',{'frame':[2,'id','Heartbeat',{}]},status=404)
 def test_16_structured_errors_are_bounded_without_payload_reflection(self):
  frame=self.example('MeterValues');frame[3]['meterValue']=[{'timestamp':'bad','sampledValue':[{'value':42,'context':'bad'}]} for _ in range(50)];d=self.validate(frame);self.assertFalse(d['valid']);self.assertLessEqual(len(d['diagnostics']),32);self.assertLessEqual(len(d['errors']),32);self.assertTrue(d['diagnosticsTruncated']);self.assertGreater(d['diagnosticCount'],32)
 def test_17_native_cli_discovers_declared_private_forms(self):
  p=subprocess.run([str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace',self.w,'--environment','local','--as','viewer','--operation','protocol.actions'],cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(p.returncode,0,p.stdout+p.stderr);self.assertEqual(len(json.loads(p.stdout)['items']),28)
 def test_19_large_valid_frame_uses_approved_frame_budget_with_bounded_http_overhead(self):
  frame=self.example('DataTransfer');frame[3]['data']='s'*60000;d=self.validate(frame);self.assertTrue(d['valid']);self.assertTrue(d['offline'])
import identity_lifecycle_test as authority
class OfflineServiceAuthority(unittest.TestCase):
 for name in ['setUpClass','tearDownClass','api','login','otp','fixture','checked','workspace','credential']:
  locals()[name]=authority.IdentityLifecycle.__dict__[name]
 def test_18_real_oidc_service_allowlist_keeps_new_operation_explicit(self):
  c=self.workspace();grant=self.credential(c,scopes=['read']);self.checked('GET',c['base']+'/protocol/actions',grant['token'])
  authority.local_db.sql(f"UPDATE evlab.developer_credentials SET allowed_operations='[\"protocol.validate\"]'::jsonb WHERE id='{grant['id']}' AND workspace_id='{c['workspace']}';",'ev_charging_lab_test')
  self.checked('GET',c['base']+'/protocol/actions',grant['token'],status=403)
  d=self.checked('POST',c['base']+'/protocol/validate',grant['token'],{'frame':[2,'id','Heartbeat',{}]});self.assertTrue(d['valid'])
  self.checked('GET','/v1/workspaces/pilot/environments/local/protocol/actions',grant['token'],status=404)
if __name__=='__main__':unittest.main(verbosity=2)
