"""Published fleet steps and actual SDK calls, controlled HTTP without dispatch."""
from pathlib import Path
import importlib.util,json,sys,unittest
ROOT=Path(__file__).resolve().parents[3]
spec=importlib.util.spec_from_file_location('evcharginglab',ROOT/'packages/clients/python/evcharginglab/__init__.py',submodule_search_locations=[str(ROOT/'packages/clients/python/evcharginglab')]);sdk=importlib.util.module_from_spec(spec);sys.modules[spec.name]=sdk;spec.loader.exec_module(sdk)
spec=importlib.util.spec_from_file_location('fleet_example',ROOT/'packages/clients/examples/fleet_deployment.py');example=importlib.util.module_from_spec(spec);sys.modules[spec.name]=example;spec.loader.exec_module(example)
ID='00000000-0000-4000-8000-000000000001'
PLAN={'prefix':'example','count':2,'siteId':'site-one','siteRevision':3,'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'}
def preview(plan=None):
    p=dict(plan or PLAN)
    return {'plan':p,'fingerprint':'c'*64,'items':[{'ordinal':i,'identity':p['prefix']+'-'+str(i).zfill(2),'modelRevisionId':p['modelRevisionId'],'targetRevisionId':p['targetRevisionId'],'available':True}for i in range(1,p['count']+1)],'ready':True,'onlineSlotsAvailable':0,'createsConnections':False}
def job(state='Partial',revision=7):
    return {'id':ID,'state':state,'revision':revision,'plan':dict(PLAN),'createdAt':'2026-12-28T00:00:00Z','updatedAt':'2026-12-28T00:01:00Z','items':[{'ordinal':1,'identity':'example-01','state':'Created','stationId':'station-created','errorCode':None},{'ordinal':2,'identity':'example-02','state':'Failed','stationId':None,'errorCode':'DISPATCH_REVOKED'}]}
class Response:
    def __init__(self,value,status=200):self.body=json.dumps(value).encode();self.status=status
    def __enter__(self):return self
    def __exit__(self,*_):pass
    def read(self,n):return self.body[:n]
