#!/usr/bin/env python3
"""Manage the approved, isolated local Keycloak realm. Never print credentials."""
import argparse
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import time
from urllib.request import Request, urlopen
from urllib.parse import urlencode, quote
from urllib.error import HTTPError, URLError
from local_config import port, identity_project
ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / '.local/identity'
IDENTITY_PORT = port('LAB_IDENTITY_PORT', 18881)
MAIL_PORT = port('LAB_MAILPIT_PORT', 8025)
PROJECT = identity_project()
if IDENTITY_PORT == MAIL_PORT:
    raise RuntimeError('Identity and Mailpit require distinct loopback ports.')
BASE = f'http://localhost:{IDENTITY_PORT}'
REALM = 'ev-charging-lab'


def protected(path, value):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.fchmod(fd, 0o600)
    with os.fdopen(fd, 'w') as stream:
        stream.write(value)


def settings():
    path = STATE / 'secrets.json'
    if not path.exists():
        protected(path, json.dumps({k: secrets.token_urlsafe(36) for k in ('db', 'admin', 'api')}, indent=2))
    config = json.loads(path.read_text())
    if 'status' not in config:
        config['status'] = secrets.token_urlsafe(36)
        protected(path, json.dumps(config, indent=2))
    protected(STATE / 'compose.env', f'IDENTITY_DB_PASSWORD={config["db"]}\nIDENTITY_ADMIN_PASSWORD={config["admin"]}\n')
    providers = STATE / 'providers.json'
    if not providers.exists():
        protected(providers, json.dumps({p: {'clientId': '', 'clientSecret': ''} for p in ('google', 'github')}, indent=2))
    smtp = STATE / 'smtp.json'
    if not smtp.exists():
        protected(smtp, json.dumps({'host':'','port':587,'from':'','username':'','password':'','security':'starttls'},indent=2))
    return config


def assert_project_owner():
    result = subprocess.run(['docker', 'ps', '-aq', '--filter', 'label=com.docker.compose.project=' + PROJECT],
                            capture_output=True, text=True, timeout=15)
    if result.returncode:
        raise RuntimeError('Docker engine is unavailable. Start Docker and rerun the local prerequisite check.')
    expected = str(ROOT / 'infra/identity/compose.yaml')
    for container in result.stdout.split():
        labels = json.loads(subprocess.check_output(['docker', 'inspect', '--format', '{{json .Config.Labels}}', container], text=True, timeout=10)) or {}
        files = [name.strip() for name in labels.get('com.docker.compose.project.config_files', '').split(',')]
        if files != [expected]:
            raise RuntimeError('The identity Compose namespace belongs to another checkout. Choose another LAB_IDENTITY_PROJECT; no service was changed.')
    return result.stdout.split()


def verify_start_ports():
    owned_ports = set()
    for container in assert_project_owner():
        mappings = json.loads(subprocess.check_output(['docker', 'inspect', '--format', '{{json .NetworkSettings.Ports}}', container], text=True, timeout=10)) or {}
        for bindings in mappings.values():
            for binding in bindings or []:
                owned_ports.add(int(binding['HostPort']))
    for selected in (IDENTITY_PORT, MAIL_PORT):
        with socket.socket() as probe:
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                probe.bind(('127.0.0.1', selected))
            except OSError:
                if selected not in owned_ports:
                    raise RuntimeError(f'Loopback port {selected} belongs to another service. Choose unused identity/mail ports; no service was changed.')


def compose(command):
    assert_project_owner()
    settings()
    subprocess.run(['docker', 'compose', '-p', PROJECT, '--env-file',
                    str(STATE / 'compose.env'), '-f', str(ROOT / 'infra/identity/compose.yaml'), *command],
                   check=True, cwd=ROOT, env=dict(os.environ, LAB_IDENTITY_PORT=str(IDENTITY_PORT), LAB_MAILPIT_PORT=str(MAIL_PORT)))


