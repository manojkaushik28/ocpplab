"""Actual loopback HTTP proxy tests; upstream is a transport recorder, not the API."""
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import json,sys,threading,unittest
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from dev import PreviewHandler
class Upstream(BaseHTTPRequestHandler):
 records=[]
 def log_message(self,*args):pass
 def do_POST(self):
  data=self.rfile.read(int(self.headers.get('Content-Length','0')))
  row={'path':self.path,'bytes':len(data),'ifMatch':self.headers.get('If-Match'),'key':self.headers.get('Idempotency-Key'),'revision':self.headers.get('X-EVLab-API-Revision'),'host':self.headers.get('Host'),'unreviewed':self.headers.get('X-Unreviewed')}
  self.records.append(row);raw=json.dumps(row).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(raw)));self.send_header('X-EVLab-API-Revision','local-v1.27');self.end_headers();self.wfile.write(raw)
class QuietPreview(PreviewHandler):
 def log_message(self,*args):pass
class Proxy201Http(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.upstream=ThreadingHTTPServer(('127.0.0.1',0),Upstream);cls.preview=ThreadingHTTPServer(('127.0.0.1',0),QuietPreview);cls.preview.api_port=cls.upstream.server_port
  cls.threads=[threading.Thread(target=server.serve_forever,daemon=True) for server in [cls.upstream,cls.preview]]
  for thread in cls.threads:thread.start()
  cls.base='/v1/workspaces/owned/environments/local';cls.origin='http://127.0.0.1:'+str(cls.preview.server_port)
 @classmethod
 def tearDownClass(cls):
  for server in [cls.preview,cls.upstream]:server.shutdown();server.server_close()
  for thread in cls.threads:thread.join()
 def request(self,path,body=b'{}',headers=None):
  connection=HTTPConnection('127.0.0.1',self.preview.server_port,timeout=5)
  try:
   connection.request('POST',path,body,{'Content-Type':'application/json','Origin':self.origin,**(headers or {})});response=connection.getresponse();return response.status,dict(response.getheaders()),json.loads(response.read())
  finally:connection.close()
 def test_exact_quoted_revision_key_and_catalog_header_reach_fixed_upstream(self):
  path=self.base+'/ocpp201/stations/owned-station/rebind';status,headers,row=self.request(path,headers={'If-Match':'"12"','Idempotency-Key':'owned-original','X-EVLab-API-Revision':'local-v1.27','X-Unreviewed':'must-not-forward'})
  self.assertEqual(status,200);self.assertEqual((row['ifMatch'],row['key'],row['revision']),('"12"','owned-original','local-v1.27'));self.assertEqual(row['path'],path);self.assertIsNone(row['unreviewed']);self.assertEqual(row['host'],'127.0.0.1:'+str(self.upstream.server_port));self.assertEqual(headers['X-EVLab-API-Revision'],'local-v1.27')
 def test_duplicate_revision_headers_are_refused_before_any_upstream_request(self):
  before=len(Upstream.records);connection=HTTPConnection('127.0.0.1',self.preview.server_port,timeout=5)
  try:
   connection.putrequest('POST',self.base+'/ocpp201/stations/owned-station/archive');connection.putheader('Content-Type','application/json');connection.putheader('Content-Length','2');connection.putheader('If-Match','"1"');connection.putheader('if-match','"2"');connection.endheaders(b'{}');response=connection.getresponse();self.assertEqual(response.status,400);response.read()
  finally:connection.close()
  self.assertEqual(len(Upstream.records),before)
 def test_201_body_bound_is_65536_bytes_and_legacy_bound_stays_16384(self):
  for path,limit in [(self.base+'/ocpp201/protocol/validate',65536),(self.base+'/models',16384)]:
   with self.subTest(path=path):
    raw=json.dumps({'x':'x'*(limit-8)},separators=(',',':')).encode();self.assertEqual(len(raw),limit);status,_,row=self.request(path,raw);self.assertEqual(status,200);self.assertEqual(row['bytes'],limit)
    before=len(Upstream.records);self.assertEqual(self.request(path,raw+b' ')[0],413);self.assertEqual(len(Upstream.records),before)
 def test_large_mcp_envelopes_are_limited_to_the_selected_non_dispatching_tool(self):
  for name,expected in [('protocol201_validate',200),('protocol_validate',413),('runs_get',413)]:
   body=json.dumps({'jsonrpc':'2.0','id':1,'method':'tools/call','params':{'name':name,'arguments':{'body':{'x':'x'*20000}}}},separators=(',',':')).encode();before=len(Upstream.records);status,_,_=self.request('/mcp',body);self.assertEqual(status,expected);self.assertEqual(len(Upstream.records),before+(expected==200))
  for body in [b'x'*20000,json.dumps({'method':'tools/call','params':{'name':'protocol201_validate'},'padding':'x'*66560}).encode()]:
   before=len(Upstream.records);self.assertEqual(self.request('/mcp',body)[0],413);self.assertEqual(len(Upstream.records),before)
if __name__=='__main__':unittest.main()
