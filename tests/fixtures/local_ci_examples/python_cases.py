"""Published CI examples, actual SDK urllib and controlled native-process results."""
from pathlib import Path
from unittest.mock import patch
from contextlib import redirect_stdout, redirect_stderr
from dataclasses import FrozenInstanceError
import importlib.util
import io
import json
import os
import subprocess
import sys
import threading
import unittest

ROOT=Path(__file__).resolve().parents[3]

def load(name,path,package=None):
    spec=importlib.util.spec_from_file_location(name,path,submodule_search_locations=package)
    module=importlib.util.module_from_spec(spec)
    sys.modules[name]=module
    spec.loader.exec_module(module)
    return module

sdk=load('evcharginglab',ROOT/'packages/clients/python/evcharginglab/__init__.py',[str(ROOT/'packages/clients/python/evcharginglab')])
example=load('published_local_ci',ROOT/'packages/clients/examples/local_ci.py')
cli=load('published_ci_run',ROOT/'scripts/ci_run.py')
RUN='00000000-0000-4000-8000-000000000001'
REQUEST=example.CiSubmission('station-one','local-charge@1',39,'generic','local-pipeline','original-execution','A'*40,'original-request-key')
BODY={'stationId':'station-one','suiteRevisionId':'local-charge@1','seed':39,'trigger':{'kind':'ci','provider':'generic','pipelineId':'local-pipeline','executionId':'original-execution','commitSha':'A'*40}}

def complete():
    return {'id':RUN,'state':'Passed','gate':'Passed','cleanup':'Complete','evidenceState':'Available','checks':[{'passed':True,'frameSequence':'1'}]}

class Response:
    def __init__(self,value,status=200):self.body=json.dumps(value).encode();self.status=status
    def __enter__(self):return self
    def __exit__(self,*args):pass
    def read(self,maximum):return self.body[:maximum]

class SDKCIExamples(unittest.TestCase):
    def client(self,replies):
        client=sdk.Client(base_url='http://127.0.0.1:1',workspace_id='owned',environment_id='local',token='synthetic-only')
        self.calls=[]
        owner=self
        class Opener:
            def open(self,request,timeout):
                owner.calls.append(request)
                return replies(request)
        client.opener=Opener()
        return client

    def test_explicit_admission_then_original_run_observation_uses_released_endpoints(self):
        client=self.client(lambda request:Response({'id':RUN,'state':'Queued'}) if request.method=='POST' else Response(complete()))
        receipt=example.submit_ci(client,REQUEST)
        self.assertEqual(receipt['id'],RUN)
        self.assertEqual(len(self.calls),1)
        self.assertEqual(json.loads(self.calls[0].data),BODY)
        self.assertEqual(self.calls[0].get_header('Idempotency-key'),REQUEST.request_key)
        self.assertTrue(self.calls[0].full_url.endswith('/owned/environments/local/runs'))
        self.assertEqual(example.observe_ci(client,receipt['id'])['gate'],'Passed')
        self.assertEqual([request.method for request in self.calls],['POST','GET'])
        self.assertTrue(self.calls[1].full_url.endswith('/runs/'+RUN))
        with self.assertRaises(FrozenInstanceError):REQUEST.execution_id='replacement'

    def test_uncertain_admission_never_resubmits_and_explicit_replay_keeps_exact_body_key(self):
        failure=OSError('Controlled acknowledgment loss')
        def reply(request):
            if len(self.calls)==1:raise failure
            return Response({'id':RUN})
        client=self.client(reply)
        with self.assertRaises(OSError)as caught:example.submit_ci(client,REQUEST)
        self.assertIs(caught.exception,failure)
        self.assertEqual(len(self.calls),1)
        receipt=example.submit_ci(client,REQUEST)  # Separate, explicit caller action.
        self.assertEqual(receipt['id'],RUN)
        self.assertEqual([request.data for request in self.calls],[self.calls[0].data]*2)
        self.assertEqual([request.get_header('Idempotency-key')for request in self.calls],[REQUEST.request_key]*2)

    def test_failed_observation_keeps_receipt_and_never_readmits(self):
        client=self.client(lambda request:Response({'id':RUN})if request.method=='POST'else Response({'error':{'code':'ACCESS_DENIED','requestId':'original-denial'}},403))
        receipt=example.submit_ci(client,REQUEST)
        with self.assertRaises(sdk.LabError)as caught:example.observe_ci(client,receipt['id'])
        self.assertEqual((caught.exception.code,caught.exception.status,caught.exception.request_id),('ACCESS_DENIED',403,'original-denial'))
        self.assertEqual(receipt['id'],RUN)
        self.assertEqual([request.method for request in self.calls],['POST','GET'])

    def test_incomplete_evidence_and_uncertain_cleanup_are_explicit_failed_gates(self):
        for change in [{'evidenceState':'Unavailable'},{'cleanup':'Uncertain'},{'gate':'Blocked'},{'checks':[]}]:
            client=self.client(lambda _:Response({**complete(),**change}))
            with self.assertRaises(sdk.LabError)as caught:example.observe_ci(client,RUN)
            self.assertEqual(caught.exception.code,'RUN_GATE_BLOCKED')
            self.assertEqual([request.method for request in self.calls],['GET'])

    def test_malformed_admission_id_is_uncertain_not_new_execution(self):
        client=self.client(lambda _:Response({'id':None}))
        with self.assertRaises(sdk.LabError)as caught:example.submit_ci(client,REQUEST)
        self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
        self.assertEqual(len(self.calls),1)

    def test_foreign_run_cannot_satisfy_original_receipt_gate(self):
        client=self.client(lambda _:Response({**complete(),'id':'foreign'}))
        with self.assertRaises(sdk.LabError)as caught:example.observe_ci(client,RUN)
        self.assertEqual(caught.exception.code,'INVALID_RESPONSE')
        self.assertEqual([request.method for request in self.calls],['GET'])

    def test_stopping_observation_does_not_submit_or_cancel(self):
        client=self.client(lambda _:self.fail('NO_REQUEST_AFTER_OBSERVATION_CANCEL'))
        stop=threading.Event();stop.set()
        with self.assertRaises(sdk.LabError)as caught:example.observe_ci(client,RUN,cancel_event=stop)
        self.assertEqual(caught.exception.code,'ABORTED')
        self.assertEqual(self.calls,[])

    def test_commit_conflict_retains_original_error_and_does_not_change_identity(self):
        client=self.client(lambda _:Response({'error':{'code':'CI_TRIGGER_CONFLICT','requestId':'original-conflict'}},409))
        with self.assertRaises(sdk.LabError)as caught:example.submit_ci(client,REQUEST)
        self.assertEqual((caught.exception.code,caught.exception.status),('CI_TRIGGER_CONFLICT',409))
        self.assertEqual(len(self.calls),1)
        self.assertEqual(json.loads(self.calls[0].data),BODY)