def http(path, method='GET', value=None, token=None, form=None):
    headers = {}
    data = None
    if value is not None:
        data = json.dumps(value).encode()
        headers['Content-Type'] = 'application/json'
    if form is not None:
        data = urlencode(form).encode()
        headers['Content-Type'] = 'application/x-www-form-urlencoded'
    if token:
        headers['Authorization'] = 'Bearer ' + token
    with urlopen(Request(BASE + path, data=data, headers=headers, method=method), timeout=10) as response:
        raw = response.read(1024 * 1024)
        return json.loads(raw) if raw else None


def admin_token():
    return http('/realms/master/protocol/openid-connect/token', 'POST', form={
        'grant_type': 'password', 'client_id': 'admin-cli', 'username': 'local-bootstrap',
        'password': settings()['admin']})['access_token']


def configure(origin='http://127.0.0.1:8787'):
    verify_start_ports()
    settings()
    token = admin_token()
    root = '/admin/realms/' + REALM
    def api(path='', method='GET', value=None):
        return http(root + path, method, value, token)
    try:
        api()
    except HTTPError as error:
        if error.code != 404:
            raise
        http('/admin/realms', 'POST', {'realm': REALM, 'enabled': True}, token)
    smtp_config=json.loads((STATE / 'smtp.json').read_text())
    smtp={'host':'mail','port':'1025','from':'accounts@evcharginglab.local','fromDisplayName':'EV Charging Lab','ssl':'false','starttls':'false','auth':'false'}
    if smtp_config.get('host'):
        if smtp_config.get('security') not in ('starttls','tls') or not smtp_config.get('from') or not smtp_config.get('username') or not smtp_config.get('password'):
            raise RuntimeError('External SMTP requires sender, credentials and TLS/starttls. No values were logged.')
        smtp={'host':smtp_config['host'],'port':str(int(smtp_config['port'])),'from':smtp_config['from'],'fromDisplayName':'EV Charging Lab','user':smtp_config['username'],'password':smtp_config['password'],'auth':'true','ssl':str(smtp_config['security']=='tls').lower(),'starttls':str(smtp_config['security']=='starttls').lower()}
    # Realm identity policies apply to local accounts and brokered sign-ins alike.
    api('', 'PUT', {'displayName': 'EV Charging Lab', 'loginTheme': 'evlab', 'registrationAllowed': True, 'registrationEmailAsUsername': True,
        'loginWithEmailAllowed': True, 'duplicateEmailsAllowed': False, 'verifyEmail': True,
        'resetPasswordAllowed': True, 'rememberMe': False, 'bruteForceProtected': True,
        'accessTokenLifespan': 300, 'ssoSessionIdleTimeout': 1800, 'ssoSessionMaxLifespan': 28800,
        'passwordPolicy': 'length(12) and notUsername(undefined) and notEmail(undefined)',
        'smtpServer': smtp})
    config = settings()
    clients = api('/clients')
    definitions = [
        {'clientId':'evlab-identity-status','name':'EV Charging Lab account status (read only)',
         'enabled':True,'publicClient':False,'secret':config['status'],
         'standardFlowEnabled':False,'directAccessGrantsEnabled':False,'serviceAccountsEnabled':True,
         'fullScopeAllowed':False,'protocol':'openid-connect'},
        {'clientId': 'evlab-api', 'name': 'EV Charging Lab API', 'enabled': True, 'publicClient': False,
         'secret': config['api'], 'standardFlowEnabled': False, 'directAccessGrantsEnabled': False,
         'serviceAccountsEnabled': False, 'fullScopeAllowed': False, 'protocol': 'openid-connect'},
        {'clientId': 'evlab-browser', 'name': 'EV Charging Lab', 'enabled': True, 'publicClient': True,
         'standardFlowEnabled': True, 'fullScopeAllowed': False, 'directAccessGrantsEnabled': False, 'implicitFlowEnabled': False,
         'redirectUris': [base + path for base in dict.fromkeys([origin, origin.replace('127.0.0.1','localhost')]) for path in ('/auth/callback','/platform')], 'webOrigins': list(dict.fromkeys([origin,origin.replace('127.0.0.1','localhost')])),
         'attributes': {'pkce.code.challenge.method': 'S256',
                        'post.logout.redirect.uris': origin + '/login', 'acr.loa.map': '{"1":1,"2":2}'},
         'protocol': 'openid-connect', 'protocolMappers': [{
             'name': 'evlab-api-audience', 'protocol': 'openid-connect', 'protocolMapper': 'oidc-audience-mapper',
             'config': {'included.client.audience': 'evlab-api', 'access.token.claim': 'true',
                        'introspection.token.claim': 'true', 'id.token.claim': 'false'}}]}]
    for client in definitions:
        old = next((c for c in clients if c['clientId'] == client['clientId']), None)
        api('/clients' + ('/' + old['id'] if old else ''), 'PUT' if old else 'POST', client)
    # Dedicated read-only realm identity; never give the API a bootstrap/admin token.
    configured_clients = api('/clients')
    status_client = next(c for c in configured_clients if c['clientId']=='evlab-identity-status')
    management = next(c for c in configured_clients if c['clientId']=='realm-management')
    view_users = api('/clients/'+management['id']+'/roles/view-users')
    service_user = api('/clients/'+status_client['id']+'/service-account-user')
    # Keycloak 26.8 requires both its built-in admin API audience and scope.
    # This scope does not grant a management role; view-users remains the ceiling.
    admin_scope = next(c for c in api('/client-scopes') if c['name']=='kc-admin-api')
    api('/clients/'+status_client['id']+'/default-client-scopes/'+admin_scope['id'],'PUT')
    api('/users/'+service_user['id']+'/role-mappings/clients/'+management['id'],'POST',[view_users])
    api('/clients/'+status_client['id']+'/scope-mappings/clients/'+management['id'],'POST',[view_users])
    # Both authentication levels are explicit. LoA1 records password or the
    # completed identity-broker proof; LoA2 additionally requires OTP enrollment.
    def secure_flow(alias, browser):
        flows = api('/authentication/flows')
        if not any(f['alias'] == alias for f in flows):
            api('/authentication/flows', 'POST', {'alias': alias, 'providerId': 'basic-flow', 'topLevel': True, 'builtIn': False})
            parent = alias
            def add_execution(flow, provider):
                api('/authentication/flows/' + flow + '/executions/execution', 'POST', {'provider': provider})
            def add_flow(flow, child):
                api('/authentication/flows/' + flow + '/executions/flow', 'POST', {'alias': child, 'type': 'basic-flow', 'provider': 'basic-flow'})
            if browser:
                add_execution(alias, 'auth-cookie')
                add_execution(alias, 'identity-provider-redirector')
                add_flow(alias, alias + '-forms')
                parent = alias + '-forms'
            for level in (1,2):
                flow = alias + '-level' + str(level)
                add_flow(parent, flow)
                add_execution(flow, 'conditional-level-of-authentication')
                if level == 1 and browser: add_execution(flow, 'auth-username-password-form')
                if level == 2: add_execution(flow, 'auth-otp-form')
            for execution in api('/authentication/flows/' + alias + '/executions'):
                provider = execution.get('providerId')
                name = execution.get('displayName', '')
                requirement = 'ALTERNATIVE' if provider in ('auth-cookie','identity-provider-redirector') or name == alias + '-forms' else 'CONDITIONAL' if name in (alias+'-level1',alias+'-level2') else 'REQUIRED'
                api('/authentication/flows/' + alias + '/executions', 'PUT', {'id': execution['id'], 'requirement': requirement, 'priority': execution.get('priority', 0)})
                if provider == 'conditional-level-of-authentication':
                    # A config belongs to its execution; identify its parent from
                    # the direct subflow listing rather than display-name order.
                    level = next(level for level in (1,2) if any(e['id'] == execution['id'] for e in api('/authentication/flows/'+alias+'-level'+str(level)+'/executions')))
                    api('/authentication/executions/' + execution['id'] + '/config', 'POST', {
                        'alias': alias + '-loa' + str(level), 'config': {'loa-condition-level': str(level), 'loa-max-age': '1800'}})
            levels = [(parent, [alias+'-level1',alias+'-level2']),
                      (alias+'-level1', ['conditional-level-of-authentication'] + (['auth-username-password-form'] if browser else [])),
                      (alias+'-level2', ['conditional-level-of-authentication','auth-otp-form'])]
            if browser: levels.insert(0, (alias, ['auth-cookie','identity-provider-redirector',alias+'-forms']))
            # Preserve priorities when changing requirements (omitting priority
            # in Keycloak's representation resets it to zero).
        parent = alias + '-forms' if browser else alias
        levels = [(parent, [alias+'-level1',alias+'-level2']),
                  (alias+'-level1', ['conditional-level-of-authentication'] + (['auth-username-password-form'] if browser else [])),
                  (alias+'-level2', ['conditional-level-of-authentication','auth-otp-form'])]
        if browser: levels.insert(0, (alias, ['auth-cookie','identity-provider-redirector',alias+'-forms']))
        for flow, order in levels:
            siblings = [e for e in api('/authentication/flows/' + flow + '/executions') if e.get('level') == 0]
            for priority, desired in enumerate(order):
                found = next(e for e in siblings if e.get('providerId') == desired or e.get('displayName') == desired)
                api('/authentication/flows/' + flow + '/executions', 'PUT', {
                    'id': found['id'], 'requirement': found['requirement'], 'priority': priority * 10})
        return alias
    browser = secure_flow('evlab-browser-v3', True)
    postbroker = secure_flow('evlab-broker-v3', False)
    api('', 'PUT', {'browserFlow': browser})
    providers = json.loads((STATE / 'providers.json').read_text())
    enabled = []
    existing = api('/identity-provider/instances')
    for provider in ('google', 'github'):
        values = providers.get(provider, {})
        active = bool(values.get('clientId') and values.get('clientSecret'))
        record = {'alias': provider, 'providerId': provider, 'enabled': active,
                  'trustEmail': False, 'storeToken': False, 'linkOnly': False,
                  'firstBrokerLoginFlowAlias': 'first broker login', 'postBrokerLoginFlowAlias': postbroker,
                  'config': {'clientId': values.get('clientId', ''), 'clientSecret': values.get('clientSecret', ''),
                             'defaultScope': 'openid email profile' if provider == 'google' else 'user:email'}}
        old = next((p for p in existing if p['alias'] == provider), None)
        api('/identity-provider/instances' + ('/' + provider if old else ''), 'PUT' if old else 'POST', record)
        if active:
            enabled.append(provider)
    protected(STATE / 'app.json', json.dumps({'issuer': BASE + '/realms/' + REALM, 'url': BASE, 'realm': REALM,
        'clientId': 'evlab-browser', 'audience': 'evlab-api', 'clientSecret': config['api'], 'statusClientId':'evlab-identity-status', 'statusClientSecret':config['status'],
        'providers': enabled, 'origin': origin}, indent=2))
    print('Keycloak realm configured. Account signup, verification and recovery are enabled.')
    print('Mail delivery: configured SMTP' if smtp_config.get('host') else f'Local verification mail: http://127.0.0.1:{MAIL_PORT}')
    print('Google/GitHub configuration: .local/identity/providers.json (protected; never commit).')
    for provider in ('google', 'github'):
        print(f'{provider} callback: {BASE}/realms/{REALM}/broker/{provider}/endpoint')


def start(origin='http://127.0.0.1:8787'):
    verify_start_ports()
    compose(['up', '-d', '--build'])
    for attempt in range(150):
        try:
            http('/realms/master/.well-known/openid-configuration')
            break
        except (OSError, HTTPError, URLError):
            time.sleep(.4)
    else:
        raise RuntimeError('Keycloak did not become ready. Inspect the isolated identity stack logs.')
    configure(origin)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['start', 'configure', 'stop', 'status'])
    parser.add_argument('--origin', default='http://127.0.0.1:8787')
    args = parser.parse_args()
    try:
        if args.command == 'start': start(args.origin)
        elif args.command == 'configure': configure(args.origin)
        elif args.command == 'stop': compose(['stop'])
        else: compose(['ps'])
    except HTTPError as error:
        # Keycloak error bodies can contain submitted values. Do not echo them.
        raise SystemExit(f'Keycloak configuration request failed: HTTP {error.code}. No credentials logged.')
