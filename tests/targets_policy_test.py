"""Real native target admission/dispatch with an owned disposable database.

SQL policy corruption is restricted to this fixture. A local HTTP trap proves
that endpoint-shaped input and redirect responses do not acquire target traffic.
"""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time
import unittest
import uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

class Trap(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        self.server.hits.append(self.path);self.send_response(302)
        self.send_header('Location',self.server.destination);self.end_headers()

class TargetsPolicy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize()
        cls.base='/v1/workspaces/pilot/environments/local';cls.owner='engineer'
        cls.trap=ThreadingHTTPServer(('127.0.0.1',0),Trap);cls.trap.hits=[];cls.trap.destination='http://127.0.0.1:1/forbidden'
        cls.thread=threading.Thread(target=cls.trap.serve_forever,daemon=True);cls.thread.start()
        cls.addClassCleanup(cls.thread.join);cls.addClassCleanup(cls.trap.server_close);cls.addClassCleanup(cls.trap.shutdown)
    def call(self,method,path,body=None,status=200):
        actual,_,value=self.lab.request(method,path,body,key='target-'+uuid.uuid4().hex)
        self.assertEqual(actual,status,value);return value
    def station(self,target='internal-reference@1'):
        return self.call('POST',self.base+'/stations',{'identity':'TARGET-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':target},201)
    def admit(self,suite='local-charge@1',target='internal-reference@1'):
        station=self.station(target);run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite,'seed':1},202)
        return station,run
    def wait(self,read,predicate):
        for _ in range(150):
            value=read()
            if predicate(value):return value
            time.sleep(.05)
        self.fail('Owned target fixture did not reach the expected state.')
    def frames(self,run):return self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items']
    def finish(self,run):return self.wait(lambda:self.call('GET',self.base+'/runs/'+run['id']),lambda r:r['state'] not in ('Queued','Running'))
    def long_suite(self):
        return self.call('POST',self.base+'/suites',{'name':'Owned target wait','steps':[{'kind':'connect'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'wait','value':20000},{'kind':'meter','value':123},{'kind':'local-stop'}]},201)['revisionId']
    def transaction(self,run):self.wait(lambda:self.frames(run),lambda frames:any(f['action']=='StartTransaction' and f['direction']=='in' for f in frames))
    def cancel(self,runs):
        for run in runs:
            r=self.call('GET',self.base+'/runs/'+run['id'])
            if r['state'] in ('Queued','Running'):self.call('POST',self.base+'/runs/'+run['id']+'/cancel',{})
        for run in runs:self.finish(run)
    def test_01_revision_discovery_detail_scope_and_database_immutability(self):
        target=self.call('GET',self.base+'/targets')['items'][0]
        detail=self.call('GET',self.base+'/targets/internal-reference%401')
        self.assertEqual(target,detail);self.assertEqual(detail['definition']['runtime'],'owned-loopback');self.assertEqual(len(detail['fingerprint']),64)
        self.call('GET',self.base+'/targets/foreign-target%401',status=404)
        self.call('POST',self.base+'/targets',{'endpoint':'ws://127.0.0.1:1'},404)
        self.call('PATCH',self.base+'/targets/internal-reference%401',{'endpoint':'ws://127.0.0.1:1'},404)
        with self.assertRaises(RuntimeError):
            self.lab.sql("UPDATE evlab.targets SET name='Substituted' WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='internal-reference@1';")
        self.assertEqual(self.call('GET',self.base+'/targets/internal-reference%401'),detail)
    def test_02_endpoint_shaped_and_unsupported_definitions_fail_before_admission(self):
        before=self.lab.sql('SELECT count(*) FROM evlab.runs;')
        for definition in ({'runtime':'external','endpoint':f'http://127.0.0.1:{self.trap.server_port}/redirect'},
                           {'runtime':'owned-loopback','protocol':'ocpp2.0.1','implementation':'local-reference@1','policy':'internal-r0@1'},
                           {'runtime':'owned-loopback','protocol':'ocpp1.6','implementation':'local-reference@1','policy':'internal-r0@1','endpoint':'ws://127.0.0.1:1'}):
            id='unsupported-'+uuid.uuid4().hex+'@1';encoded=json.dumps(definition).replace("'","''")
            self.lab.sql(f"INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind,definition) VALUES('pilot','local','{id}','Unsupported fixture','internal','{encoded}'::jsonb);")
            self.call('GET',self.base+'/targets/'+id,status=403)
            self.call('POST',self.base+'/stations',{'identity':'DENIED-'+uuid.uuid4().hex[:10],'modelRevisionId':'generic-ac@1','targetRevisionId':id},400)
            self.assertNotIn(id,[t['revisionId'] for t in self.call('GET',self.base+'/targets')['items']])
        self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.runs;'),before);self.assertEqual(self.trap.hits,[])
    def test_03_native_cli_uses_the_same_target_admission(self):
        command=[str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace','pilot','--environment','local','--as','engineer']
        with tempfile.TemporaryDirectory(prefix='evlab-target-input-') as directory:
            path=Path(directory)/'input.json';path.write_text(json.dumps({'id':'internal-reference@1'}))
            detail=subprocess.run(command+['--operation','targets.get','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(detail.returncode,0,detail.stderr);self.assertEqual(json.loads(detail.stdout)['kind'],'internal')
            path.write_text(json.dumps({'body':{'identity':'CLI-DENIED','modelRevisionId':'generic-ac@1','targetRevisionId':'foreign-target@1'},'idempotencyKey':'target-denied'}))
            denied=subprocess.run(command+['--operation','stations.create','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(denied.returncode,2,denied.stderr);self.assertEqual(json.loads(denied.stderr)['error']['code'],'VALIDATION_FAILED')
        self.assertEqual(self.trap.hits,[])
    def test_04_queued_target_substitution_keeps_snapshot_and_sends_no_frames(self):
        suite=self.long_suite();blockers=[self.admit(suite)[1] for _ in range(2)]
        self.addCleanup(self.cancel,blockers)
        for run in blockers:self.transaction(run)
        station,run=self.admit();self.assertEqual(run['state'],'Queued')
        original=self.call('GET',self.base+'/runs/'+run['id'])['snapshot']['target']
        self.lab.sql("INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES('pilot','local','alternate-reference@1','Another approved internal revision','internal');")
        self.lab.sql(f"UPDATE evlab.stations SET target_revision_id='alternate-reference@1' WHERE workspace_id='pilot' AND environment_id='local' AND id='{station['id']}';")
        self.cancel(blockers);result=self.finish(run)
        self.assertEqual((result['state'],result['reason'],result['gate']),('InfrastructureError','TARGET_CHANGED','Blocked'))
        self.assertEqual(result['snapshot']['target'],original);self.assertEqual(self.frames(run),[])
    def test_05_active_policy_corruption_allows_only_owned_cleanup(self):
        _,run=self.admit(self.long_suite());self.transaction(run)
        # Deliberately bypass the immutable-row trigger ONLY in this owned DB.
        original=self.lab.sql("SELECT definition FROM evlab.targets WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='internal-reference@1';")
        try:
            self.lab.sql("BEGIN; ALTER TABLE evlab.targets DISABLE TRIGGER immutable_target; UPDATE evlab.targets SET definition=definition||'{\"endpoint\":\"ws://127.0.0.1:1/forbidden\"}'::jsonb WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='internal-reference@1'; ALTER TABLE evlab.targets ENABLE TRIGGER immutable_target; COMMIT;")
            result=self.finish(run)
            self.assertEqual((result['state'],result['reason'],result['cleanup']),('InfrastructureError','TARGET_NOT_APPROVED','Complete'))
            frames=self.frames(run);self.assertFalse(any(f['action']=='MeterValues' for f in frames));self.assertTrue(any(f['action']=='StopTransaction' and f['direction']=='out' for f in frames))
        finally:
            definition=original.replace("'","''")
            self.lab.sql(f"BEGIN; ALTER TABLE evlab.targets DISABLE TRIGGER immutable_target; UPDATE evlab.targets SET definition='{definition}'::jsonb WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='internal-reference@1'; ALTER TABLE evlab.targets ENABLE TRIGGER immutable_target; COMMIT;")
        self.assertEqual(self.trap.hits,[])

    def test_06_native_handshake_does_not_follow_redirects(self):
        destination=ThreadingHTTPServer(('127.0.0.1',0),Trap);destination.hits=[];destination.destination='ws://127.0.0.1:1/forbidden'
        redirect=ThreadingHTTPServer(('127.0.0.1',0),Trap);redirect.hits=[];redirect.destination=f'ws://127.0.0.1:{destination.server_port}/redirected'
        threads=[threading.Thread(target=server.serve_forever,daemon=True) for server in (redirect,destination)]
        for thread in threads:thread.start()
        try:
            env=dict(os.environ,LAB_MODE='local',LAB_PROTOCOL_TEST_PORT=str(redirect.server_port),LAB_PROTOCOL_TEST_CASE='upgrade-rejected')
            process=subprocess.run([str(ROOT/'.local/native/ocpp-qualification')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=8)
            self.assertEqual(process.returncode,0,process.stderr)
            self.assertEqual(json.loads(process.stdout)['code'],'HANDSHAKE_REJECTED')
            self.assertEqual(redirect.hits,['/native-qualification']);self.assertEqual(destination.hits,[])
        finally:
            for server in (redirect,destination):server.shutdown();server.server_close()
            for thread in threads:thread.join()

if __name__=='__main__':unittest.main(verbosity=2)
