"""Actual SDK and copyable read-only examples with controlled urllib."""
from pathlib import Path
import hashlib,importlib.util,json,sys,unittest
ROOT=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('evcharginglab',ROOT/'packages/clients/python/evcharginglab/__init__.py',submodule_search_locations=[str(ROOT/'packages/clients/python/evcharginglab')]);sdk=importlib.util.module_from_spec(spec);sys.modules[spec.name]=sdk;spec.loader.exec_module(sdk)
spec=importlib.util.spec_from_file_location('trace_examples',ROOT/'packages/clients/examples/retained_traces.py');example=importlib.util.module_from_spec(spec);spec.loader.exec_module(example)
BUNDLE=(ROOT/'tests/fixtures/sdk_trace_reads/sanitized.json').read_text().rstrip('\n')
ID='00000000-0000-4000-8000-000000000001'

def record(id=ID):
    return {'format':'local-offline-trace-record@1','id':id,'workspaceId':'owned','environmentId':'local','revision':2,'state':'Reviewed','evidenceState':'Available','protocol':'OCPP1.6J','createdBy':'fixture-owner','createdAt':'2026-12-28T00:00:00.000Z','expiresAt':'2027-01-04T00:00:00.000Z','reviewedBy':'fixture-owner','reviewedAt':'2026-12-28T00:01:00.000Z','deletedAt':None,'expiredAt':None,'digest':hashlib.sha256(BUNDLE.encode()).hexdigest(),'byteLength':len(BUNDLE.encode()),'eventCount':2,'connections':1,'rpcAliases':1,'timestampRegressions':0,'coverage':'EnvelopeAndCorrelationOnly','payloadPolicy':'AllBodiesOmitted','validation':'WireSchemaNotValidated','clock':'DeclaredUnverifiedUTC','deviceEffect':'NotEvaluated','testAcceptance':'NotEvaluated'}
class Response:
    def __init__(self,v,status=200):self.body=json.dumps(v).encode();self.status=status;self.closed=False
    def __enter__(self):return self
    def __exit__(self,*_):self.closed=True
    def read(self,n):return self.body[:n]
