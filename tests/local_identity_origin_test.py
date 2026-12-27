"""DEV-028 actual native loopback identity/preview namespace boundaries."""
import os,subprocess,sys,unittest,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab,free_port
class LocalIdentityOrigins(unittest.TestCase):
 def refuse(self,**options):
  env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_ASSISTANT_RUNNER='off',**options);r=subprocess.run([str(ROOT/'.local/native/control-api')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=5);self.assertNotEqual(r.returncode,0);self.assertIn('Identity host must be an explicit loopback host.' if 'LAB_IDENTITY_HOST' in options else 'Preview origin must be loopback HTTP.',r.stderr+r.stdout)
 def test_01_only_explicit_localhost_or_loopback_identity_hosts_are_allowed(self):
  for host in ['evil.invalid','localhost.evil.invalid','localhost.','127.0.0.2','localhost:18881','user@localhost']:
   with self.subTest(host=host):self.refuse(LAB_IDENTITY_HOST=host)
 def test_02_external_malformed_or_non_http_preview_origins_are_refused(self):
  for origin in ['http://evil.invalid:8787','http://qa.localhost.evil.invalid:8787','https://qa.localhost:8787','http://user:pass@qa.localhost:8787','http://qa.localhost:8787/path','http://qa.localhost:8787#fragment','http://qa.localhost:8787?query=1','http://'+('a'*64)+'.localhost:8787']:
   with self.subTest(origin=origin):self.refuse(LAB_PREVIEW_ORIGIN=origin)
 def test_03_registered_unique_loopback_origin_does_not_allow_another_namespace(self):
  lab=WorkspaceLab();self.addCleanup(lab.close);lab.preview_origin=f'http://owned-{uuid.uuid4().hex[:8]}.localhost:{free_port()}';lab.initialize()
  for origin,expected in [(lab.preview_origin,200),('http://other.localhost:8787',403),('http://evil.invalid',403)]:
   actual,_,_=lab.request('GET','/health/ready',identity=None,headers={'Origin':origin});self.assertEqual(actual,expected)
 def test_04_preview_host_namespace_is_explicit_and_exact(self):
  import http.client,threading
  from dev import PreviewHandler,ThreadingHTTPServer
  class Quiet(PreviewHandler):
   def log_message(self,*args):pass
  server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);server.preview_hostname='owned-preview.localhost';thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
  try:
   for host,expected in [('owned-preview.localhost',200),('other-preview.localhost',403),('evil.invalid',403)]:
    connection=http.client.HTTPConnection('127.0.0.1',server.server_port,timeout=5);connection.request('GET','/login',headers={'Host':host+':'+str(server.server_port)});response=connection.getresponse();response.read();self.assertEqual(response.status,expected);connection.close()
  finally:server.shutdown();thread.join();server.server_close()
if __name__=='__main__':unittest.main(verbosity=2)
