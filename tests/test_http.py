"""Verify preview publication boundaries through real HTTP requests."""
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path
import sys
import threading
import unittest
import json

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from dev import PreviewHandler

class QuietHandler(PreviewHandler):
    def log_message(self,*args):pass

class PreviewBoundaries(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server=ThreadingHTTPServer(('127.0.0.1',0),QuietHandler)
        cls.thread=threading.Thread(target=cls.server.serve_forever,daemon=True);cls.thread.start()
    @classmethod
    def tearDownClass(cls):cls.server.shutdown();cls.server.server_close();cls.thread.join()
    def fetch(self,path,method='GET',headers=None):
        conn=HTTPConnection('127.0.0.1',self.server.server_port,timeout=5)
        conn.request(method,path,headers=headers or {})
        response=conn.getresponse();raw=response.read();status=response.status;head=dict(response.getheaders());body=raw if response.getheader('Content-Type','').startswith('image/') else raw.decode();conn.close()
        return status,body,head
    def test_clean_routes_and_refresh(self):
        for path in ['/','/demo','/demo/workspace/overview','/demo/workspace/stations/unknown','/demo/workspace/runs/sample-41']:
            with self.subTest(path=path):
                status,body,headers=self.fetch(path)
                self.assertEqual(status,200);self.assertIn('<title>',body);self.assertEqual(headers['X-Content-Type-Options'],'nosniff')
    def test_every_generated_console_screen_resolves(self):
        # Exercise deployment metadata through actual HTTP routing, catching a
        # screen that is built and linked but absent from the server allowlist.
        routes=json.loads((Path(__file__).resolve().parents[1]/'dist/private-routes.json').read_text())
        self.server.api_port=1  # HTML shell routing does not contact this port.
        try:
            for route in routes:
                target=route.replace('/station-detail','/stations/00000000-0000-0000-0000-000000000000').replace('/run-detail','/runs/00000000-0000-0000-0000-000000000000').replace('/session-detail','/sessions/00000000-0000-0000-0000-000000000000.1')
                with self.subTest(route=route):
                    status,body,_=self.fetch(target);self.assertEqual(status,200);self.assertIn('data-console-screen=',body)
        finally:del self.server.api_port
    def test_internal_repository_is_not_published(self):
        for path in ['/docs/90_decision_log.md','/docs/_viewer/index.html','/package.json','/.git/config','/assets/../../docs/README.md','/assets/apps/api/main.js','/assets/apps/api/store.js','/assets/packages/contracts/local.js',
                     '/.local/standards/ocpp-1.6-official-bundle.zip',
                     '/.local/standards/OCPP_1.6_documentation/schemas/json/BootNotification.json',
                     '/assets/../../.local/standards/ocpp-1.6-official-bundle.zip',
                     '/assets/%2e%2e/%2e%2e/.local/standards/ocpp-1.6-official-bundle.zip',
                     '/docs/standards/ocpp16-local-review.json']:
            with self.subTest(path=path):self.assertEqual(self.fetch(path)[0],404)
    def test_control_service_never_claims_success(self):
        for path,method in [('/api/dev/session','POST'),('/api/workspaces/pilot/environments/local','GET'),('/v1/workspaces/pilot/environments/local','GET'),('/w/pilot/e/local/overview','GET')]:
            status,body,_=self.fetch(path,method)
            self.assertEqual(status,503);self.assertIn('not enabled',body)
    def test_foreign_host_is_denied(self):
        self.assertEqual(self.fetch('/',headers={'Host':'attacker.example'})[0],403)
    def test_unknown_page_is_404(self):self.assertEqual(self.fetch('/no-such-page')[0],404)
    def test_public_status_is_truthful(self):
        status,body,_=self.fetch('/api/status');self.assertEqual(status,200);self.assertIn('unqualified',body);self.assertIn('unavailable',body)

if __name__=='__main__':unittest.main()
