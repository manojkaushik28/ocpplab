"""Real ADK JS/native Perry orchestration with loopback HTTP provider fixtures.

No hosted provider, API key or workspace evidence is used. Each child has its own
protected configuration under a temporary cwd; normal project AI stays disabled.
"""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
import tempfile
import threading
import time
import unittest
import sys
import shutil

ROOT=Path(__file__).resolve().parents[1]
BINARY=ROOT/'.local/native/assistant-worker'
REFERENCE='--node-reference' in sys.argv
if REFERENCE:sys.argv.remove('--node-reference')
COMMAND=[shutil.which('node'),str(ROOT/'.local/assistant/reference-worker.mjs')] if REFERENCE else [str(BINARY)]
INPUT={'question':'Explain this simulated failed assertion.','evidence':[{'id':'check:one','text':'Simulated meter check expected 120 Wh; observed 123 Wh.'}]}
ANSWER={'answer':'The simulated check observed 123 Wh against 120 Wh expected.','citationIds':['check:one']}

class Provider(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_POST(self):
        body=json.loads(self.rfile.read(int(self.headers.get('Content-Length','0'))))
        self.server.calls.append({'path':self.path,'headers':dict(self.headers),'body':body})
        if self.server.delay:time.sleep(self.server.delay)
        value=json.dumps(self.server.response).encode()
        try:
            self.send_response(self.server.response_status);self.send_header('Content-Type','application/json')
            if not self.server.no_length:self.send_header('Content-Length',str(len(value)))
            if self.server.redirect:self.send_header('Location',self.server.redirect)
            self.end_headers();self.wfile.write(value)
        except (BrokenPipeError,ConnectionResetError):pass

class AssistantNative(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not BINARY.is_file():raise RuntimeError('Run npm run assistant:build before native assistant tests.')
        cls.server=ThreadingHTTPServer(('127.0.0.1',0),Provider)
        cls.server.calls=[];cls.server.delay=0;cls.server.response_status=200
        cls.thread=threading.Thread(target=cls.server.serve_forever,daemon=True);cls.thread.start()
    @classmethod
    def tearDownClass(cls):cls.server.shutdown();cls.server.server_close();cls.thread.join()
    def setUp(self):
        self.server.calls=[];self.server.delay=0;self.server.response_status=200;self.server.no_length=False;self.server.redirect=''
        self.server.response=self.envelope('openai-compatible',ANSWER)
    @staticmethod
    def envelope(provider,answer):
        text=json.dumps(answer)
        if provider=='gemini':return {'candidates':[{'finishReason':'STOP','content':{'role':'model','parts':[{'text':text}]}}]}
        if provider=='anthropic':return {'stop_reason':'end_turn','content':[{'type':'text','text':text}]}
        return {'choices':[{'finish_reason':'stop','message':{'role':'assistant','content':text}}]}
    def config(self,**changes):return {'enabled':True,'allowRemoteEvidence':False,'provider':'openai-compatible','model':'owned-fixture','apiKey':'synthetic-test-key','apiBase':f'http://127.0.0.1:{self.server.server_port}/v1','timeoutSeconds':5,'maxOutputTokens':256,**changes}
    def invoke(self,config=None,value=INPUT,mode=0o600):
        with tempfile.TemporaryDirectory(prefix='evlab-adk-worker-') as work:
            target=Path(work)/'.local/assistant/config.json';target.parent.mkdir(parents=True)
            target.write_text(json.dumps(config if config is not None else self.config()));target.chmod(mode)
            result=subprocess.run(COMMAND,cwd=work,input=json.dumps(value),capture_output=True,text=True,timeout=12)
            self.assertNotIn('synthetic-test-key',result.stdout+result.stderr)
            lines=result.stdout.strip().splitlines();self.assertTrue(lines,result.stderr)
            return result,json.loads(lines[-1])
    def test_disabled_permissions_config_and_remote_gates(self):
        for config,mode,code in [({'enabled':False},0o600,'AI_DISABLED'),(self.config(),0o644,'CONFIG_PERMISSIONS'),(self.config(apiBase='https://example.invalid'),0o600,'REMOTE_EVIDENCE_DISABLED'),(self.config(apiBase='http://example.invalid'),0o600,'CONFIG_INVALID'),(self.config(apiBase='https://user:pass@example.invalid'),0o600,'CONFIG_INVALID')]:
            with self.subTest(code=code):
                result,body=self.invoke(config,mode=mode);self.assertNotEqual(result.returncode,0);self.assertEqual(body,{'error':{'code':code}})
        self.assertEqual(self.server.calls,[])
    def test_no_data_and_invalid_input_never_call_model(self):
        result,body=self.invoke(value={'question':'What happened?','evidence':[]});self.assertEqual(result.returncode,0);self.assertFalse(body['generated']);self.assertEqual(body['citationIds'],[])
        for value in [{**INPUT,'rawSql':'SELECT anything'},{**INPUT,'evidence':[INPUT['evidence'][0]]*2},{**INPUT,'question':'x'*2001}]:
            self.assertEqual(self.invoke(value=value)[1]['error']['code'],'REQUEST_INVALID')
        self.assertEqual(self.server.calls,[])
    def test_three_http_adapter_shapes_use_real_adk_runner(self):
        for provider,path in [('openai-compatible','/v1/chat/completions'),('gemini','/v1/models/owned-fixture:generateContent'),('anthropic','/v1/messages')]:
            with self.subTest(provider=provider):
                self.server.calls=[];self.server.response=self.envelope(provider,ANSWER)
                result,body=self.invoke(self.config(provider=provider))
                self.assertEqual(result.returncode,0,(body,result.stderr));self.assertEqual(body,{**ANSWER,'generated':True})
                self.assertEqual(len(self.server.calls),1);call=self.server.calls[0];self.assertEqual(call['path'],path)
                self.assertNotIn('synthetic-test-key',json.dumps(call['body']));self.assertNotIn('tools',call['body'])
                self.assertIn('check:one',json.dumps(call['body']));self.assertNotIn('FOREIGN_WORKSPACE_SENTINEL',json.dumps(call['body']))
                secret_header={'openai-compatible':'Authorization','gemini':'x-goog-api-key','anthropic':'x-api-key'}[provider]
                self.assertIn('synthetic-test-key',next(v for k,v in call['headers'].items() if k.lower()==secret_header.lower()))
    def test_invalid_or_foreign_citations_and_tool_output_are_denied(self):
        for answer,code in [({**ANSWER,'citationIds':['foreign:secret']},'MODEL_CITATION_INVALID'),({**ANSWER,'citationIds':['check:one','check:one']},'MODEL_CITATION_INVALID'),({**ANSWER,'execute':'start charger'},'MODEL_RESPONSE_INVALID')]:
            self.server.response=self.envelope('openai-compatible',answer)
            self.assertEqual(self.invoke()[1],{'error':{'code':code}})
        self.server.response={'choices':[{'finish_reason':'tool_calls','message':{'tool_calls':[{'function':{'name':'start_charger'}}]}}]}
        self.assertEqual(self.invoke()[1]['error']['code'],'MODEL_RESPONSE_INVALID')
    def test_timeout_rate_limit_and_response_bound(self):
        self.server.response_status=429
        self.assertEqual(self.invoke()[1]['error']['code'],'MODEL_RATE_LIMITED')
        self.server.response_status=200;self.server.response={'tooLarge':'x'*70000}
        self.assertEqual(self.invoke()[1]['error']['code'],'MODEL_RESPONSE_TOO_LARGE')
        self.server.no_length=True
        self.assertEqual(self.invoke()[1]['error']['code'],'MODEL_RESPONSE_TOO_LARGE')
        self.server.no_length=False;self.server.response_status=307;self.server.calls=[]
        self.server.redirect=f'http://127.0.0.1:{self.server.server_port}/never-follow'
        self.assertEqual(self.invoke()[1]['error']['code'],'MODEL_UNAVAILABLE');self.assertEqual(len(self.server.calls),1)
        self.server.redirect='';self.server.response_status=200
        self.server.response=self.envelope('openai-compatible',ANSWER);self.server.delay=6
        started=time.monotonic();result,body=self.invoke();self.assertLess(time.monotonic()-started,9)
        self.assertEqual(body['error']['code'],'MODEL_TIMEOUT')
    def test_process_cancellation_reaps_worker(self):
        with tempfile.TemporaryDirectory(prefix='evlab-adk-cancel-') as work:
            target=Path(work)/'.local/assistant/config.json';target.parent.mkdir(parents=True);target.write_text(json.dumps(self.config()));target.chmod(0o600)
            self.server.delay=6
            process=subprocess.Popen(COMMAND,cwd=work,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
            try:
                process.stdin.write(json.dumps(INPUT));process.stdin.close();process.stdin=None
                for _ in range(100):
                    if self.server.calls:break
                    if process.poll() is not None:break
                    time.sleep(.02)
                self.assertTrue(self.server.calls,'Worker did not reach the local provider fixture.')
                process.terminate();out,err=process.communicate(timeout=3);self.assertIsNotNone(process.returncode)
                self.assertNotIn('synthetic-test-key',out+err)
            finally:
                if process.poll() is None:process.kill();process.wait()

if __name__=='__main__':unittest.main(verbosity=2)
