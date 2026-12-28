#!/usr/bin/env python3
"""Loopback asset preview, with optional forwarding to the real native local API."""
from http.client import HTTPConnection, HTTPException
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
import argparse
import json
import re
import subprocess
import sys
from build_artifacts import artifact_lock, recover_site, verify_site
from pages import CONSOLE_NAV

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist'


class PreviewHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def log_request(self, code='-', size='-'):
        # Callback codes, state and invitation data must not enter access logs.
        self.log_message('"%s %s %s" %s %s', self.command, urlsplit(self.path).path,
                         self.request_version, str(code), str(size))

    def end_headers(self):
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        super().end_headers()

    def json_response(self, status, data, head=False):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if not head:
            self.wfile.write(body)

    def local_host(self):
        allowed = [f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}']
        namespace = getattr(self.server, 'preview_hostname', None)
        if isinstance(namespace, str) and re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.localhost', namespace):
            allowed.append(f'{namespace}:{self.server.server_port}')
        return self.headers.get('Host', '') in allowed

    def api_ready(self):
        port = getattr(self.server, 'api_port', None)
        if not port:
            return False
        connection = HTTPConnection('127.0.0.1', port, timeout=2)
        try:
            connection.request('GET', '/health/ready')
            result = connection.getresponse()
            data = result.read()
            return result.status == 200 and json.loads(data).get('ready') is True
        except (OSError, HTTPException, ValueError):
            return False
        finally:
            connection.close()

    def forward_api(self, head=False):
        port = getattr(self.server, 'api_port', None)
        if not port:
            self.json_response(503, {'message': 'Local API forwarding is not enabled in this asset preview. Use the synthetic workspace or start the local stack.'}, head)
            return
        connection = HTTPConnection('127.0.0.1', port, timeout=8)
        try:
            if self.headers.get('Transfer-Encoding'):
                self.json_response(400, {'message': 'Use a bounded Content-Length request.'}, head)
                return
            try:
                length = int(self.headers.get('Content-Length', '0'))
            except ValueError:
                length = -1
            path = unquote(urlsplit(self.path).path)
            device_journal = self.command == 'GET' and re.fullmatch(r'/v1/workspaces/[A-Za-z0-9_.-]{1,64}/environments/[A-Za-z0-9_.-]{1,64}/ocpp201-device/runs/[A-Za-z0-9_.-]{1,128}/journal', path) is not None
            version201 = re.fullmatch(r'/v1/workspaces/[^/]+/environments/[^/]+/ocpp201(?:/.*)?', path) is not None
            mcp = path == '/mcp'
            device_plan = self.command == 'POST' and re.fullmatch(r'/v1/workspaces/[A-Za-z0-9_.-]{1,64}/environments/[A-Za-z0-9_.-]{1,64}/ocpp201-device/plans', path) is not None
            trace_import = re.fullmatch(r'/v1/workspaces/[A-Za-z0-9_.-]{1,64}/environments/[A-Za-z0-9_.-]{1,64}/trace-imports(?:/[a-f0-9-]{36}(?:/(?:review|export))?)?', path) is not None
            maximum = 33554496 if trace_import and self.command == 'POST' and path.endswith('/trace-imports') else 65536 if device_plan else 66560 if mcp else 65536 if version201 else 16384
            if length < 0 or length > maximum:
                self.json_response(413, {'message': 'Request body too large.'}, head)
                return
            if version201 and len(self.headers.get_all('If-Match', [])) > 1:
                self.json_response(400, {'message': 'Use one If-Match header.'}, head)
                return
            data = self.rfile.read(length) if length else None
            if mcp and length > 16384:
                try:
                    message = json.loads(data)
                    selected = isinstance(message, dict) and message.get('method') == 'tools/call' and isinstance(message.get('params'), dict) and message['params'].get('name') == 'protocol201_validate'
                except (ValueError, TypeError):
                    selected = False
                if not selected:
                    self.json_response(413, {'message': 'Request body too large.'}, head)
                    return
            headers = {key: self.headers[key] for key in ('Cookie', 'Content-Type', 'Origin', 'Idempotency-Key', 'If-Match', 'Authorization', 'Accept', 'MCP-Protocol-Version', 'Last-Event-ID', 'X-EVLab-API-Revision') if key in self.headers}
            # The destination is fixed loopback configuration; never accept a target URL from the caller.
            connection.request(self.command, self.path, body=data, headers=headers)
            upstream = connection.getresponse()
            response_limit = 16777216 if device_journal else 33570880 if trace_import else None
            body = upstream.read(response_limit+1) if response_limit else upstream.read()
            if response_limit and len(body) > response_limit:
                self.json_response(503, {'error': {'code': 'DEVICE_JOURNAL_LIMIT', 'message': 'The complete response is unavailable.', 'fieldErrors': {}, 'retryable': False, 'requestId': upstream.getheader('X-Request-Id', '')}}, head)
                return
            self.send_response(upstream.status)
            for key, value in upstream.getheaders():
                if key.lower() in ('content-type', 'content-disposition', 'x-content-type-options', 'set-cookie', 'x-request-id', 'location', 'x-evlab-api-revision', 'retry-after') or device_journal and key.lower() in ('x-evlab-journal-observed-at', 'x-evlab-journal-expires-at'):
                    self.send_header(key, value)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            if not head:
                self.wfile.write(body)
        except (OSError, HTTPException):
            self.json_response(503, {'message': 'The native local API is unavailable. No action was confirmed.'}, head)
        finally:
            connection.close()

    def route(self, head=False):
        path = unquote(urlsplit(self.path).path).rstrip('/') or '/'
        if not self.local_host():
            self.json_response(403, {'message': 'This preview is available only through its loopback origin.'}, head)
            return
        if path == '/api/status':
            available = self.api_ready()
            self.json_response(200, {'mode': 'local-foundation' if available else 'asset-preview',
                                    'runtime': 'Perry native API + WASM preview' if available else 'Perry WASM preview',
                                    'controlApi': 'available' if available else 'unavailable',
                                    'protocolSupport': 'unqualified'}, head)
            return
        if (path == '/mcp' or path.startswith(('/api/auth/', '/api/dev/', '/api/developer/', '/api/public/enquiries', '/v1/'))):
            self.forward_api(head)
            return
        if path.startswith('/api/'):
            self.json_response(503, {'message': 'This local API route is not enabled.'}, head)
            return
        routes = json.loads((DIST / 'routes.json').read_text())
        if path.startswith('/w/'):
            if not getattr(self.server, 'api_port', None):
                self.json_response(503, {'message': 'Local workspace access is not enabled in this asset preview.'}, head)
                return
            routes = json.loads((DIST / 'private-routes.json').read_text())
            sections='|'.join(re.escape(slug) for slug,_,_ in CONSOLE_NAV)
            match = re.fullmatch(r'/w/([A-Za-z0-9-]{1,64})/e/([A-Za-z0-9-]{1,64})/('+sections+r'|ocpp201/(?:models|suites)|stations/[A-Za-z0-9-]{1,64}|runs/[A-Za-z0-9-]{1,64}|sessions/[a-f0-9-]{36}\.[1-9][0-9]{0,18})', path)
            if not match:
                self.json_response(404, {'message': 'Workspace screen not found.'}, head)
                return
            prefix = f'/w/{match[1]}/e/{match[2]}'
            screen = match[3]
            if screen.startswith('stations/') and screen != 'stations/new': screen = 'station-detail'
            if screen.startswith('runs/'): screen = 'run-detail'
            if screen.startswith('sessions/'): screen = 'session-detail'
            template = routes.get('/w/pilot/e/local/' + screen)
            if not template:
                self.json_response(404, {'message': 'Workspace screen not found.'}, head)
                return
            body = (DIST / template).read_text().replace('/w/pilot/e/local', prefix).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            if not head: self.wfile.write(body)
            return
        elif path.startswith('/demo/workspace/stations/') and path != '/demo/workspace/stations/new':
            path = '/demo/workspace/station-detail'
        if path.startswith('/assets/') or path == '/robots.txt':
            candidate = (DIST / path.lstrip('/')).resolve()
            if not candidate.is_relative_to(DIST.resolve()) or not candidate.is_file():
                self.send_error(404)
                return
            self.path = path
        elif path in routes:
            self.path = '/' + routes[path]
        else:
            body = (DIST / '404.html').read_bytes()
            self.send_response(404)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            if not head:
                self.wfile.write(body)
            return
        if head:
            super().do_HEAD()
        else:
            super().do_GET()

    def do_GET(self):
        self.route()

    def do_HEAD(self):
        self.route(True)

    def do_POST(self):
        if not self.local_host():
            self.json_response(403, {'message': 'Unexpected Host.'})
            return
        path = urlsplit(self.path).path
        if (path == '/mcp' or path.startswith(('/api/auth/', '/api/dev/', '/api/developer/', '/api/public/enquiries', '/v1/'))):
            self.forward_api()
        else:
            self.json_response(503, {'message': 'This action is not enabled in the current local slice.'})

    def do_PATCH(self):
        self.do_POST()

    def do_DELETE(self):
        self.do_POST()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8787)
    parser.add_argument('--api-port', type=int)
    parser.add_argument('--no-build', action='store_true')
    args = parser.parse_args()
    if args.api_port is not None and not 1024 <= args.api_port <= 65535:
        parser.error('Invalid local API port')
    if not args.no_build:
        subprocess.run([sys.executable, 'scripts/build.py'], cwd=ROOT, check=True)
    with artifact_lock(ROOT, 'web-build'):
        recover_site(ROOT)
        verify_site(DIST)
    server = ThreadingHTTPServer(('127.0.0.1', args.port), PreviewHandler)
    server.api_port = args.api_port
    print(f'Local website: http://127.0.0.1:{args.port}/\nLocal access: http://127.0.0.1:{args.port}/login\n'
          f'Synthetic workspace: http://127.0.0.1:{args.port}/demo/workspace/overview\n'
          f'Native API forwarding: {"enabled; internal OCPP subset available" if args.api_port else "disabled; synthetic preview only"}.', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