class FleetExamples(unittest.TestCase):
    def client(self,reply):
        client=sdk.Client(base_url='http://127.0.0.1:1',workspace_id='owned',environment_id='local',token='controlled-human-context-not-an-auth-proof');self.calls=[];owner=self
        class Opener:
            def open(self,request,timeout):owner.calls.append(request);return reply(request)
        client.opener=Opener();return client
    def test_bounded_advisory_preview_never_creates_and_does_not_require_online_slot(self):
        p={**PLAN,'count':10};client=self.client(lambda _:Response(preview(p)));value=example.preview_deployment(client,p)
        self.assertEqual(len(value['items']),10);self.assertEqual(value['onlineSlotsAvailable'],0);self.assertFalse(value['createsConnections']);self.assertEqual(len(self.calls),1);self.assertTrue(self.calls[0].full_url.endswith('/fleet/deployments/preview'))
        prepared=example.prepare_creation(value,'original-key');self.assertEqual(prepared.count,10);self.assertEqual(len(self.calls),1)
    def test_uncertain_create_preserves_original_body_key_and_explicit_replay_without_repreview(self):
        value=preview();original=example.prepare_creation(value,'original-key');value['plan']['siteRevision']=99;value['fingerprint']='d'*64
        failure=OSError('Controlled acknowledgment loss')
        def reply(_):
            if len(self.calls)==1:raise failure
            return Response({'id':ID,'state':'Queued','revision':1,'count':2})
        client=self.client(reply)
        with self.assertRaises(OSError)as caught:example.submit_creation(client,original)
        self.assertIs(caught.exception,failure);self.assertEqual(len(self.calls),1)
        receipt=example.submit_creation(client,original)  # A separate explicit caller action.
        self.assertEqual(receipt['id'],ID);self.assertEqual([r.data for r in self.calls],[self.calls[0].data]*2);self.assertEqual([r.get_header('Idempotency-key')for r in self.calls],['original-key']*2)
        self.assertEqual(json.loads(self.calls[0].data),{'plan':PLAN,'fingerprint':'c'*64})
    def test_confirmed_creation_id_survives_failed_followup_read_without_new_post(self):
        def reply(request):return Response({'id':ID,'state':'Queued','revision':1,'count':2})if request.method=='POST'else Response({'error':{'code':'DEPENDENCY_UNAVAILABLE'}},503)
        client=self.client(reply);receipt=example.submit_creation(client,example.prepare_creation(preview(),'original-key'))
        with self.assertRaises(sdk.LabError):example.inspect_deployment(client,receipt['id'],minimum_revision=receipt['revision'])
        self.assertEqual(receipt['id'],ID);self.assertEqual([r.method for r in self.calls],['POST','GET'])
    def test_malformed_preview_or_blocked_identity_never_prepares_a_write(self):
        for value in [preview(),preview()]:
            value['items'][0]['available']=False;value['ready']=False
            with self.assertRaises(sdk.LabError):example.prepare_creation(value,'original-key')
        client=self.client(lambda _:self.fail('NO_TRANSPORT'))
        with self.assertRaises(sdk.LabError):example.preview_deployment(client,{**PLAN,'count':11})
        self.assertEqual(self.calls,[])
        value=preview();value['plan']['siteRevision']=4;client=self.client(lambda _:Response(value))
        with self.assertRaises(sdk.LabError)as caught:example.preview_deployment(client,PLAN)
        self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
    def test_stale_or_foreign_detail_cannot_unlock_action(self):
        for value in [job(revision=7),{**job(revision=8),'id':'foreign'}]:
            client=self.client(lambda _:Response(value))
            with self.assertRaises(sdk.LabError)as caught:example.inspect_deployment(client,ID,minimum_revision=8)
            self.assertEqual(caught.exception.code,'INVALID_RESPONSE');self.assertEqual([r.method for r in self.calls],['GET'])
    def test_failed_item_review_and_retry_use_only_original_revision_not_new_key_or_deployment(self):
        observed=job();selection=example.review_failed_retry(observed);observed['revision']=99
        self.assertEqual(selection.failed_identities,('example-02',));self.assertEqual(selection.created_station_ids,('station-created',))
        current=job('Queued',8);current['items'][1].update(state='Queued',errorCode=None)
        client=self.client(lambda request:Response({'id':ID,'state':'Queued','revision':8})if request.method=='POST'else Response(current));receipt=example.retry_failed(client,selection)
        self.assertEqual(receipt['revision'],8);self.assertEqual(len(self.calls),1);self.assertTrue(self.calls[0].full_url.endswith('/'+ID+'/retry'));self.assertEqual(json.loads(self.calls[0].data),{'revision':7});self.assertIsNone(self.calls[0].get_header('Idempotency-key'))
        observed=example.inspect_deployment(client,receipt['id'],minimum_revision=receipt['revision'])
        self.assertEqual(observed['items'][0]['stationId'],'station-created');self.assertEqual(observed['items'][1]['state'],'Queued');self.assertEqual([r.method for r in self.calls],['POST','GET'])
    def test_original_authority_conflict_denial_or_uncertainty_never_falls_back(self):
        selected=example.review_failed_retry(job())
        for status,code in [(403,'ACCESS_DENIED'),(404,'NOT_FOUND'),(409,'STATE_CONFLICT')]:
            client=self.client(lambda _:Response({'error':{'code':code,'requestId':'original'}},status))
            with self.assertRaises(sdk.LabError)as caught:example.retry_failed(client,selected)
            self.assertEqual((caught.exception.code,caught.exception.status,caught.exception.request_id),(code,status,'original'));self.assertEqual(len(self.calls),1)
        failure=OSError('Controlled action uncertainty')
        def reply(_):raise failure
        client=self.client(reply)
        with self.assertRaises(OSError)as caught:example.retry_failed(client,selected)
        self.assertIs(caught.exception,failure);self.assertEqual(len(self.calls),1)
    def test_invalid_partial_or_malformed_creation_receipt_is_not_success(self):
        for change in [lambda v:v.update(state='Paused'),lambda v:v['items'][1].update(state='Created',stationId='station-created',errorCode=None),lambda v:v['items'][1].update(ordinal=1)]:
            value=job();change(value)
            with self.assertRaises(sdk.LabError):example.review_failed_retry(value)
        client=self.client(lambda _:Response({'id':ID,'state':'Complete','revision':1,'count':2}))
        with self.assertRaises(sdk.LabError)as caught:example.submit_creation(client,example.prepare_creation(preview(),'original-key'))
        self.assertEqual(caught.exception.code,'INVALID_RESPONSE');self.assertEqual(len(self.calls),1)
        client=self.client(lambda _:Response({'id':ID,'state':'Queued','revision':7}))
        with self.assertRaises(sdk.LabError)as caught:example.retry_failed(client,example.review_failed_retry(job()))
        self.assertEqual(caught.exception.code,'INVALID_RESPONSE');self.assertEqual(len(self.calls),1)
if __name__=='__main__':unittest.main(verbosity=2)
