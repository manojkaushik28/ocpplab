"""Cross-resource and crash/restart qualification in an owned disposable cluster."""
import concurrent.futures
import http.client
import json
from pathlib import Path
import subprocess
import sys
import time
import unittest
import uuid
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

class WorkspaceIsolation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab()
        try:
            cls.lab.initialize();cls.scopes=[]
            cls.lab.sql("INSERT INTO evlab.users(id,issuer,subject,email,display_name) VALUES('engineer','owned-fixture','engineer','operator@example.test','Owned fixture');")
            for workspace in ('owned-a','owned-b'):
                cls.lab.sql(f"INSERT INTO evlab.workspaces(id,name) VALUES('{workspace}','{workspace}'); INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{workspace}','engineering','Engineering'); INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{workspace}','admin','Administrator'),('{workspace}','engineer','Operator');")
                for environment in ('local','alternate'):
                    marker=workspace+'-'+environment+'-ONLY'
                    cls.lab.sql(f"""BEGIN;
                     INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{workspace}','{environment}','engineering','{marker}');
                     INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id)
                      SELECT '{workspace}','{environment}',revision_id,'Generic AC',protocol,configuration,model_id FROM evlab.models WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1';
                     INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES('{workspace}','{environment}','{marker}@1','{marker}','internal');
                     INSERT INTO evlab.export_grants(workspace_id,environment_id,identity,active) VALUES('{workspace}','{environment}','engineer',true);
                     COMMIT;""")
                    scope={'workspace':workspace,'environment':environment,'marker':marker,'base':f'/v1/workspaces/{workspace}/environments/{environment}'}
                    cls.seed(scope);cls.scopes.append(scope)
            cls.lab.sql("INSERT INTO evlab.members(workspace_id,identity,role) VALUES('owned-a','viewer','Viewer');")
            cls.foreign_project=cls.call('POST','/v1/workspaces/owned-b/projects',{'name':'Foreign project'},201,identity='admin',key='foreign-project')['id']
        except BaseException:cls.lab.close();raise
    @classmethod
    def tearDownClass(cls):
        cls.lab.close()
        target=cls.lab.output/'result.json'
        target.write_text(json.dumps({'output':str(cls.lab.output.relative_to(ROOT)),'databasePort':int(cls.lab.db.PORT),'dataDirectory':str(cls.lab.db.DATA),'requests':cls.lab.requests,'scopes':[{'workspace':s['workspace'],'environment':s['environment']} for s in cls.scopes],'servicesStopped':True},indent=2)+'\n')
        print('Workspace fixture record: '+str(target.relative_to(ROOT)))
    @classmethod
    def call(cls,method,path,body=None,status=200,**options):
        result=cls.lab.request(method,path,body,**options)
        if result[0]!=status:raise AssertionError((method,path,result[0],result[2]))
        return result[2]
    @classmethod
    def seed(cls,s):
        b=s['base'];m=s['marker']
        s['model']=cls.call('POST',b+'/models',{'name':m,'kind':'AC','maxPowerKw':22,'connectorType':'Type2'},201,key=m+'-model')['revisionId']
        steps=[{'kind':'connect'},{'kind':'heartbeat'},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':123},{'kind':'assert-energy','value':123},{'kind':'local-stop'}]
        s['suite']=cls.call('POST',b+'/suites',{'name':m,'steps':steps},201,key=m+'-suite')['revisionId']
        s['site']=cls.call('POST',b+'/sites',{'name':m},201,key=m+'-site')['id']
        s['station']=cls.call('POST',b+'/stations',{'identity':m,'modelRevisionId':s['model'],'targetRevisionId':m+'@1'},201,key=m+'-station')['id']
        cls.call('PATCH',b+'/stations/'+s['station'],{'revision':1,'siteId':s['site'],'tags':[m]})
        s['run']=cls.call('POST',b+'/runs',{'stationId':s['station'],'suiteRevisionId':s['suite'],'seed':0},202,key=m+'-run')['id']
        for _ in range(100):
            run=cls.call('GET',b+'/runs/'+s['run'])
            if run['state'] not in ('Queued','Running'):break
            time.sleep(.1)
        if (run['state'],run['cleanup'],run['gate'])!=('Passed','Complete','Passed'):raise AssertionError(run)
        s['credential']=str(uuid.uuid4())
        cls.lab.sql(f"""INSERT INTO evlab.developer_credentials(id,workspace_id,environment_id,owner_id,name,token_hash,token_hint,scopes,role_ceiling,expires_at,allowed_operations)
         VALUES('{s['credential']}','{s['workspace']}','{s['environment']}','engineer','{m}','{s['credential']}','unused','["read","write"]','Operator',now()+INTERVAL '1 day','["runs.create"]');""")
        s['schedule']=cls.call('POST',b+'/schedules',{'name':m,'stationId':s['station'],'suiteRevisionId':s['suite'],'seed':0,'credentialId':s['credential'],'intervalSeconds':86400},201,key=m+'-schedule')['id']
        s['job']=str(uuid.uuid4());fact='run:'+s['run']
        # Original metadata fixture; no model is configured or invoked.
        cls.lab.sql(f"""INSERT INTO evlab.assistant_jobs(workspace_id,environment_id,id,created_by,state,intent,question,run_id,evidence,presentation,answer,finished_at)
         VALUES('{s['workspace']}','{s['environment']}','{s['job']}','engineer','Succeeded','run-explanation','','{s['run']}',
          '[{{"id":"{fact}","text":"{m}","path":"runs/{s['run']}","label":"{m}"}}]','{{}}','{{"answer":"{m}","citationIds":["{fact}"],"generated":false}}',now());""")
        s['cursor']=cls.call('GET',b+'/events')['nextCursor']
    def reads(self,s):
        return ['', '/stations','/stations/'+s['station'],'/models','/models/'+s['model'],'/targets','/suites','/suites/'+s['suite'],'/sites','/runs','/runs/'+s['run'],'/operations/'+s['run'],'/runs/'+s['run']+'/frames','/runs/'+s['run']+'/report','/runs/'+s['run']+'/report?format=junit','/traces?runId='+s['run'],'/events','/runs/'+s['run']+'/events','/schedules','/sessions','/analytics','/health','/retention','/assistant/jobs/'+s['job']]
    def counts(self):
        tables=['projects','environments','models','sites','stations','suites','runs','schedules','workspace_requests']
        return [self.lab.sql('SELECT count(*) FROM evlab.'+table) for table in tables]
    def test_01_every_read_family_excludes_foreign_environment_and_workspace(self):
        for s in self.scopes:
            for path in self.reads(s):
                with self.subTest(scope=s['marker'],path=path):
                    body=self.call('GET',s['base']+path);serialized=json.dumps(body)
                    for other in self.scopes:
                        if other is s:continue
                        for value in [other['marker'],other['station'],other['run'],other['model'],other['suite'],other['site'],other['schedule'],other['job']]:self.assertNotIn(value,serialized)
            self.assertEqual(self.call('GET',s['base']+'/analytics')['summary']['total'],1)
            self.assertEqual(len(self.call('GET',s['base']+'/sessions')['items']),1)
        self.assertEqual(self.lab.request('GET',self.scopes[2]['base'],identity='viewer')[0],404)
    def test_02_foreign_direct_and_indirect_references_have_no_mutation(self):
        s=self.scopes[0];b=s['base'];before=self.counts()
        self.assertEqual(self.lab.request('GET','/v1/workspaces/owned-a/projects/'+self.foreign_project)[0],404)
        self.assertEqual(self.lab.request('POST','/v1/workspaces/owned-a/environments',{'name':'Wrong parent','projectId':self.foreign_project},'admin','foreign-parent')[0],404)
        for foreign in self.scopes[1:]:
            if foreign['workspace']==s['workspace'] and foreign['environment']==s['environment']:continue
            direct=['/stations/'+foreign['station'],'/models/'+foreign['model'],'/suites/'+foreign['suite'],'/runs/'+foreign['run'],'/operations/'+foreign['run'],'/runs/'+foreign['run']+'/frames','/runs/'+foreign['run']+'/report','/runs/'+foreign['run']+'/events','/assistant/jobs/'+foreign['job']]
            for path in direct:self.assertEqual(self.lab.request('GET',b+path)[0],404,path)
            for label,body in [('model',{'identity':'denied-model','modelRevisionId':foreign['model'],'targetRevisionId':s['marker']+'@1'}),('target',{'identity':'denied-target','modelRevisionId':s['model'],'targetRevisionId':foreign['marker']+'@1'})]:
                denied=self.lab.request('POST',b+'/stations',body,key=foreign['marker']+label)
                unknown=self.lab.request('POST',b+'/stations',{**body,('modelRevisionId' if label=='model' else 'targetRevisionId'):'missing@1'},key='missing-'+label)
                self.assertEqual(denied[0],400,denied[2]);self.assertEqual(denied[0],unknown[0])
                self.assertEqual(denied[2]['error']['message'],unknown[2]['error']['message'])
            operations=[('PATCH','/stations/'+s['station'],{'revision':2,'siteId':foreign['site']}),
             ('POST','/runs',{'stationId':foreign['station'],'suiteRevisionId':s['suite'],'seed':0}),
             ('POST','/runs',{'stationId':s['station'],'suiteRevisionId':foreign['suite'],'seed':0}),
             ('POST','/runs/'+foreign['run']+'/cancel',{}),
             ('POST','/models/'+foreign['model']+'/revisions',{'name':'Denied','kind':'AC','maxPowerKw':22,'connectorType':'Type2'}),
             ('POST','/suites/'+foreign['suite']+'/revisions',{'name':'Denied','steps':[{'kind':'connect'}]}),
             ('PATCH','/schedules/'+foreign['schedule'],{'revision':1,'enabled':False}),
             ('POST','/schedules',{'name':'Denied','stationId':foreign['station'],'suiteRevisionId':s['suite'],'seed':0,'credentialId':s['credential'],'intervalSeconds':60}),
             ('POST','/assistant/jobs/'+foreign['job']+'/cancel',{})]
            for n,(method,path,value) in enumerate(operations):
                with self.subTest(path=path,foreign=foreign['marker']):self.assertEqual(self.lab.request(method,b+path,value,key=foreign['marker']+'-'+str(n))[0],404)
            self.assertEqual(self.lab.request('GET',b+'/events?cursor='+foreign['cursor'])[0],400)
            self.assertEqual(self.lab.request('POST',b+'/schedules',{'name':'Denied grant','stationId':s['station'],'suiteRevisionId':s['suite'],'seed':0,'credentialId':foreign['credential'],'intervalSeconds':60},key=foreign['marker']+'-credential')[0],403)
        self.assertEqual(before,self.counts())
    def test_03_revoked_membership_blocks_every_read_and_write_family(self):
        s=self.scopes[0];b=s['base'];before=self.counts()
        try:
            self.lab.sql("UPDATE evlab.members SET active=false WHERE workspace_id='owned-a' AND identity='engineer';")
            for path in self.reads(s):self.assertEqual(self.lab.request('GET',b+path)[0],404,path)
            for path in ['/projects','/projects/engineering','/environments']:self.assertEqual(self.lab.request('GET','/v1/workspaces/owned-a'+path)[0],404)
            self.assertEqual(self.lab.request('GET',b+'/events?cursor='+s['cursor'],headers={'Accept':'text/event-stream'})[0],404)
            for method,path,value in [('POST','/stations',{'identity':'Revoked','modelRevisionId':s['model'],'targetRevisionId':s['marker']+'@1'}),('POST','/models',{}),('POST','/suites',{}),('POST','/sites',{}),('POST','/runs',{}),('PATCH','/stations/'+s['station'],{}),('POST','/runs/'+s['run']+'/cancel',{}),('POST','/schedules',{}),('PATCH','/schedules/'+s['schedule'],{}),('POST','/protocol/validate',{}),('POST','/retention/sweep',{}),('POST','/assistant/jobs',{}),('POST','/assistant/jobs/'+s['job']+'/cancel',{})]:
                self.assertEqual(self.lab.request(method,b+path,value,key='revoked-'+path)[0],404,path)
            self.assertEqual(self.call('GET',self.scopes[2]['base'])['workspaceId'],'owned-b')
        finally:self.lab.sql("UPDATE evlab.members SET active=true WHERE workspace_id='owned-a' AND identity='engineer';")
        self.assertEqual(before,self.counts())
    def test_04_composite_storage_references_reject_foreign_resources(self):
        a,c=self.scopes[0],self.scopes[2]
        statements=[f"UPDATE evlab.stations SET model_revision_id='{c['model']}' WHERE workspace_id='owned-a' AND environment_id='local' AND id='{a['station']}'",
         f"UPDATE evlab.stations SET site_id='{c['site']}' WHERE workspace_id='owned-a' AND environment_id='local' AND id='{a['station']}'",
         f"UPDATE evlab.runs SET suite_revision_id='{c['suite']}' WHERE workspace_id='owned-a' AND environment_id='local' AND id='{a['run']}'",
         f"UPDATE evlab.runs SET station_id='{c['station']}' WHERE workspace_id='owned-a' AND environment_id='local' AND id='{a['run']}'",
         f"UPDATE evlab.schedules SET credential_id='{c['credential']}' WHERE workspace_id='owned-a' AND environment_id='local' AND id='{a['schedule']}'"]
        for statement in statements:
            self.lab.sql("DO $$ BEGIN "+statement+"; RAISE EXCEPTION 'Foreign reference unexpectedly accepted'; EXCEPTION WHEN foreign_key_violation THEN NULL; END $$;")
        self.assertEqual(self.call('GET',a['base']+'/stations/'+a['station'])['modelRevisionId'],a['model'])
    def test_05_archive_restore_and_project_detail(self):
        s=self.scopes[1];root='/v1/workspaces/owned-a'
        project=self.call('GET',root+'/projects/engineering',identity='admin');self.assertEqual({e['id'] for e in project['environments']},{'local','alternate'})
        self.call('PATCH',root+'/environments/alternate',{'revision':1,'archived':True},identity='admin')
        for path in self.reads(s):self.assertEqual(self.lab.request('GET',s['base']+path)[0],404,path)
        workspaces=self.call('GET','/v1/workspaces',identity='admin');selected=next(w for w in workspaces['items'] if w['id']=='owned-a')
        self.assertNotIn('alternate',[e['id'] for e in selected['environments']])
        restored=self.call('PATCH',root+'/environments/alternate',{'revision':2,'archived':False},identity='admin')
        self.assertEqual(restored['projectId'],'engineering');self.assertEqual(self.call('GET',s['base']+'/runs/'+s['run'])['id'],s['run'])
    def test_06_database_interruption_has_no_half_seed_and_preserves_scopes(self):
        root='/v1/workspaces/owned-a';name='Interrupted environment';key='interrupted-environment'
        # Hold the model seed inside the create transaction, then crash only the
        # owned cluster. No application or shared test cluster is stopped.
        self.lab.sql("""CREATE FUNCTION evlab.hold_owned_seed() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
         IF NEW.workspace_id='owned-a' AND EXISTS(SELECT 1 FROM evlab.environments WHERE workspace_id=NEW.workspace_id AND id=NEW.environment_id AND name='Interrupted environment') THEN PERFORM pg_sleep(15); END IF; RETURN NEW; END $$;
         CREATE TRIGGER hold_owned_seed BEFORE INSERT ON evlab.models FOR EACH ROW EXECUTE FUNCTION evlab.hold_owned_seed();""")
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            request=pool.submit(self.lab.request,'POST',root+'/environments',{'name':name,'projectId':'engineering'},'admin',key)
            for _ in range(100):
                if self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event='PgSleep';")=='1':break
                time.sleep(.02)
            else:self.fail('Owned seed never reached its interruption barrier.')
            self.lab.stop_db('immediate');self.assertEqual(request.result(timeout=10)[0],503)
        for s in self.scopes:
            for path in self.reads(s):self.assertEqual(self.lab.request('GET',s['base']+path)[0],503,path)
        self.assertIsNone(self.lab.process.poll())
        self.lab.start_db()
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.environments WHERE name='Interrupted environment';"),'0')
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.workspace_requests WHERE key='interrupted-environment';"),'0')
        self.lab.sql('DROP TRIGGER hold_owned_seed ON evlab.models; DROP FUNCTION evlab.hold_owned_seed();')
        result=self.lab.request('POST',root+'/environments',{'name':name,'projectId':'engineering'},'admin',key)
        self.assertEqual(result[0],201,result[2]);self.assertEqual(result[1]['Location'],root+'/environments/'+result[2]['id'])
        retry=self.lab.request('POST',root+'/environments',{'name':name,'projectId':'engineering'},'admin',key)
        self.assertEqual(result[2],retry[2])
        env=root+'/environments/'+result[2]['id'];self.assertEqual(len(self.call('GET',env+'/models')['items']),1);self.assertEqual(len(self.call('GET',env+'/suites')['items']),1)
        self.lab.stop_api();self.lab.start_api()
        for s in self.scopes:
            for path in self.reads(s):self.assertEqual(self.lab.request('GET',s['base']+path)[0],200,path)
            resumed=self.call('GET',s['base']+'/events?cursor='+s['cursor']);self.assertFalse(resumed['gap'])

    def test_07_concurrent_retry_and_revocation_while_waiting_for_admission(self):
        root='/v1/workspaces/owned-a';value={'name':'Concurrent project'}
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda _:self.lab.request('POST',root+'/projects',value,'admin','concurrent-project'),range(2)))
        self.assertTrue(all(r[0]==201 for r in results),results);self.assertEqual(results[0][2],results[1][2])
        self.assertEqual(results[0][1]['Location'],root+'/projects/'+results[0][2]['id'])
        connection=http.client.HTTPConnection('127.0.0.1',self.lab.port,timeout=8)
        connection.request('POST',root+'/projects',json.dumps({'name':'Response body lost'}),{'Origin':self.lab.origin,'Cookie':self.lab.cookies['admin'],'Content-Type':'application/json','Idempotency-Key':'lost-project-body'})
        response=connection.getresponse();self.assertEqual(response.status,201);location=response.getheader('Location');connection.close()
        retry=self.call('POST',root+'/projects',{'name':'Response body lost'},201,identity='admin',key='lost-project-body')
        self.assertEqual(location,root+'/projects/'+retry['id'])
        # Lock the workspace while a validated administrator waits for admission.
        marker=self.lab.output/'workspace-lock-ready';log=(self.lab.output/'lock.log').open('w')
        command=[self.lab.db.tool('psql'),'-q','-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d','ev_charging_lab_test','-v','ON_ERROR_STOP=1']
        holder=subprocess.Popen(command,stdin=subprocess.PIPE,stdout=log,stderr=subprocess.STDOUT,text=True)
        try:
            holder.stdin.write(f"BEGIN; SELECT id FROM evlab.workspaces WHERE id='owned-a' FOR UPDATE;\n\\o {marker}\nSELECT 1;\n\\o\n");holder.stdin.flush()
            for _ in range(100):
                if marker.exists() and marker.stat().st_size:break
                time.sleep(.02)
            else:self.fail('Workspace lock barrier did not initialize.')
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                waiting=pool.submit(self.lab.request,'POST',root+'/projects',{'name':'Revoked pending project'},'admin','revoked-pending-project')
                for _ in range(100):
                    if self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM evlab.workspaces%';")=='1':break
                    time.sleep(.02)
                else:self.fail('Admission did not wait on the workspace lock.')
                holder.stdin.write("UPDATE evlab.members SET active=false WHERE workspace_id='owned-a' AND identity='admin'; COMMIT;\n\\q\n");holder.stdin.flush();holder.stdin.close();holder.stdin=None;holder.wait(timeout=3)
                self.assertEqual(waiting.result(timeout=8)[0],404)
        finally:
            if holder.poll() is None:holder.terminate();holder.wait(timeout=3)
            log.close();self.lab.sql("UPDATE evlab.members SET active=true WHERE workspace_id='owned-a' AND identity='admin';")
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.projects WHERE name='Revoked pending project';"),'0')
        self.assertEqual(self.lab.sql("SELECT count(*) FROM evlab.workspace_requests WHERE key='revoked-pending-project';"),'0')

if __name__=='__main__':unittest.main(verbosity=2)
