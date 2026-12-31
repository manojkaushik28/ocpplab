"""Isolated mounted fleet inventory recovery in Chrome with controlled responses and no API service."""
from pathlib import Path
import errno, hashlib, http.server, importlib.util, json, math, mimetypes, os, plistlib
import shutil, socket, subprocess, tempfile, threading, time
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[3]
FIXTURE = Path(__file__).resolve().parent
CHROME = Path('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
ROUTE = '/w/pilot/e/local/stations'
FLOOR = 1024**3

def module(path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    obj = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def require(ok, code):
    if not ok:
        raise RuntimeError(code)

def main():
    require(os.environ.get('EVLAB_FLEET_INVENTORY_ZOOM') == 'root-slot-approved', 'OWNED_PREVIEW_RELEASE_REQUIRED')
    require(shutil.disk_usage(ROOT).free >= FLOOR, 'ONE_GIB_FLOOR_REQUIRED')
    require(CHROME.is_file() and not CHROME.is_symlink(), 'INSTALLED_CHROME_REQUIRED')
    allocator = module(ROOT/'tests/fixtures/native_journal_iam_http/resources.py')
    groups = module(ROOT/'tests/fixtures/offline_trace/qualification/owned-group-v2.py')
    pages = module(ROOT/'scripts/pages.py')
    node = Path(shutil.which('node')).resolve()
    base = ROOT/'.local/qualification'
    base.mkdir(parents=True, exist_ok=True)
    out = Path(tempfile.mkdtemp(prefix='dev047-zoom-', dir=base))
    out.chmod(0o700)
    profile = out/'profile'
    (profile/'Default').mkdir(mode=0o700, parents=True)
    preference = {'partition': {'default_zoom_level': {'x': math.log(2)/math.log(1.2)}}}
    (profile/'Default/Preferences').write_text(json.dumps(preference))
    env = {k: os.environ[k] for k in ['HOME','PATH','TMPDIR','LANG'] if k in os.environ}
    files = [Path(__file__).resolve(), FIXTURE/'browser.mjs', FIXTURE/'build.mjs',
             ROOT/'scripts/pages.py', ROOT/'packages/ui/tokens.css', ROOT/'apps/website/public/site.css',
             ROOT/'apps/website/public/brand/ev-lab-icon-v2.png',
             ROOT/'tests/fixtures/native_journal_iam_http/resources.py',
             ROOT/'tests/fixtures/offline_trace/qualification/owned-group-v2.py']
    pins = {str(p.relative_to(ROOT)): sha(p) for p in files}
    chrome_hash = sha(CHROME)
    children = []
    server = thread = browser = None
    ports = []
    site = out/'site'
    started = time.monotonic()
    failure = None
    stage = 'Build'
    def launch(args):
        child = subprocess.Popen([str(x) for x in args], cwd=ROOT, env=env, stdin=subprocess.DEVNULL,
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        children.append(child)
        return child
    def check(child, seconds):
        end = time.monotonic()+seconds
        while child.poll() is None:
            require(shutil.disk_usage(ROOT).free >= FLOOR and time.monotonic()<end, 'OWNED_BUDGET_REQUIRED')
            time.sleep(.1)
        require(child.returncode == 0, 'CHILD_FAILED')
    try:
        check(launch([node,FIXTURE/'build.mjs',out]),15)
        pins.update(json.loads((out/'sources.json').read_text()))
        assets = site/'assets'
        (assets/'brand').mkdir()
        shutil.copyfile(ROOT/'apps/website/public/brand/ev-lab-icon-v2.png',assets/'brand/ev-lab-icon.png')
        shutil.copyfile(ROOT/'packages/ui/tokens.css',assets/'tokens.css')
        (assets/'site.css').write_text((ROOT/'apps/website/public/site.css').read_text())
        (site/'workspace.html').write_text(pages.document('Fleet inventory','Controlled fleet inventory recovery',pages.console_page('stations'),console=True))
        (site/'station.html').write_text(pages.document('Station detail','Controlled inventory handoff',pages.console_page('station-detail'),console=True))
        served = {ROUTE:site/'workspace.html',ROUTE+'/station-one':site/'station.html'}
        served.update({'/'+str(p.relative_to(site)):p for p in assets.rglob('*') if p.is_file()})
        manifest = {name:sha(path) for name,path in served.items()}
        (out/'site-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
        class Static(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                back = ROUTE+'?source=All&q=LAB'
                handoff = ROUTE+'/station-one?inventoryReturn='+quote(back,safe='')
                key = ROUTE if self.path==back else ROUTE+'/station-one' if self.path==handoff else self.path
                path = served.get(key)
                if not path or sha(path) != manifest[key]:
                    self.send_error(404)
                    return
                data = path.read_bytes()
                self.send_response(200)
                self.send_header('Content-Type',mimetypes.guess_type(path)[0] or 'application/octet-stream')
                self.send_header('Cache-Control','no-store')
                self.send_header('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'")
                self.send_header('Content-Length',str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            def log_message(self,*args):
                pass
        stage = 'OwnedLoopback'
        blocked = set(range(61000,64001)) | set(allocator.NORMAL_EXCLUDED_PORTS)
        preview = allocator.free_port(blocked)
        debug = allocator.free_port(blocked | {preview})
        ports = [preview,debug]
        server = http.server.ThreadingHTTPServer(('127.0.0.1',preview),Static)
        thread = threading.Thread(target=server.serve_forever,kwargs={'poll_interval':.1},daemon=True)
        thread.start()
        require(shutil.disk_usage(ROOT).free >= FLOOR + 64*1024**2, 'BROWSER_HEADROOM_REQUIRED')
        stage = 'Browser'
        browser = launch([CHROME,'--headless=new','--window-size=1280,900','--remote-debugging-port='+str(debug),
                          '--remote-debugging-address=127.0.0.1','--user-data-dir='+str(profile),
                          '--no-first-run','--no-default-browser-check','--disable-background-networking',
                          '--disable-component-update','--disable-sync','--disable-default-apps',
                          '--disable-extensions','--metrics-recording-only',
                          '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','about:blank'])
        check(launch([node,FIXTURE/'browser.mjs',preview,debug,out]),45)
        require(json.loads((out/'browser.json').read_text())['passed'], 'BROWSER_CHECKS_REQUIRED')
        require(all(sha(path)==manifest[name] for name,path in served.items()), 'FROZEN_SOURCE_REQUIRED')
        stage = 'Complete'
    except Exception as exc:
        failure = type(exc).__name__
    finally:
        results = [groups.finish_owned_group(p) for p in reversed(children)]
        if server:
            if thread and thread.is_alive():
                server.shutdown()
                thread.join(timeout=2)
            server.server_close()
        closed = []
        for port in ports:
            with socket.socket() as probe:
                probe.settimeout(.3)
                closed.append(probe.connect_ex(('127.0.0.1',port))==errno.ECONNREFUSED)
        clean = all(r['gone'] and r['mainExited'] for r in results) and all(closed) and not (thread and thread.is_alive())
        if clean:
            shutil.rmtree(profile)
        stable = all(sha(ROOT/name)==digest for name,digest in pins.items()) and sha(CHROME)==chrome_hash
        body = json.loads((out/'browser.json').read_text()) if (out/'browser.json').exists() else None
        complete = failure is None and clean and stable and not profile.exists()
        report = {'format':'dev047-mounted-fleet-inventory-zoom@1','passed':complete,'stage':stage,'failure':failure,
                  'elapsedSeconds':round(time.monotonic()-started,3),'sourcePins':pins,'sourceUnchanged':stable,
                  'chrome':plistlib.loads(Path('/Applications/Google Chrome.app/Contents/Info.plist').read_bytes())['CFBundleShortVersionString'],
                  'zoomPreference':preference,'screen':[1280,900],'body':body,'groups':results,
                  'portsClosed':closed,'profileRemoved':not profile.exists(),'controlledResponses':True,
                  'notRun':['NativeApi','Database','RealIdentity','WorkerExecution','RealStations','RealAuthorization','FullAccessibility']}
        (out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
        print(json.dumps({'passed':complete,'stage':stage,'report':str(out/'report.json'),'clean':clean}),flush=True)
        if not complete:
            raise SystemExit(1)

if __name__ == '__main__':
    main()