class NativeCIHelperControls(unittest.TestCase):
    def environment(self):
        return {'EVLAB_TOKEN':'synthetic-only','EVLAB_WORKSPACE_ID':'owned','EVLAB_ENVIRONMENT_ID':'local','EVLAB_STATION_ID':REQUEST.station_id,'EVLAB_SUITE_REVISION_ID':REQUEST.suite_revision_id,'EVLAB_CI_PROVIDER':REQUEST.provider,'EVLAB_CI_PIPELINE_ID':REQUEST.pipeline_id,'EVLAB_CI_EXECUTION_ID':REQUEST.execution_id,'EVLAB_CI_COMMIT_SHA':REQUEST.commit_sha,'EVLAB_CI_REQUEST_KEY':REQUEST.request_key,'EVLAB_CI_SEED':'39','EVLAB_CI_TIMEOUT':'10','EVLAB_API_PORT':'8792'}

    def invoke(self,effect,environment=None):
        out,err=io.StringIO(),io.StringIO()
        with patch.dict(os.environ,self.environment()if environment is None else environment,clear=True),patch.object(cli.subprocess,'run',side_effect=effect)as run,redirect_stdout(out),redirect_stderr(err):
            result=cli.main()
        return result,out.getvalue(),err.getvalue(),run

    def test_cli_helper_invokes_once_with_original_metadata_and_preserves_failed_gate_exit(self):
        def process(command,**options):
            self.assertEqual(command[:3],[str(ROOT/'.local/native/lab'),'runs','create'])
            self.assertIn('--wait',command)
            self.assertEqual(command[command.index('--key')+1],REQUEST.request_key)
            self.assertEqual(json.loads(options['input']),BODY)
            self.assertEqual(options['timeout'],30)
            return subprocess.CompletedProcess(command,1,json.dumps({'verification':{'gate':'Blocked','reasons':['EVIDENCE_INCOMPLETE']}}),'')
        code,out,err,run=self.invoke(process)
        self.assertEqual((code,err),(1,''))
        self.assertEqual(json.loads(out)['verification']['gate'],'Blocked')
        self.assertEqual(run.call_count,1)
        self.assertNotIn('synthetic-only',out+err)

    def test_cli_helper_timeout_is_uncertain_without_another_invocation(self):
        code,out,err,run=self.invoke(subprocess.TimeoutExpired('controlled-native',30))
        self.assertEqual((code,out),(2,''))
        self.assertEqual(json.loads(err)['error']['code'],'CI_WAIT_UNCONFIRMED')
        self.assertEqual(run.call_count,1)

    def test_missing_explicit_credential_refuses_before_process_or_os_lookup(self):
        environment=self.environment();environment.pop('EVLAB_TOKEN')
        code,out,err,run=self.invoke(AssertionError('NO_PROCESS'),environment)
        self.assertEqual((code,out),(2,''))
        self.assertEqual(json.loads(err)['error']['code'],'CI_CONFIG')
        self.assertEqual(run.call_count,0)

class PublicCIExamples(unittest.TestCase):
    def test_public_copy_is_exact_executable_source_and_keeps_caller_provenance(self):
        from html import escape
        sys.path.insert(0,str(ROOT/'scripts'))
        from website_content import ci_sdk_examples
        from pages import public_pages
        rendered=ci_sdk_examples()
        pages=public_pages()
        self.assertIn(rendered,pages['/docs/ci'][2])
        for anchor in ['ci-sdk-phases','ci-python','ci-typescript']:
            self.assertEqual(pages['/docs/ci'][2].count('id="'+anchor+'"'),1)
        for anchor in ['operation-runs-create','operation-runs-get']:
            self.assertIn('id="'+anchor+'"',pages['/docs/api/reference'][2])
        for name in ['local_ci.py','local_ci.ts']:
            self.assertIn(escape((ROOT/'packages/clients/examples'/name).read_text()),rendered)
        for word in ['runs.create','runs.get','RUN_GATE_BLOCKED','caller supplied','never restart the admission phase automatically']:
            self.assertIn(word,rendered)

if __name__=='__main__':unittest.main(verbosity=2)
