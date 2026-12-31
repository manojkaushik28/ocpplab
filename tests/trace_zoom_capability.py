"""One bounded installed-Chrome unpacked-extension/static-loopback capability.

No API/PG/raw trace/product/site or normal-profile changes. No replacement
browser, package installation, feature-policy bypass or fake zoom fallback.
"""
from pathlib import Path
import errno,hashlib,http.server,importlib.util,json,os,plistlib,shutil,socket,subprocess,tempfile,threading,time
ROOT=Path(__file__).resolve().parents[1];CHROME=Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest()
def module(name,path):
 s=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
def main():
 if os.environ.get('EVLAB_TRACE_ZOOM_CAPABILITY')!='root-slot-approved':raise SystemExit('Explicit owned static zoom capability release required.')
 if shutil.disk_usage(ROOT).free<1024**3:raise RuntimeError('ONE_GIB_REQUIRED')
 allocator=module('zoom_allocator',ROOT/'tests/fixtures/native_journal_iam_http/resources.py');groups=module('zoom_groups',ROOT/'tests/fixtures/offline_trace/qualification/owned-group-v2.py');protection=module('zoom_protection',ROOT/'tests/mounted_validated_trace_test.py');before=protection.protected();assert len(before)>=164
 blocked=set(range(61000,64001))|set(allocator.NORMAL_EXCLUDED_PORTS);port=allocator.free_port(blocked);debug=allocator.free_port(blocked|{port});origin=f'http://127.0.0.1:{port}';url=origin+'/probe';out=Path(tempfile.mkdtemp(prefix='trace-zoom-capability-',dir=ROOT/'.local/qualification'));out.chmod(0o700);profile=out/'profile';profile.mkdir(mode=0o700);extension=out/'extension';extension.mkdir(mode=0o700)
 manifest={'manifest_version':3,'name':'EVLab owned zoom capability','version':'1.0','host_permissions':[origin+'/*'],'background':{'service_worker':'worker.js'}};(extension/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n');worker=(ROOT/'tests/fixtures/trace_zoom_capability/worker.js').read_text();assert worker.count('__OWN_URL__')==1;(extension/'worker.js').write_text(worker.replace('__OWN_URL__',url))
 class Handler(http.server.BaseHTTPRequestHandler):
  def do_GET(self):
   if self.path not in {'/probe','/favicon.ico'}:self.send_error(404);return
   body=b'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font:16px system-ui;margin:16px}.box{width:800px;max-width:100%;overflow-wrap:anywhere}input{max-width:100%;box-sizing:border-box}</style><main id="owned-zoom-probe"><h1>Owned static zoom capability</h1><p class="box">No product data, raw trace, authentication, network script, storage or provider is used on this page.</p><label>Owned input<input aria-label="Owned static input"></label><button>Owned button</button></main>'
   self.send_response(200);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'none'");self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
  def log_message(self,*_):pass
 server=http.server.ThreadingHTTPServer(('127.0.0.1',port),Handler);thread=threading.Thread(target=server.serve_forever,kwargs={'poll_interval':.1},daemon=True);thread.start();env={k:v for k,v in os.environ.items()if k in {'PATH','HOME','TMPDIR','LANG','LC_ALL'}};children=[];logs=[];started=time.monotonic();failure=None;body=None;source_files=[Path(__file__).resolve(),ROOT/'tests/trace_zoom_capability.mjs',ROOT/'tests/fixtures/trace_zoom_capability/worker.js'];pins={str(p.relative_to(ROOT)):sha(p)for p in source_files};chrome_hash=sha(CHROME)
 def launch(command,name):
  f=(out/(name+'.log')).open('x');os.chmod(f.name,0o600);logs.append(f);p=subprocess.Popen([str(v)for v in command],cwd=ROOT,env=env,stdout=f,stderr=subprocess.STDOUT,start_new_session=True);children.append(p);return p
 try:
  launch([CHROME,'--headless=new',f'--remote-debugging-port={debug}','--remote-debugging-address=127.0.0.1',f'--user-data-dir={profile}',f'--load-extension={extension}','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps','--metrics-recording-only','--window-size=1280,900','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','about:blank'],'chrome')
  private=out/'input.json';private.write_text(json.dumps({'port':port,'debugPort':debug,'url':url,'output':str(out)}));private.chmod(0o600);node=launch([Path(shutil.which('node')).resolve(),ROOT/'tests/trace_zoom_capability.mjs',private],'node');node.wait(timeout=45);body=json.loads((out/'zoom-body-report.json').read_text());assert node.returncode==0 and body['status']in {'Passed','NotRun'}
 except BaseException as e:failure=type(e).__name__
 finally:
  results=[groups.finish_owned_group(p)for p in reversed(children)];server.shutdown();server.server_close();thread.join(timeout=2);gone=all(v['gone']and v['mainExited']for v in results)
  for f in logs:f.close()
  log=(out/'chrome.log').read_text(errors='replace')if(out/'chrome.log').exists()else'';flag_blocked=('--load-extension is not allowed'in log or 'load-extension is not allowed'in log)
  closed={}
  for name,value in [('static',port),('debug',debug)]:
   with socket.socket()as s:s.settimeout(.3);closed[name]=s.connect_ex(('127.0.0.1',value))==errno.ECONNREFUSED
  if gone and all(closed.values()):shutil.rmtree(profile);(out/'input.json').unlink(missing_ok=True)
  stable=before==protection.protected()and all(sha(ROOT/name)==h for name,h in pins.items())and sha(CHROME)==chrome_hash;okay=failure is None and gone and all(closed.values())and not thread.is_alive()and stable and not profile.exists()
  result={'status':body['status']if okay and body else'Failed','failure':failure,'seconds':round(time.monotonic()-started,3),'body':body,'installedChrome':plistlib.loads(Path('/Applications/Google Chrome.app/Contents/Info.plist').read_bytes()).get('CFBundleShortVersionString'),'unpackedFlagBlockedWarningObserved':flag_blocked,'cleanup':{'groups':results,'groupsGone':gone,'portsClosed':closed,'staticThreadGone':not thread.is_alive(),'profileRemoved':not profile.exists(),'privateInputRemoved':not(out/'input.json').exists()},'sourcePins':pins,'protectedCount':len(before),'sourceProtectedChromeUnchanged':stable,'manifest':manifest,'extensionSourceSha256':sha(extension/'worker.js'),'chromeSha256':chrome_hash,'hypothesis':'ExactOwnedMV3ServiceWorkerTabsSetZoomAutomaticPerTab','productServices':0,'normalProfileTouched':False,'notRun':['ProductUI200Percent','ATOrWCAG','OSWideEgress']};p=out/'report.json';p.write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'status':result['status'],'report':str(p),'sha256':sha(p),'flagBlocked':flag_blocked,'cleanupOkay':okay}))
 if not okay:raise SystemExit(1)
if __name__=='__main__':main()
