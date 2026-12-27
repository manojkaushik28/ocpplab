"""DEV-008: real local Keycloak, native Perry and isolated application test DB.

Only disposable accounts/private workspaces are changed. No owner credentials,
external provider or application database are used. Identity helpers obtain real
OIDC authorization-code/PKCE sessions; no fabricated tokens or mocked dispatch.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys
import socket
import subprocess
import tempfile
import time
import unittest
import uuid
from urllib.error import HTTPError
from urllib.request import Request,urlopen

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import identity as identity_setup
import local_db
import identity_integration as infrastructure


class IdentityLifecycle(unittest.TestCase):
    # Reuse infrastructure without inheriting (and silently rerunning) its tests.
    setUpClass=infrastructure.IdentityTests.__dict__['setUpClass']
    tearDownClass=infrastructure.IdentityTests.__dict__['tearDownClass']
    api=infrastructure.IdentityTests.__dict__['api']
    login=infrastructure.IdentityTests.__dict__['login']
    otp=infrastructure.IdentityTests.__dict__['otp']

    @classmethod
    def fixture(cls):
        cls.admin=identity_setup.admin_token()
        return infrastructure.IdentityTests.fixture.__func__(cls)

    def checked(self,method,path,token,value=None,status=200,key=None):
        actual,body=self.api(method,path,token,value,key)
        self.assertEqual(actual,status,body)
        return body

    def workspace(self,member=False,weak=False):
        owner=self.fixture();strong=self.login(owner,'2')['access_token']
        org=self.checked('POST','/v1/organizations',strong,{'organizationName':'Authority qualification','workspaceName':'Private lifecycle lab','entityType':'company','country':'IN'},201,uuid.uuid4().hex)
        base=f'/v1/workspaces/{org["workspaceId"]}/environments/local'
        value={'owner':owner,'admin':strong,'workspace':org['workspaceId'],'base':base}
        if member:
            actor=self.fixture()
            if weak:value['weak']=self.login(actor)['access_token']
            actor_tokens=self.login(actor,'2');token=actor_tokens['access_token']
            invitation=self.checked('POST',base+'/invitations',strong,{'email':actor['username'],'role':'Operator'},201)
            self.checked('POST','/v1/invitations/accept',token,{'token':invitation['token']})
            actor_id=self.checked('GET','/api/auth/session',token)['identity']
            value.update(actor=actor,token=token,actorId=actor_id,actorTokens=actor_tokens)
        return value

    def credential(self,c,token=None,scopes=None):
        return self.checked('POST',c['base']+'/credentials',token or c['admin'],{'name':'Disposable lifecycle grant','scopes':scopes or ['read','write'],'expiresAt':datetime.fromtimestamp(time.time()+3600,timezone.utc).isoformat()},201)

    def member(self,c,identity):
        return next(m for m in self.checked('GET',c['base']+'/members',c['admin'])['members'] if m['id']==identity)

    def change(self,c,identity,role,active=True):
        member=self.member(c,identity)
        return self.checked('PATCH',c['base']+'/members/'+identity,c['admin'],{'role':role,'active':active,'revision':member['revision']})

    def station(self,c):
        return self.checked('POST',c['base']+'/stations',c['admin'],{'identity':'AUTH-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201,uuid.uuid4().hex)

    def suite(self,c):
        return self.checked('POST',c['base']+'/suites',c['admin'],{'name':'Owned transaction and authority wait','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'wait','value':20000},{'kind':'meter','value':123},{'kind':'assert-energy','value':123},{'kind':'local-stop'}]},201,uuid.uuid4().hex)

    def enqueue(self,c,token,suite=None):
        station=self.station(c)
        return self.checked('POST',c['base']+'/runs',token,{'stationId':station['id'],'suiteRevisionId':suite['revisionId'] if suite else 'local-charge@1','seed':1},202,uuid.uuid4().hex)

    def poll(self,read,ready,message,seconds=10):
        until=time.monotonic()+seconds
        while time.monotonic()<until:
            value=read()
            if ready(value):return value
            time.sleep(.05)
        self.fail(message)

    def frames(self,c,run):
        return self.checked('GET',c['base']+'/runs/'+run['id']+'/frames',c['admin'])['items']

    def started(self,c,run):
        return self.poll(lambda:self.frames(c,run),lambda frames:any(f['action']=='StartTransaction' and f['direction']=='in' for f in frames),'No acknowledged fixture transaction.')

    def finished(self,c,run):
        return self.poll(lambda:self.checked('GET',c['base']+'/runs/'+run['id'],c['admin']),lambda r:r['state'] not in ('Queued','Running'),'Run did not terminate after authority change.')

    def blocked(self,c,run,cleanup=False):
        result=self.finished(c,run)
        self.assertEqual(result['state'],'InfrastructureError',result)
        self.assertEqual(result['reason'],'DISPATCH_REVOKED',result)
        self.assertEqual(result['cleanup'],'Complete',result)
        self.assertEqual(result['gate'],'Blocked',result)
        frames=self.frames(c,run)
        self.assertFalse(any(f['action']=='MeterValues' for f in frames))
        if cleanup:self.assertTrue(any(f['action']=='StopTransaction' and f['direction']=='out' for f in frames))
        else:self.assertEqual(frames,[])

    def blockers(self,c):
        suite=self.suite(c)
        runs=[self.enqueue(c,c['admin'],suite) for _ in range(2)]
        for run in runs:self.started(c,run)
        self.addCleanup(self.release,c,runs)
        return runs

    def release(self,c,runs):
        for run in runs:
            current=self.checked('GET',c['base']+'/runs/'+run['id'],c['admin'])
            if current['state'] in ('Queued','Running'):
                self.checked('POST',c['base']+'/runs/'+run['id']+'/cancel',c['admin'],{})
        for run in runs:self.finished(c,run)

    def test_01_service_grants_do_not_revive_after_role_restore(self):
        c=self.workspace(member=True);grant=self.credential(c,c['token'])
        readonly=self.credential(c,c['token'],['read'])
        self.checked('GET',c['base'],grant['token'])
        self.change(c,c['actorId'],'Viewer')
        self.change(c,c['actorId'],'Operator')
        for token in (grant['token'],readonly['token']):
            for path in (c['base'],c['base']+'/events',c['base']+'/runs',c['base']+'/exports'):
                self.assertEqual(self.api('GET',path,token)[0],401)
            self.assertEqual(self.api('POST','/mcp',token,{'jsonrpc':'2.0','id':1,'method':'tools/list'})[0],401)
        fresh=self.credential(c,c['token'])
        self.checked('GET',c['base'],fresh['token'])
        self.assertEqual(self.api('POST',c['base']+'/invitations',fresh['token'],{'email':'nobody@example.test','role':'Administrator'})[0],403)
        self.change(c,c['actorId'],'Operator',False)
        self.assertEqual(self.api('GET',c['base'],fresh['token'])[0],401)
        self.assertEqual(self.api('GET',c['base'],c['token'])[0],404)

    def test_02_queued_human_role_aba_never_dispatches(self):
        c=self.workspace(member=True);blockers=self.blockers(c)
        run=self.enqueue(c,c['token'])
        self.assertEqual(run['state'],'Queued')
        self.change(c,c['actorId'],'Viewer');self.change(c,c['actorId'],'Operator')
        self.release(c,blockers);self.blocked(c,run)
        fresh=self.enqueue(c,c['token'])
        self.assertEqual(self.finished(c,fresh)['state'],'Passed')

    def test_03_queued_service_revocation_rotation_expiry_and_operation_loss(self):
        c=self.workspace(member=True);blockers=self.blockers(c);runs=[]
        for kind in ('revoke','rotate','expire','operation','ceiling'):
            with self.subTest(kind=kind):
                grant=self.credential(c,c['token']);run=self.enqueue(c,grant['token']);runs.append(run)
                self.assertEqual(run['state'],'Queued')
                if kind in ('revoke','rotate'):
                    rotated=self.checked('POST',c['base']+'/credentials/'+grant['id']+'/'+kind,c['token'],{})
                    self.assertEqual(self.api('GET',c['base'],grant['token'])[0],401)
                    if kind=='rotate':self.checked('GET',c['base'],rotated['token'])
                else:
                    update="expires_at=now()-INTERVAL '1 second'" if kind=='expire' else "role_ceiling='Viewer'" if kind=='ceiling' else "allowed_operations='[\"stations.list\"]'::jsonb"
                    local_db.sql(f"UPDATE evlab.developer_credentials SET {update} WHERE id='{grant['id']}' AND workspace_id='{c['workspace']}';",'ev_charging_lab_test')
                    self.assertEqual(self.api('POST',c['base']+'/runs',grant['token'],{'stationId':'unavailable','suiteRevisionId':'local-charge@1','seed':1},uuid.uuid4().hex)[0],401 if kind=='expire' else 403)
        self.release(c,blockers)
        for run in runs:self.blocked(c,run)

    def test_04_mfa_toggle_cannot_resurrect_queued_or_active_authority(self):
        c=self.workspace(member=True,weak=True);grant=self.credential(c,c['token']);suite=self.suite(c)
        active=self.enqueue(c,c['weak'],suite);self.started(c,active)
        blocker=self.enqueue(c,c['admin'],suite);self.started(c,blocker)
        self.addCleanup(self.release,c,[blocker])
        queued=self.enqueue(c,c['weak']);self.assertEqual(queued['state'],'Queued')
        self.checked('PATCH','/api/auth/preferences',c['token'],{'mfaPreferred':True})
        self.assertEqual(self.api('GET',c['base'],c['weak'])[1]['error']['code'],'MFA_REQUIRED')
        self.checked('PATCH','/api/auth/preferences',c['token'],{'mfaPreferred':False})
        self.checked('GET',c['base'],c['weak']) # A new authority cannot repair the admitted one.
        self.assertEqual(self.api('GET',c['base'],grant['token'])[0],401)
        self.blocked(c,active,cleanup=True);self.blocked(c,queued)
        self.release(c,[blocker])

    def test_05_active_machine_authority_stops_but_owned_cleanup_completes(self):
        for kind in ('rotate','expire','remove','disable-owner'):
            with self.subTest(kind=kind):
                c=self.workspace(member=True);grant=self.credential(c,c['token'])
                run=self.enqueue(c,grant['token'],self.suite(c));self.started(c,run)
                if kind=='rotate':self.checked('POST',c['base']+'/credentials/'+grant['id']+'/rotate',c['token'],{})
                elif kind=='expire':local_db.sql(f"UPDATE evlab.developer_credentials SET expires_at=now()-INTERVAL '1 second' WHERE id='{grant['id']}';",'ev_charging_lab_test')
                elif kind=='remove':self.change(c,c['actorId'],'Operator',False)
                else:
                    identity_setup.http(self.realm+'/users/'+c['actor']['id'],'PUT',{'enabled':False},identity_setup.admin_token())
                self.blocked(c,run,cleanup=True)
                if kind=='disable-owner':
                    identity_setup.http(self.realm+'/users/'+c['actor']['id'],'PUT',{'enabled':True},identity_setup.admin_token())
                    self.assertEqual(self.api('GET',c['base'],grant['token'])[0],401)

    def test_06_invitations_are_bound_to_membership_and_single_consumption(self):
        c=self.workspace(member=True)
        pending=self.checked('POST',c['base']+'/invitations',c['admin'],{'email':c['actor']['username'],'role':'Operator'},201)
        self.change(c,c['actorId'],'Viewer')
        error=self.checked('POST','/v1/invitations/accept',c['token'],{'token':pending['token']},409)
        self.assertEqual(error['error']['code'],'STATE_CONFLICT')
        self.assertEqual(self.member(c,c['actorId'])['role'],'Viewer')
        fresh=self.checked('POST',c['base']+'/invitations',c['admin'],{'email':c['actor']['username'],'role':'Operator'},201)
        self.assertEqual(self.api('POST','/v1/invitations/accept',c['token'],{'token':pending['token']})[0],404)
        with ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda _:self.api('POST','/v1/invitations/accept',c['token'],{'token':fresh['token']}),range(2)))
        self.assertEqual([r[0] for r in results],[200,200]);self.assertEqual(results[0][1],results[1][1])
        count=local_db.sql(f"SELECT count(*) FROM evlab.audit WHERE resource_id='{fresh['id']}' AND action='invitation.accepted';",'ev_charging_lab_test')
        self.assertEqual(count,'1')
        self.change(c,c['actorId'],'Viewer')
        self.checked('POST','/v1/invitations/accept',c['token'],{'token':fresh['token']})
        self.assertEqual(self.member(c,c['actorId'])['role'],'Viewer') # Retry never reapplies the old role.
        expired=self.checked('POST',c['base']+'/invitations',c['admin'],{'email':c['actor']['username'],'role':'Operator'},201)
        local_db.sql(f"UPDATE evlab.invitations SET expires_at=now()-INTERVAL '1 second' WHERE id='{expired['id']}';",'ev_charging_lab_test')
        self.assertEqual(self.api('POST','/v1/invitations/accept',c['token'],{'token':expired['token']})[0],404)
        self.change(c,c['actorId'],'Viewer',False)
        self.assertEqual(self.api('POST','/v1/invitations/accept',c['token'],{'token':fresh['token']})[0],404)

    def test_07_concurrent_administrator_removals_preserve_one(self):
        c=self.workspace(member=True)
        invitation=self.checked('POST',c['base']+'/invitations',c['admin'],{'email':c['actor']['username'],'role':'Administrator'},201)
        self.checked('POST','/v1/invitations/accept',c['token'],{'token':invitation['token']})
        admins=self.checked('GET',c['base']+'/members',c['admin'])['members']
        owner_id=next(m['id'] for m in admins if m['email']==c['owner']['username'])
        def remove(pair):
            token,identity=pair;member=next(m for m in admins if m['id']==identity)
            return self.api('PATCH',c['base']+'/members/'+identity,token,{'role':'Viewer','active':False,'revision':member['revision']})
        with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(remove,[(c['admin'],owner_id),(c['token'],c['actorId'])]))
        self.assertEqual(sorted(r[0] for r in results),[200,409],results)
        self.assertEqual(next(r[1]['error']['code'] for r in results if r[0]==409),'LAST_ADMINISTRATOR')
        remaining=local_db.sql(f"SELECT count(*) FROM evlab.members WHERE workspace_id='{c['workspace']}' AND active=true AND role='Administrator';",'ev_charging_lab_test')
        self.assertEqual(remaining,'1')

    def test_08_status_client_is_read_only_and_missing_owner_is_denied(self):
        c=self.workspace(member=True);grant=self.credential(c,c['token'])
        self.checked('GET',c['base'],grant['token'])

        config=json.loads((ROOT/'.local/identity/app.json').read_text())
        token=identity_setup.http('/realms/'+identity_setup.REALM+'/protocol/openid-connect/token','POST',form={'grant_type':'client_credentials','client_id':config['statusClientId'],'client_secret':config['statusClientSecret']})['access_token']
        status=identity_setup.http(self.realm+'/users/'+c['actor']['id'],token=token)
        self.assertTrue(status['enabled'])
        with self.assertRaises(HTTPError) as denied:
            identity_setup.http(self.realm+'/users/'+c['actor']['id'],'PUT',{'enabled':False},token)
        self.assertEqual(denied.exception.code,403)
        denied.exception.close()
        identity_setup.http(self.realm+'/users/'+c['actor']['id'],'DELETE',token=identity_setup.admin_token())
        self.users.remove(c['actor']['id'])
        self.assertEqual(self.api('GET',c['base'],grant['token'])[1]['error']['code'],'DISPATCH_REVOKED')
        self.assertEqual(self.api('GET',c['base'],grant['token'])[0],401)

    def test_09_provider_logout_interrupts_human_work_and_preserves_cleanup(self):
        c=self.workspace(member=True);suite=self.suite(c)
        active=self.enqueue(c,c['token'],suite);self.started(c,active)
        blocker=self.enqueue(c,c['admin'],suite);self.started(c,blocker)
        self.addCleanup(self.release,c,[blocker])
        queued=self.enqueue(c,c['token']);self.assertEqual(queued['state'],'Queued')
        identity_setup.http(self.realm+'/users/'+c['actor']['id']+'/logout','POST',token=identity_setup.admin_token())
        self.blocked(c,active,cleanup=True);self.blocked(c,queued)
        self.assertEqual(self.api('GET',c['base'],c['token'])[0],401)
        self.release(c,[blocker])

    def test_10_schedules_cannot_admit_with_lost_service_authority(self):
        c=self.workspace(member=True)
        for kind in ('rotate','expire','role-restore','mfa-restore'):
            with self.subTest(kind=kind):
                grant=self.credential(c,c['token']);station=self.station(c)
                schedule=self.checked('POST',c['base']+'/schedules',c['token'],{'name':'Disposable scheduled authority','stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':1,'credentialId':grant['id'],'intervalSeconds':60},201,uuid.uuid4().hex)
                if kind=='rotate':self.checked('POST',c['base']+'/credentials/'+grant['id']+'/rotate',c['token'],{})
                elif kind=='expire':local_db.sql(f"UPDATE evlab.developer_credentials SET expires_at=now()-INTERVAL '1 second' WHERE id='{grant['id']}';",'ev_charging_lab_test')
                elif kind=='role-restore':
                    self.change(c,c['actorId'],'Viewer');self.change(c,c['actorId'],'Operator')
                else:
                    self.checked('PATCH','/api/auth/preferences',c['token'],{'mfaPreferred':True})
                    self.checked('PATCH','/api/auth/preferences',c['token'],{'mfaPreferred':False})
                local_db.sql(f"UPDATE evlab.schedules SET next_at=now()-INTERVAL '1 second' WHERE id='{schedule['id']}' AND workspace_id='{c['workspace']}';",'ev_charging_lab_test')
                history=self.poll(lambda:self.checked('GET',c['base']+'/schedules',c['admin']),lambda h:any(x['id']==schedule['id'] and not x['enabled'] for x in h['items']),'Invalid scheduled authority did not disable admission.')
                tick=next(t for t in history['ticks'] if t['scheduleId']==schedule['id'])
                self.assertEqual(tick['state'],'Failed');self.assertEqual(tick['reason'],'DISPATCH_REVOKED');self.assertIsNone(tick['runId'])
        self.assertEqual(self.checked('GET',c['base']+'/runs',c['admin'])['items'],[])

    def test_11_local_logout_after_token_refresh_never_revives_admitted_work(self):
        c=self.workspace(member=True);suite=self.suite(c)
        request=Request(self.origin+'/api/auth/browser-session',data=b'{}',headers={'Origin':self.origin,'Authorization':'Bearer '+c['token'],'Content-Type':'application/json'},method='POST')
        with urlopen(request,timeout=10) as response:
            self.assertEqual(response.status,200);cookie=response.headers['Set-Cookie'].split(';')[0]
        active=self.enqueue(c,c['token'],suite);self.started(c,active)
        blocker=self.enqueue(c,c['admin'],suite);self.started(c,blocker)
        self.addCleanup(self.release,c,[blocker])
        queued=self.enqueue(c,c['token']);self.assertEqual(queued['state'],'Queued')
        refreshed=identity_setup.http('/realms/'+identity_setup.REALM+'/protocol/openid-connect/token','POST',form={'grant_type':'refresh_token','client_id':'evlab-browser','refresh_token':c['actorTokens']['refresh_token']})['access_token']
        self.checked('GET',c['base'],refreshed)
        request=Request(self.origin+'/api/auth/logout',data=b'{}',headers={'Origin':self.origin,'Authorization':'Bearer '+refreshed,'Cookie':cookie,'Content-Type':'application/json'},method='POST')
        with urlopen(request,timeout=10) as response:self.assertEqual(response.status,200)
        # A still-valid bearer may establish new API authority, but cannot revive
        # either run admitted under the explicitly signed-out application context.
        self.checked('GET',c['base'],refreshed)
        self.blocked(c,active,cleanup=True);self.blocked(c,queued)
        self.release(c,[blocker])

    def test_12_status_dependency_failure_is_bounded_and_not_permanent_revocation(self):
        c=self.workspace(member=True);grant=self.credential(c,c['token'])
        with tempfile.TemporaryDirectory(prefix='evlab-status-failure-') as directory:
            config=json.loads((ROOT/'.local/identity/app.json').read_text())
            config['statusClientSecret']='invalid-disposable-test-secret'
            path=Path(directory)/'identity.json';path.write_text(json.dumps(config));path.chmod(0o600)
            with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
            origin=f'http://127.0.0.1:{port}'
            env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='keycloak',LAB_DB_NAME='ev_charging_lab_test',LAB_API_PORT=str(port),LAB_IDENTITY_CONFIG=str(path),LAB_RUNNER='off',LAB_RETENTION='off',LAB_ASSISTANT_RUNNER='off',LAB_ASSISTANT_CONFIG=str(ROOT/'.local/native/missing-test-assistant-config.json'))
            process=subprocess.Popen([str(ROOT/'.local/native/control-api')],cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            try:
                def ready():
                    try:
                        with urlopen(origin+'/health/ready',timeout=1) as response:return response.status==200
                    except OSError:return False
                self.poll(ready,bool,'Isolated status-failure API did not start.')
                started=time.monotonic()
                with self.assertRaises(HTTPError) as error:
                    urlopen(Request(origin+c['base'],headers={'Authorization':'Bearer '+grant['token']}),timeout=8)
                self.assertLess(time.monotonic()-started,6)
                self.assertEqual(error.exception.code,503)
                self.assertEqual(json.loads(error.exception.read())['error']['code'],'IDENTITY_UNAVAILABLE')
                error.exception.close()
            finally:process.terminate();process.wait(timeout=5)
        self.checked('GET',c['base'],grant['token'])

    def test_13_saved_machine_authority_cannot_cross_environment_scope(self):
        c=self.workspace(member=True);blockers=self.blockers(c);grant=self.credential(c,c['token'])
        other=self.workspace()
        invitation=self.checked('POST',other['base']+'/invitations',other['admin'],{'email':c['actor']['username'],'role':'Operator'},201)
        self.checked('POST','/v1/invitations/accept',c['token'],{'token':invitation['token']})
        foreign=self.credential(other,c['token'])
        run=self.enqueue(c,grant['token']);self.assertEqual(run['state'],'Queued')
        # Fault fixture: a persisted authority references another private scope
        # of the SAME actor. DB access is not an application-user capability.
        authority='credential:'+foreign['id']+':'+str(foreign['generation'])
        local_db.sql(f"UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{{authority}}',to_jsonb('{authority}'::text)) WHERE workspace_id='{c['workspace']}' AND id='{run['id']}';",'ev_charging_lab_test')
        self.release(c,blockers);self.blocked(c,run)


if __name__=='__main__':unittest.main(verbosity=2)
