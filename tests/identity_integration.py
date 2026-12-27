"""Real local Keycloak/OIDC and Perry API qualification. No mocked identity tokens.
Creates temporary identity fixtures via the local admin API and removes them after tests.
Application test records are left in the explicitly isolated test database.
"""
import base64
import hashlib
import hmac
from http.cookiejar import CookieJar, DefaultCookiePolicy
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import secrets
import socket
import struct
import subprocess
import sys
import time
import unittest
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit, parse_qs, urljoin
from urllib.request import Request, urlopen, build_opener, HTTPCookieProcessor, HTTPRedirectHandler
import uuid
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import identity as identity_setup
import local_db

BROWSER_ORIGIN = os.environ.get('LAB_IDENTITY_TEST_ORIGIN', 'http://127.0.0.1:8787')
CALLBACK_URL = BROWSER_ORIGIN + '/auth/callback'
MAIL_ORIGIN = f'http://127.0.0.1:{identity_setup.MAIL_PORT}'


class Form(HTMLParser):
    def __init__(self, html):
        super().__init__(); self.action = ''; self.fields = {}; self.links = []; self.feed(html)
    def handle_starttag(self, tag, attrs):
        value = dict(attrs)
        if tag == 'a' and value.get('href'): self.links.append(value['href'])
        if tag == 'form' and value.get('action'): self.action = value['action']
        if tag == 'input' and value.get('name'): self.fields[value['name']] = value.get('value', '')
    def handle_data(self, data):
        pass