class TraceReads(unittest.TestCase):
    def client(self,reply):
        client=sdk.Client(base_url='http://127.0.0.1:1',workspace_id='owned',environment_id='local',token='synthetic-only');self.calls=[];owner=self
        class Opener:
            def open(self,request,timeout):owner.calls.append(request);return reply(request)
        client.opener=Opener();return client
    def test_bounded_list_is_not_paged_and_keeps_tombstones_and_truncation(self):
        rows=[record('00000000-0000-4000-8000-'+format(i,'012x'))for i in range(200)];rows[0]['evidenceState']='Expired';rows[1]['evidenceState']='Deleted'
        client=self.client(lambda _:Response({'items':rows,'limit':200,'truncated':True}));value=example.inspect_trace_window(client)
        self.assertTrue(value['truncated']);self.assertEqual(value['items'][0]['evidenceState'],'Expired');self.assertEqual(value['items'][1]['evidenceState'],'Deleted');self.assertEqual(len(self.calls),1)
        with self.assertRaises(sdk.LabError):next(client.pages('traceImports.list'))
        self.assertEqual(len(self.calls),1);self.assertFalse(hasattr(client.trace_imports,'pages'))
    def test_list_rejects_scope_duplicate_and_fake_cursor_or_truncation(self):
        for value in [{'items':[record(),record()],'limit':200,'truncated':False},{'items':[],'limit':200,'truncated':True},{'items':[],'limit':200,'truncated':False,'nextCursor':'invented'},{'items':[{**record(),'workspaceId':'foreign'}],'limit':200,'truncated':False}]:
            client=self.client(lambda _:Response(value))
            with self.assertRaises(sdk.LabError)as caught:example.inspect_trace_window(client)
            self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
    def test_get_uses_exact_current_read_and_checks_stored_bundle_without_writes(self):
        for protocol in ['OCPP1.6J','OCPP2.0.1']:
            for state in ['Reviewed','Quarantined']:
                value=json.loads(BUNDLE);value['protocol']=protocol;text=json.dumps(value,separators=(',',':'))
                metadata={**record(),'protocol':protocol,'state':state,'byteLength':len(text.encode()),'digest':hashlib.sha256(text.encode()).hexdigest()}
                if state=='Quarantined':metadata.update(reviewedBy=None,reviewedAt=None)
                response=Response({'record':metadata,'bundle':text});client=self.client(lambda _:response)
                value=example.inspect_trace(client,ID);self.assertEqual(value['bundle'],text);self.assertEqual(value['record']['validation'],'WireSchemaNotValidated');self.assertTrue(response.closed)
                self.assertEqual([(r.method,r.full_url.split('/')[-1])for r in self.calls],[('GET',ID)])
    def test_detail_refuses_wrong_identity_scope_digest_lengths_and_fixed_policy(self):
        for mutate in [lambda r:r.update(id='00000000-0000-4000-8000-000000000002'),lambda r:r.update(environmentId='foreign'),lambda r:r.update(digest='0'*64),lambda r:r.update(byteLength=1),lambda r:r.update(eventCount=1),lambda r:r.update(payloadPolicy='Unknown'),lambda r:r.update(evidenceState='Expired'),lambda r:r.update(protocol={})]:
            value=record();mutate(value);client=self.client(lambda _:Response({'record':value,'bundle':BUNDLE}))
            with self.assertRaises(sdk.LabError)as caught:example.inspect_trace(client,ID)
            self.assertEqual(caught.exception.code,'INVALID_RESPONSE');self.assertEqual(len(self.calls),1)
    def test_unknown_payload_fields_and_noncanonical_text_never_become_checked_bundle(self):
        for mutate in [lambda v:v.update(unexpected=True),lambda v:v['events'][0].update(unexpected=True),lambda v:v['events'][0].update(payload={})]:
            value=json.loads(BUNDLE);mutate(value);text=json.dumps(value,separators=(',',':'));metadata={**record(),'byteLength':len(text.encode()),'digest':hashlib.sha256(text.encode()).hexdigest()};client=self.client(lambda _:Response({'record':metadata,'bundle':text}))
            with self.assertRaises(sdk.LabError)as caught:example.inspect_trace(client,ID)
            self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
        text=' '+BUNDLE;metadata={**record(),'byteLength':len(text),'digest':hashlib.sha256(text.encode()).hexdigest()};client=self.client(lambda _:Response({'record':metadata,'bundle':text}))
        with self.assertRaises(sdk.LabError):example.inspect_trace(client,ID)
        text='['*1100+']'*1100;metadata={**record(),'byteLength':len(text),'digest':hashlib.sha256(text.encode()).hexdigest()};client=self.client(lambda _:Response({'record':metadata,'bundle':text}))
        with self.assertRaises(sdk.LabError)as caught:example.inspect_trace(client,ID)
        self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
    def test_export_is_one_separate_grant_request_bound_to_selected_digest_revision(self):
        selected=record();client=self.client(lambda _:Response(json.loads(BUNDLE)))
        def token():selected.update(revision=99,digest='0'*64);return'synthetic-only'
        client.token=token;file=example.export_selected_trace(client,selected)
        self.assertEqual(file.data,BUNDLE.encode());self.assertEqual((file.import_id,file.selected_revision,file.digest),(ID,2,record()['digest']));self.assertEqual(file.file_name,'sanitized-trace-'+ID+'.json');self.assertIsInstance(file.data,bytes)
        self.assertEqual([(r.method,r.full_url.split('/')[-1])for r in self.calls],[('GET','export')])
        with self.assertRaises(AttributeError):file.selected_revision=99
        changed=json.loads(BUNDLE)
        for event in changed['events']:event['action']='Authorize'
        client=self.client(lambda _:Response(changed))
        with self.assertRaises(sdk.LabError)as caught:example.export_selected_trace(client,record())
        self.assertEqual(caught.exception.code,'INVALID_RESPONSE');self.assertEqual(len(self.calls),1)
    def test_current_denial_deleted_expired_review_errors_keep_exact_codes_without_fallback(self):
        for status,code in [(401,'UNAUTHENTICATED'),(403,'ACCESS_DENIED'),(410,'EVIDENCE_EXPIRED'),(410,'TRACE_IMPORT_DELETED'),(409,'TRACE_REVIEW_REQUIRED')]:
            client=self.client(lambda _:Response({'error':{'code':code,'requestId':'original'}},status))
            with self.assertRaises(sdk.LabError)as caught:example.export_selected_trace(client,record())
            self.assertEqual((caught.exception.status,caught.exception.code,caught.exception.request_id),(status,code,'original'));self.assertEqual(len(self.calls),1)
    def test_ineligible_selection_and_invalid_id_stop_before_token_or_transport(self):
        client=self.client(lambda _:self.fail('NO_TRANSPORT'));client.token=lambda:self.fail('NO_TOKEN')
        for selected in [{**record(),'state':'Quarantined'},{**record(),'evidenceState':'Expired'},{**record(),'evidenceState':'Deleted'}]:
            with self.assertRaises(sdk.LabError):example.export_selected_trace(client,selected)
        with self.assertRaises(sdk.LabError):example.inspect_trace(client,'bad/id')
        self.assertEqual(self.calls,[])
    def test_scope_change_and_transport_uncertainty_do_not_adopt_or_retry(self):
        client=self.client(lambda _:Response({'record':record(),'bundle':BUNDLE}))
        def token():client.environment_id='foreign';return'synthetic-only'
        client.token=token
        with self.assertRaises(sdk.LabError)as caught:example.inspect_trace(client,ID)
        self.assertEqual(caught.exception.code,'CLIENT_CONTEXT_CHANGED')
        failure=OSError('Controlled transport uncertainty')
        def reply(_):raise failure
        client=self.client(reply)
        with self.assertRaises(OSError)as caught:example.export_selected_trace(client,record())
        self.assertIs(caught.exception,failure);self.assertEqual(len(self.calls),1)
if __name__=='__main__':unittest.main(verbosity=2)