class Callback(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if newurl.startswith(CALLBACK_URL): return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class IdentityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.admin = identity_setup.admin_token()
        cls.users = []
        cls.realm = '/admin/realms/' + identity_setup.REALM
        cls.issuer = identity_setup.BASE + '/realms/' + identity_setup.REALM
        local_db.migrate('ev_charging_lab_test')
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0)); cls.port = sock.getsockname()[1]
        cls.origin = f'http://127.0.0.1:{cls.port}'
        env = dict(os.environ, LAB_MODE='local', LAB_AUTH_MODE='keycloak', LAB_DB_NAME='ev_charging_lab_test',
                   LAB_API_PORT=str(cls.port), LAB_RUNNER='on', LAB_RETENTION='off',LAB_ASSISTANT_RUNNER='off',LAB_ASSISTANT_CONFIG=str(ROOT/'.local/native/missing-test-assistant-config.json'))
        cls.process = subprocess.Popen([str(ROOT / '.local/native/control-api')], cwd=ROOT, env=env,
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(80):
            try:
                cls.api('GET', '/health/ready'); break
            except OSError: time.sleep(.1)
        else: raise RuntimeError('Identity test API did not start.')

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate(); cls.process.wait(timeout=5)
        for user in cls.users:
            identity_setup.http(cls.realm + '/users/' + user, 'DELETE', token=identity_setup.admin_token())

    @classmethod
    def api(cls, method, path, token=None, value=None, key=None):
        headers = {'Origin': cls.origin}
        if path == '/mcp': headers.update(Accept='application/json, text/event-stream', **{'MCP-Protocol-Version':'2025-11-25'})
        if token: headers['Authorization'] = 'Bearer ' + token
        if key: headers['Idempotency-Key'] = key
        raw = None
        if value is not None: headers['Content-Type'] = 'application/json'; raw = json.dumps(value).encode()
        try:
            result = urlopen(Request(cls.origin + path, data=raw, headers=headers, method=method), timeout=10)
        except HTTPError as error: result = error
        raw = result.read()
        return result.status, json.loads(raw) if raw else None

    @classmethod
    def fixture(cls, verified=True):
        username = 'it-' + uuid.uuid4().hex + '@example.test'
        password = secrets.token_urlsafe(24)
        identity_setup.http(cls.realm + '/users', 'POST', {'username': username, 'email': username,
            'firstName': 'Integration', 'lastName': 'Fixture', 'enabled': True, 'emailVerified': verified,
            'credentials': [{'type': 'password', 'value': password, 'temporary': False}]}, cls.admin)
        user = identity_setup.http(cls.realm + '/users?username=' + username, token=cls.admin)[0]['id']
        cls.users.append(user)
        return {'id': user, 'username': username, 'password': password}

    @classmethod
    def login(cls, fixture, level='1'):
        """Exercise actual Authorization Code + PKCE and Keycloak-hosted MFA forms."""
        verifier = secrets.token_urlsafe(48)
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
        state = secrets.token_urlsafe(24)
        url = cls.issuer + '/protocol/openid-connect/auth?' + urlencode({
            'client_id': 'evlab-browser', 'redirect_uri': CALLBACK_URL,
            'response_type': 'code', 'scope': 'openid email profile', 'state': state,
            'nonce': secrets.token_urlsafe(24), 'code_challenge': challenge, 'code_challenge_method': 'S256',
            'acr_values': level})
        # Browsers treat localhost as trustworthy and send Keycloak Secure cookies.
        # This HTTP-only test client targets this isolated loopback issuer exclusively.
        opener = build_opener(HTTPCookieProcessor(CookieJar(DefaultCookiePolicy(secure_protocols=('https', 'wss', 'http')))), Callback())
        response = opener.open(url); html = response.read().decode()
        form = Form(html)
        if 'username' not in form.fields: raise AssertionError('Expected Keycloak credential form.')
        form.fields.update(username=fixture['username'], password=fixture['password'])
        try:
            response = opener.open(Request(form.action, data=urlencode(form.fields).encode()))
            html = response.read().decode()
            if 'totpSecret' in html:
                form = Form(html); secret = form.fields['totpSecret']
                code = cls.otp(secret)
                form.fields.update(totp=code, userLabel='Integration authenticator')
                response = opener.open(Request(form.action, data=urlencode(form.fields).encode()))
                html = response.read().decode()
            # Required-action enrollment may render a confirmation form.
            if '<form' in html:
                import re
                message = re.findall(r'<[^>]*(?:kc-feedback-text|pf-v5-c-alert__title)[^>]*>(.*?)<',html,re.S)
                raise AssertionError('Login stopped at a Keycloak form: ' + str(list(Form(html).fields)) + str(message))
            raise AssertionError('Expected authorization callback.')
        except HTTPError as callback:
            if callback.code != 302:
                text = callback.read().decode()
                import re
                messages = re.findall(r'<[^>]*(?:kc-feedback-text|pf-v5-c-alert__title|kc-error-message)[^>]*>(.*?)<', text, re.S)
                raise AssertionError('Keycloak login response HTTP ' + str(callback.code) + ': ' + str(messages))
            location = callback.headers['Location']
        query = parse_qs(urlsplit(location).query)
        if query.get('state') != [state] or 'code' not in query: raise AssertionError('Authorization did not return a matching code.')
        tokens = identity_setup.http('/realms/' + identity_setup.REALM + '/protocol/openid-connect/token', 'POST', form={
            'grant_type': 'authorization_code', 'client_id': 'evlab-browser', 'code': query['code'][0],
            'redirect_uri': CALLBACK_URL, 'code_verifier': verifier})
        return tokens

    @staticmethod
    def otp(secret):
        # Keycloak's hidden enrollment field is the raw secret; the displayed
        # authenticator key is its Base32 representation. Never log either.
        key = secret.encode()
        digest = hmac.new(key, struct.pack('>Q', int(time.time())//30), hashlib.sha1).digest()
        offset = digest[-1] & 15
        return str((struct.unpack('>I', digest[offset:offset+4])[0] & 0x7fffffff) % 1000000).zfill(6)

    def test_01_real_account_and_tenant_isolation(self):
        alice = self.fixture(); tokens = self.login(alice)
        token = tokens['access_token']
        status, session = self.api('GET', '/api/auth/session', token)
        self.assertEqual(status, 200, session)
        self.assertNotEqual(session['identity'], 'admin')
        self.assertEqual(self.api('GET', '/v1/workspaces', token)[1]['items'], [])
        form = {'organizationName': 'Identity integration', 'workspaceName': 'Real tenant lab', 'entityType': 'company', 'country': 'IN'}
        self.assertEqual(self.api('POST', '/v1/organizations', token, form, 'onboard-1')[1]['error']['code'], 'MFA_REQUIRED')
        strong = self.login(alice, '2')['access_token']
        status, session = self.api('GET', '/api/auth/session', strong)
        self.assertEqual(status, 200, session); self.assertEqual(session['acr'], '2')
        status, org = self.api('POST', '/v1/organizations', strong, form, 'onboard-1')
        self.assertEqual(status, 201, org)
        self.assertEqual(self.api('POST', '/v1/organizations', strong, form, 'onboard-1')[1], org)
        self.assertEqual(self.api('POST', '/v1/organizations', strong, {**form, 'country': 'US'}, 'onboard-1')[0], 409)
        base = f'/v1/workspaces/{org["workspaceId"]}/environments/local'
        self.assertEqual(self.api('GET', base, strong)[0], 200)
        self.assertEqual(len(self.api('GET', base + '/models', strong)[1]['items']), 1)
        self.assertEqual(len(self.api('GET', base + '/suites', strong)[1]['items']), 1)
        self.assertEqual(self.api('GET', base, token)[1]['error']['code'], 'MFA_REQUIRED')
        bob = self.fixture(); other = self.login(bob)['access_token']
        self.assertEqual(self.api('GET', base, other)[0], 404)
        self.assertEqual(self.api('GET', '/v1/workspaces', other)[1]['items'], [])
        self.assertEqual(self.api('GET', '/v1/workspaces/pilot/environments/local', strong)[0], 404)
        # Actual station/run/evidence in the new tenant, not the seeded pilot.
        station = self.api('POST',base+'/stations',strong,{'identity':'TENANT-001','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},'tenant-station')[1]
        status, run = self.api('POST',base+'/runs',strong,{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':1},'tenant-run')
        self.assertEqual(status,202,run)
        for _ in range(100):
            result = self.api('GET',base+'/runs/'+run['id'],strong)[1]
            if result['state'] not in ('Running','Queued'): break
            time.sleep(.1)
        self.assertEqual(result['state'],'Passed',result)
        self.assertNotIn('authority',result['snapshot'])
        self.assertEqual(self.api('GET',base+'/runs/'+run['id']+'/report',strong)[0],200)
        credential_input={'name':'Real SDK and MCP integration','scopes':['read','write','export'],'expiresAt':__import__('datetime').datetime.fromtimestamp(time.time()+3600,__import__('datetime').timezone.utc).isoformat()}
        status, grant = self.api('POST',base+'/credentials',strong,credential_input)
        self.assertEqual(status,201,grant)
        service = grant['token']
        self.assertEqual(self.api('GET',base,service)[1]['role'],'Operator')
        self.assertEqual(self.api('GET',base+'/members',service)[0],403)
        self.assertEqual(self.api('POST',base+'/credentials',service,credential_input)[0],403)
        self.assertEqual(self.api('GET','/v1/workspaces/foreign/environments/private',service)[0],404)
        metadata=self.api('GET',base+'/credentials',strong)[1]['items'][0]
        self.assertNotIn('token',metadata);self.assertNotIn('token_hash',metadata)
        # Both SDKs consume the same real scoped service credential.
        sys.path.insert(0,str(ROOT/'packages/clients/python'))
        from evcharginglab import Client,LabError,require_complete_pass
        client=Client(base_url=self.origin,token=service,workspace_id=org['workspaceId'],environment_id='local')
        self.assertTrue(client.stations.list()['items'])
        self.assertEqual(sum(len(page['items']) for page in client.pages('stations.list',limit=1)),1)
        require_complete_pass(client.runs.wait(run['id'],timeout_seconds=5))
        self.assertEqual(client.runs.report(run['id'])['gate'],'Passed')
        self.assertIn('<testsuites>',client.runs.report(run['id'],format='junit'))
        env=dict(os.environ,EVLAB_TOKEN=service,EVLAB_WORKSPACE_ID=org['workspaceId'],EVLAB_ENVIRONMENT_ID='local',EVLAB_BASE_URL=self.origin,EVLAB_RUN_ID=run['id'])
        result=subprocess.run(['node','tests/sdk_integration.mjs'],cwd=ROOT,env=env,capture_output=True,text=True,timeout=15)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)
        result=subprocess.run([str(ROOT/'.local/native/lab'),'auth','status','--port',str(self.port)],env=env,cwd=ROOT,capture_output=True,text=True,timeout=10)
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertEqual(json.loads(result.stdout)['credentialSource'],'environment')
        result=subprocess.run([str(ROOT/'.local/native/lab'),'call','--operation','stations.list','--port',str(self.port)],env=env,cwd=ROOT,capture_output=True,text=True,timeout=10)
        self.assertEqual(result.returncode,0,result.stderr);self.assertTrue(json.loads(result.stdout)['items'])
        status,rpc=self.api('POST','/mcp',service,{'jsonrpc':'2.0','id':1,'method':'initialize','params':{'protocolVersion':'2025-11-25','capabilities':{},'clientInfo':{'name':'Integration','version':'1'}}})
        self.assertEqual(status,200,rpc);self.assertEqual(rpc['result']['protocolVersion'],'2025-11-25')
        self.assertEqual(self.api('POST','/mcp',service,{'jsonrpc':'2.0','method':'notifications/initialized'})[0],202)
        tools=self.api('POST','/mcp',service,{'jsonrpc':'2.0','id':2,'method':'tools/list'})[1]['result']['tools']
        self.assertIn('stations_list',[t['name'] for t in tools]);self.assertNotIn('runs_create',[t['name'] for t in tools])
        rpc=self.api('POST','/mcp',service,{'jsonrpc':'2.0','id':3,'method':'tools/call','params':{'name':'stations_list','arguments':{}}})[1]
        self.assertFalse(rpc['result']['isError'],rpc);self.assertTrue(rpc['result']['structuredContent']['items'])
        self.assertIn('error',self.api('POST','/mcp',service,{'jsonrpc':'2.0','id':4,'method':'tools/call','params':{'name':'runs_create','arguments':{}}})[1])
        readonly=self.api('POST',base+'/credentials',strong,{**credential_input,'name':'Read only','scopes':['read']})[1]
        self.assertEqual(self.api('POST',base+'/stations',readonly['token'],{'identity':'FORBIDDEN','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},'no-write')[0],403)
        self.assertEqual(self.api('GET',base+'/runs/'+run['id']+'/report',readonly['token'])[0],403)
        rotated=self.api('POST',base+'/credentials/'+grant['id']+'/rotate',strong,{})[1]
        self.assertEqual(self.api('GET',base,service)[0],401)
        self.assertEqual(self.api('GET',base,rotated['token'])[0],200)
        self.assertEqual(self.api('POST',base+'/credentials/'+grant['id']+'/revoke',strong,{})[0],200)
        self.assertEqual(self.api('GET',base,rotated['token'])[0],401)
        self.assertEqual(self.api('POST','/mcp',rotated['token'],{'jsonrpc':'2.0','id':5,'method':'tools/list'})[0],401)
        status, invitation = self.api('POST',base+'/invitations',strong,{'email':bob['username'],'role':'Operator'})
        self.assertEqual(status,201,invitation)
        self.assertEqual(invitation['delivery'],'link-only')
        self.assertEqual(self.api('POST','/v1/invitations/accept',strong,{'token':invitation['token']})[0],404)
        self.assertEqual(self.api('POST','/v1/invitations/accept',other,{'token':invitation['token']})[0],200)
        self.assertEqual(self.api('GET',base,other)[1]['role'],'Operator')
        self.assertEqual(self.api('GET',base+'/members',other)[0],403)
        members = self.api('GET',base+'/members',strong)[1]['members']
        owner = next(m for m in members if m['id'] == session['identity'])
        self.assertEqual(self.api('PATCH',base+'/members/'+owner['id'],strong,{'role':'Viewer','active':True,'revision':owner['revision']})[1]['error']['code'],'LAST_ADMINISTRATOR')
        member = next(m for m in members if m['email'] == bob['username'])
        update = {'role':'Viewer','active':True,'revision':member['revision']}
        self.assertEqual(self.api('PATCH',base+'/members/'+member['id'],strong,update)[0],200)
        self.assertEqual(self.api('PATCH',base+'/members/'+member['id'],strong,update)[0],409)
        self.assertEqual(self.api('POST',base+'/stations',other,{'identity':'DENIED','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},'viewer-write')[0],403)
        pending = self.api('POST',base+'/invitations',strong,{'email':bob['username'],'role':'Administrator'})[1]
        self.assertEqual(self.api('POST','/v1/invitations/accept',other,{'token':pending['token']})[1]['error']['code'],'MFA_REQUIRED')
        self.assertEqual(self.api('POST',base+'/invitations/'+pending['id']+'/revoke',strong,{})[0],200)
        self.assertEqual(self.api('POST','/v1/invitations/accept',other,{'token':pending['token']})[0],404)
        self.assertEqual(self.api('PATCH',base+'/members/'+member['id'],strong,{'role':'Viewer','active':False,'revision':member['revision']+1})[0],200)
        self.assertEqual(self.api('GET',base,other)[0],404)
        identity_setup.http(self.realm + '/users/' + alice['id'] + '/logout', 'POST', token=self.admin)
        self.assertEqual(self.api('GET', base, strong)[0], 401)

    def test_02_public_registration_verification_and_recovery(self):
        username = 'signup-' + uuid.uuid4().hex + '@example.test'
        password = secrets.token_urlsafe(24)
        verifier = secrets.token_urlsafe(48)
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
        params = {'client_id':'evlab-browser','redirect_uri':CALLBACK_URL,
                  'response_type':'code','scope':'openid email profile','code_challenge':challenge,'code_challenge_method':'S256'}
        opener = build_opener(HTTPCookieProcessor(CookieJar(DefaultCookiePolicy(secure_protocols=('https','wss','http')))),Callback())
        response = opener.open(self.issuer+'/protocol/openid-connect/registrations?'+urlencode(params))
        form = Form(response.read().decode())
        form.fields.update(email=username,firstName='Signup',lastName='Integration',password=password)
        form.fields['password-confirm'] = password
        response = opener.open(Request(form.action,data=urlencode(form.fields).encode()))
        html = response.read().decode()
        users = identity_setup.http(self.realm+'/users?username='+username,token=self.admin)
        self.assertEqual(len(users),1,'Public signup did not create the account.')
        user = users[0]; self.users.append(user['id'])
        self.assertFalse(user['emailVerified'])
        self.assertEqual(self.api('GET','/v1/workspaces')[0],401)
        verification = self.mail_link(username,'/login-actions/action-token')
        # Keycloak 26.8 verifies email before asking a public registrant
        # to set a password. Exercise that supported sequence.
        response = opener.open(verification)
        setup = Form(response.read().decode())
        self.assertIn('password-new',setup.fields)
        setup.fields.update({'password-new':password,'password-confirm':password})
        try: opener.open(Request(setup.action,data=urlencode(setup.fields).encode()))
        except HTTPError as error: self.assertEqual(error.code,302)
        current = identity_setup.http(self.realm+'/users/'+user['id'],token=self.admin)
        self.assertTrue(current['emailVerified'])
        fixture = {'id':user['id'],'username':username,'password':password}
        token = self.login(fixture)['access_token']
        self.assertEqual(self.api('GET','/api/auth/session',token)[0],200)
        self.assertEqual(self.api('GET','/v1/workspaces',token)[1]['items'],[])
        # Exercise the supported password-recovery UI and its actual local mail.
        opener = build_opener(HTTPCookieProcessor(CookieJar(DefaultCookiePolicy(secure_protocols=('https','wss','http')))),Callback())
        page = opener.open(self.issuer+'/protocol/openid-connect/auth?'+urlencode(params)).read().decode()
        forgot = next(link for link in Form(page).links if '/reset-credentials' in link)
        form = Form(opener.open(urljoin(identity_setup.BASE,forgot)).read().decode()); form.fields['username'] = username
        opener.open(Request(form.action,data=urlencode(form.fields).encode())).read()
        recovery = self.mail_link(username,'/login-actions/action-token',exclude=verification)
        form = Form(opener.open(recovery).read().decode())
        replacement = secrets.token_urlsafe(24)
        form.fields.update({'password-new':replacement,'password-confirm':replacement})
        try: opener.open(Request(form.action,data=urlencode(form.fields).encode()))
        except HTTPError as error: self.assertEqual(error.code,302)
        fixture['password'] = replacement
        self.assertEqual(self.api('GET','/api/auth/session',self.login(fixture)['access_token'])[0],200)

    @classmethod
    def mail_link(cls,email,match,exclude=None):
        for _ in range(50):
            messages = json.load(urlopen(MAIL_ORIGIN + '/api/v1/messages'))['messages']
            for message in messages:
                if not any(to['Address'] == email for to in message.get('To',[])): continue
                item = json.load(urlopen(MAIL_ORIGIN + '/api/v1/message/'+message['ID']))
                for link in Form(item['HTML']).links:
                    if link.startswith(cls.issuer) and match in link and link != exclude: return link
            time.sleep(.1)
        raise AssertionError('Expected local verification/recovery mail was not delivered.')

    def test_03_optional_account_mfa_policy(self):
        person = self.fixture()
        weak = self.login(person)['access_token']
        self.assertEqual(self.api('GET','/api/auth/session',weak)[0],200)
        self.assertEqual(self.api('PATCH','/api/auth/preferences',weak,{'mfaPreferred':True})[1]['error']['code'],'MFA_REQUIRED')
        strong = self.login(person,'2')['access_token']
        self.assertEqual(self.api('PATCH','/api/auth/preferences',strong,{'mfaPreferred':True})[0],200)
        self.assertEqual(self.api('GET','/api/auth/session',weak)[1]['error']['code'],'MFA_REQUIRED')
        self.assertTrue(self.api('GET','/api/auth/session',strong)[1]['mfaPreferred'])
        self.assertEqual(self.api('PATCH','/api/auth/preferences',strong,{'mfaPreferred':False})[0],200)
        self.assertEqual(self.api('GET','/api/auth/session',weak)[0],200)

    def test_05_models_sites_events_and_revoked_dispatch(self):
        owner=self.fixture();strong=self.login(owner,'2')['access_token']
        form={'organizationName':'Catalog integration','workspaceName':'Catalog lab','entityType':'company','country':'IN'}
        status,org=self.api('POST','/v1/organizations',strong,form,'catalog-tenant')
        self.assertEqual(status,201,org);base=f'/v1/workspaces/{org["workspaceId"]}/environments/local'
        model={'name':'Original DC test model','kind':'DC','maxPowerKw':120,'connectorType':'CCS2'}
        status,saved=self.api('POST',base+'/models',strong,model,'dc-model')
        self.assertEqual(status,201,saved)
        self.assertEqual(self.api('POST',base+'/models',strong,model,'dc-model')[1],saved)
        self.assertEqual(self.api('POST',base+'/models',strong,{**model,'maxPowerKw':0},'invalid-model')[0],400)
        second=self.api('POST',base+'/models/'+saved['revisionId']+'/revisions',strong,{**model,'maxPowerKw':150},'dc-model-v2')[1]
        self.assertEqual(second['revision'],2)
        self.assertEqual(self.api('GET',base+'/models/'+saved['revisionId'],strong)[1]['configuration']['maxPowerKw'],120)
        site=self.api('POST',base+'/sites',strong,{'name':'India test site','latitude':28.61,'longitude':77.21},'site')[1]
        self.assertEqual(self.api('POST',base+'/sites',strong,{'name':'Invalid','latitude':91,'longitude':0},'bad-site')[0],400)
        station=self.api('POST',base+'/stations',strong,{'identity':'DC-001','modelRevisionId':saved['revisionId'],'targetRevisionId':'internal-reference@1'},'dc-station')[1]
        update={'siteId':site['id'],'tags':['DC','Integration'],'revision':station['revision']}
        meta=self.api('PATCH',base+'/stations/'+station['id'],strong,update)[1]
        self.assertEqual(meta['tags'],['DC','Integration'])
        self.assertEqual(self.api('PATCH',base+'/stations/'+station['id'],strong,update)[0],409)
        self.assertEqual(self.api('GET',base+'/sites',strong)[1]['items'][0]['stationCount'],1)
        suite={'name':'Cancellable transaction wait','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'wait','value':5000},{'kind':'meter','value':123},{'kind':'assert-energy','value':123},{'kind':'local-stop'}]}
        saved_suite=self.api('POST',base+'/suites',strong,suite,'wait-suite')[1]
        revision=self.api('POST',base+'/suites/'+saved_suite['revisionId']+'/revisions',strong,{**suite,'name':'Wait revision'},'wait-suite-v2')[1]
        self.assertNotEqual(revision['revisionId'],saved_suite['revisionId'])
        self.assertEqual(self.api('GET',base+'/suites/'+saved_suite['revisionId'],strong)[1]['definition']['name'],suite['name'])
        key=self.api('POST',base+'/credentials',strong,{'name':'Revoked dispatch test','scopes':['read','write'],'expiresAt':__import__('datetime').datetime.fromtimestamp(time.time()+3600,__import__('datetime').timezone.utc).isoformat()})[1]
        status,run=self.api('POST',base+'/runs',key['token'],{'stationId':station['id'],'suiteRevisionId':saved_suite['revisionId'],'seed':1},'revoked-run')
        self.assertEqual(status,202,run)
        for _ in range(80):
            frames=self.api('GET',base+'/runs/'+run['id']+'/frames',strong)[1]['items']
            if any(f['action']=='StartTransaction' and f['direction']=='in' for f in frames):break
            time.sleep(.05)
        else:self.fail('Transaction did not start.')
        self.assertEqual(self.api('PATCH',base+'/stations/'+station['id'],strong,{'archived':True,'revision':meta['revision']})[0],409)
        sys.path.insert(0,str(ROOT/'packages/clients/python'));from evcharginglab import Client,LabError
        client=Client(base_url=self.origin,token=key['token'],workspace_id=org['workspaceId'],environment_id='local')
        with self.assertRaises(LabError) as timeout:client.wait_run(run['id'],timeout_seconds=.02)
        self.assertEqual(timeout.exception.code,'WATCH_TIMEOUT')
        self.assertFalse(self.api('GET',base+'/runs/'+run['id'],strong)[1]['cancelRequested'])
        self.assertEqual(self.api('POST',base+'/credentials/'+key['id']+'/revoke',strong,{})[0],200)
        for _ in range(80):
            result=self.api('GET',base+'/runs/'+run['id'],strong)[1]
            if result['state'] not in ('Queued','Running'):break
            time.sleep(.1)
        self.assertEqual(result['state'],'InfrastructureError',result);self.assertEqual(result['reason'],'DISPATCH_REVOKED');self.assertEqual(result['cleanup'],'Complete')
        frames=self.api('GET',base+'/runs/'+run['id']+'/frames',strong)[1]['items']
        self.assertTrue(any(f['action']=='StopTransaction' for f in frames))
        events=self.api('GET',base+'/events?limit=200',strong)[1]
        self.assertTrue({'run.queued','run.started','run.finished','frame.captured','case.finished','cleanup.finished'} <= {item['type'] for item in events['items']})
        self.assertTrue(any(item['data']['runId']==run['id'] and item['data']['state']=='InfrastructureError' for item in events['items']))
        self.assertEqual(self.api('GET',base+'/events?after='+events['nextAfter'],strong)[1]['items'],[])
        stats=self.api('GET',base+'/analytics',strong)[1]
        self.assertEqual(stats['summary']['total'],1,stats);self.assertEqual(stats['summary']['infrastructure'],1)
        sessions=self.api('GET',base+'/sessions',strong)[1]
        self.assertEqual(sessions['items'][0]['state'],'Stop acknowledged')
        self.assertEqual(sessions['items'][0]['source'],'Simulated')
        archived=self.api('PATCH',base+'/stations/'+station['id'],strong,{'archived':True,'revision':meta['revision']})[1]
        self.assertIsNotNone(archived['archivedAt'])
        self.assertEqual(self.api('GET',base+'/stations',strong)[1]['items'],[])
        self.assertEqual(self.api('POST',base+'/runs',strong,{'stationId':station['id'],'suiteRevisionId':saved_suite['revisionId'],'seed':1},'archived-run')[0],404)

    def test_06_durable_schedule_and_frozen_grant(self):
        person=self.fixture();strong=self.login(person,'2')['access_token']
        org=self.api('POST','/v1/organizations',strong,{'organizationName':'Schedule integration','workspaceName':'Scheduled lab','entityType':'company','country':'IN'},'schedule-tenant')[1]
        base=f'/v1/workspaces/{org["workspaceId"]}/environments/local'
        station=self.api('POST',base+'/stations',strong,{'identity':'SCHEDULE-001','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},'schedule-station')[1]
        grant=self.api('POST',base+'/credentials',strong,{'name':'Schedule authority','scopes':['read','write'],'expiresAt':__import__('datetime').datetime.fromtimestamp(time.time()+3600,__import__('datetime').timezone.utc).isoformat()})[1]
        schedule_input={'name':'Periodic lifecycle','stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':1,'credentialId':grant['id'],'intervalSeconds':60}
        status,schedule=self.api('POST',base+'/schedules',strong,schedule_input,'schedule-1')
        self.assertEqual(status,201,schedule)
        self.assertEqual(self.api('POST',base+'/schedules',strong,schedule_input,'schedule-1')[1],schedule)
        # Advance only the isolated test row's due time, avoiding a one-minute sleep.
        local_db.sql(f"UPDATE evlab.schedules SET next_at=now()-INTERVAL '1 second' WHERE id='{schedule['id']}';",'ev_charging_lab_test')
        for _ in range(100):
            history=self.api('GET',base+'/schedules',strong)[1]
            ticks=[tick for tick in history['ticks'] if tick['scheduleId']==schedule['id'] and tick['state']=='Admitted']
            if ticks:break
            time.sleep(.1)
        else:self.fail('Schedule did not admit a run: '+json.dumps(history))
        self.assertEqual(len(ticks),1)
        run_id=ticks[0]['runId']
        for _ in range(100):
            run=self.api('GET',base+'/runs/'+run_id,strong)[1]
            if run['state'] not in ('Queued','Running'):break
            time.sleep(.1)
        self.assertEqual(run['state'],'Passed',run)
        self.assertEqual(history['items'][0]['lastState'],'Admitted')
        self.assertEqual(self.api('POST',base+'/credentials/'+grant['id']+'/revoke',strong,{})[0],200)
        local_db.sql(f"UPDATE evlab.schedules SET next_at=now()-INTERVAL '1 second' WHERE id='{schedule['id']}';",'ev_charging_lab_test')
        for _ in range(100):
            history=self.api('GET',base+'/schedules',strong)[1]
            if not history['items'][0]['enabled']:break
            time.sleep(.1)
        self.assertFalse(history['items'][0]['enabled'],history)
        self.assertEqual(history['items'][0]['lastReason'],'DISPATCH_REVOKED')
        self.assertEqual(len(self.api('GET',base+'/runs',strong)[1]['items']),1)
        frozen=self.api('POST',base+'/credentials',strong,{'name':'Narrow operation proof','scopes':['read','write'],'expiresAt':__import__('datetime').datetime.fromtimestamp(time.time()+3600,__import__('datetime').timezone.utc).isoformat()})[1]
        local_db.sql(f"UPDATE evlab.developer_credentials SET allowed_operations='[\"stations.list\"]'::jsonb WHERE id='{frozen['id']}';",'ev_charging_lab_test')
        self.assertEqual(self.api('GET',base+'/stations',frozen['token'])[0],200)
        self.assertEqual(self.api('GET',base+'/models',frozen['token'])[0],403)
        tools=self.api('POST','/mcp',frozen['token'],{'jsonrpc':'2.0','id':1,'method':'tools/list'})[1]['result']['tools']
        self.assertEqual([tool['name'] for tool in tools],['stations_list'])

    def test_07_browser_session_handoff_and_csrf(self):
        person=self.fixture();token=self.login(person)['access_token']
        headers={'Authorization':'Bearer '+token,'Content-Type':'application/json','Origin':self.origin}
        response=urlopen(Request(self.origin+'/api/auth/browser-session',data=b'{}',headers=headers),timeout=10)
        cookie=response.headers['Set-Cookie'];self.assertIn('HttpOnly',cookie);self.assertIn('SameSite=Strict',cookie)
        self.assertNotIn(token,cookie);cookie=cookie.split(';')[0]
        session=json.load(urlopen(Request(self.origin+'/api/auth/session',headers={'Cookie':cookie}),timeout=10))
        self.assertEqual(session['email'],person['username'])
        for path in ['/v1/workspaces','/api/auth/session']:
            self.assertEqual(urlopen(Request(self.origin+path,headers={'Cookie':cookie}),timeout=10).status,200)
        with self.assertRaises(HTTPError) as forbidden:urlopen(Request(self.origin+'/api/auth/logout',data=b'{}',headers={'Cookie':cookie,'Content-Type':'application/json'}),timeout=10)
        self.assertEqual(forbidden.exception.code,403)
        self.assertEqual(urlopen(Request(self.origin+'/api/auth/logout',data=b'{}',headers={'Cookie':cookie,'Content-Type':'application/json','Origin':self.origin}),timeout=10).status,200)
        with self.assertRaises(HTTPError) as expired:urlopen(Request(self.origin+'/api/auth/session',headers={'Cookie':cookie}),timeout=10)
        self.assertEqual(expired.exception.code,401)

    def test_08_environment_lifecycle_mfa_and_service_scope(self):
        owner=self.fixture();weak=self.login(owner)['access_token'];strong=self.login(owner,'2')['access_token']
        status,org=self.api('POST','/v1/organizations',strong,{'organizationName':'Environment isolation','workspaceName':'Environment boundary lab','entityType':'company','country':'IN'},'environment-tenant')
        self.assertEqual(status,201,org);root='/v1/workspaces/'+org['workspaceId'];base=root+'/environments/local'
        self.assertEqual(self.api('GET',root+'/environments',weak)[1]['error']['code'],'MFA_REQUIRED')
        self.assertEqual(self.api('POST',root+'/projects',weak,{'name':'Must not create'},'weak-project')[0],403)
        project=self.api('POST',root+'/projects',strong,{'name':'Isolated project'},'isolated-project')[1]
        second=self.api('POST',root+'/environments',strong,{'name':'Second environment','projectId':project['id']},'isolated-environment')[1]
        other=root+'/environments/'+second['id']
        self.assertEqual(self.api('GET',root+'/projects/'+project['id'],strong)[1]['environments'][0]['id'],second['id'])
        self.assertEqual(self.api('GET',other,strong)[1]['projectId'],project['id'])
        expires=__import__('datetime').datetime.fromtimestamp(time.time()+3600,__import__('datetime').timezone.utc).isoformat()
        grant=self.api('POST',base+'/credentials',strong,{'name':'Single environment read','scopes':['read'],'expiresAt':expires})[1]
        service=grant['token']
        inventory=self.api('GET','/v1/workspaces',service)[1]['items']
        self.assertEqual(len(inventory),1);self.assertEqual([e['id'] for e in inventory[0]['environments']],['local'])
        self.assertNotIn(second['id'],json.dumps(inventory));self.assertNotIn(project['id'],json.dumps(inventory))
        for path in [other,other+'/stations',root+'/environments',root+'/projects',root+'/projects/'+project['id']]:
            self.assertEqual(self.api('GET',path,service)[0],404,path)
        self.assertEqual(self.api('POST',root+'/projects',service,{'name':'Must not create'},'service-project')[0],404)
        scoped=self.api('POST',other+'/credentials',strong,{'name':'Archive-scoped read','scopes':['read'],'expiresAt':expires})[1]['token']
        self.assertEqual(self.api('GET',other,scoped)[0],200)
        self.assertEqual(self.api('PATCH',other,strong,{'revision':1,'archived':True})[0],200)
        self.assertEqual(self.api('GET',other,scoped)[0],404)
        self.assertEqual(self.api('GET','/v1/workspaces',scoped)[1]['items'],[])
        self.assertEqual(self.api('PATCH',other,strong,{'revision':2,'archived':False})[0],200)
        self.assertEqual(self.api('GET',other,scoped)[0],200)
        member=self.fixture();token=self.login(member)['access_token']
        invitation=self.api('POST',base+'/invitations',strong,{'email':member['username'],'role':'Operator'})[1]
        self.assertEqual(self.api('POST','/v1/invitations/accept',token,{'token':invitation['token']})[0],200)
        self.assertEqual(self.api('GET',other,token)[0],200)
        record=next(m for m in self.api('GET',base+'/members',strong)[1]['members'] if m['email']==member['username'])
        self.assertEqual(self.api('PATCH',base+'/members/'+record['id'],strong,{'role':'Operator','active':False,'revision':record['revision']})[0],200)
        for path in [base,other,root+'/projects',root+'/environments']:
            self.assertEqual(self.api('GET',path,token)[0],404,path)

    def test_04_auth_boundaries(self):
        self.assertEqual(self.api('POST', '/api/dev/session', value={'identity':'admin'})[0], 404)
        self.assertEqual(self.api('GET', '/v1/workspaces')[0], 401)
        self.assertEqual(self.api('GET', '/v1/workspaces', 'invalid-token')[0], 401)
        config = self.api('GET', '/api/auth/config')[1]
        self.assertEqual(config['mode'], 'keycloak'); self.assertNotIn('clientSecret', config)


if __name__ == '__main__': unittest.main(verbosity=2)
