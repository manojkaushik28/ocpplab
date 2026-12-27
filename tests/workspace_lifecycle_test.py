"""Native workspace lifecycle tests, confined to owned records in the test DB."""
import json
import unittest
import native_api_test as infrastructure

db=infrastructure.local_db
DB=infrastructure.DB

class WorkspaceLifecycle(unittest.TestCase):
    runner_enabled=False
    retention_enabled=False
    for name in ('setUpClass','start','stop','request','login'):
        locals()[name]=infrastructure.NativeApiTests.__dict__[name]

    @classmethod
    def tearDownClass(cls):
        infrastructure.NativeApiTests.tearDownClass.__func__(cls)
        # Only resources labelled by this invocation, after run/station cleanup.
        selected=f"SELECT id FROM evlab.environments WHERE workspace_id='pilot' AND name LIKE '{cls.prefix}%'"
        db.sql(f"""BEGIN;
         DELETE FROM evlab.events WHERE workspace_id='pilot' AND environment_id IN ({selected});
         DELETE FROM evlab.audit WHERE workspace_id='pilot' AND (resource_id IN ({selected}) OR action LIKE 'projects.%' AND resource_id IN (SELECT id FROM evlab.projects WHERE name LIKE '{cls.prefix}%'));
         DELETE FROM evlab.export_grants WHERE workspace_id='pilot' AND environment_id IN ({selected});
         DELETE FROM evlab.suites WHERE workspace_id='pilot' AND environment_id IN ({selected});
         DELETE FROM evlab.models WHERE workspace_id='pilot' AND environment_id IN ({selected});
         DELETE FROM evlab.targets WHERE workspace_id='pilot' AND environment_id IN ({selected});
         DELETE FROM evlab.environments WHERE workspace_id='pilot' AND name LIKE '{cls.prefix}%';
         DELETE FROM evlab.projects WHERE workspace_id='pilot' AND name LIKE '{cls.prefix}%';
         DELETE FROM evlab.workspace_requests WHERE workspace_id='pilot' AND key LIKE '{cls.prefix}%';
         COMMIT;""",DB)

    def create_resource(self,kind,label,**extra):
        data={'name':self.prefix+label,**extra}
        response=self.request('POST','/v1/workspaces/pilot/'+kind,data,self.login('admin'),{'Idempotency-Key':self.prefix+label})
        self.assertEqual(response[0],201,response[2]);return response[2]

    def test_create_seed_retry_scope_switch_and_restart(self):
        project=self.create_resource('projects','project')
        a=self.create_resource('environments','a',projectId=project['id'])
        b=self.create_resource('environments','b',projectId=project['id'])
        admin=self.login('admin');body={'name':self.prefix+'a','projectId':project['id']}
        repeated=self.request('POST','/v1/workspaces/pilot/environments',body,admin,{'Idempotency-Key':self.prefix+'a'})
        self.assertEqual(repeated[2]['id'],a['id'])
        self.assertEqual(self.request('POST','/v1/workspaces/pilot/environments',{**body,'name':self.prefix+'changed'},admin,{'Idempotency-Key':self.prefix+'a'})[0],409)
        for item in (a,b):
            base='/v1/workspaces/pilot/environments/'+item['id']
            for suffix,identifier in [('models','generic-ac@1'),('targets','internal-reference@1'),('suites','local-charge@1')]:
                page=self.request('GET',base+'/'+suffix,cookie=admin)
                self.assertEqual(page[0],200,page[2]);self.assertEqual(page[2]['items'][0]['revisionId'],identifier)
            self.assertEqual(self.request('GET',base+'/stations',cookie=admin)[2]['items'],[])
        base='/v1/workspaces/pilot/environments/'+a['id']
        station=self.request('POST',base+'/stations',{'identity':self.prefix+'station','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},admin,{'Idempotency-Key':self.prefix+'station'})
        self.assertEqual(station[0],201,station[2]);sid=station[2]['id']
        for suffix in ('/stations/'+sid,'/stations/'+sid+'/frames'):
            self.assertEqual(self.request('GET',base.replace(a['id'],b['id'])+suffix,cookie=admin)[0],404)
        self.stop();self.start();admin=self.login('admin')
        self.assertEqual(self.request('GET',base+'/stations/'+sid,cookie=admin)[0],200)
        inventory=self.request('GET','/v1/workspaces',cookie=admin)[2]
        self.assertTrue({a['id'],b['id']} <= {x['id'] for w in inventory['items'] if w['id']=='pilot' for x in w['environments']})

    def test_role_foreign_parent_and_recovery_denials(self):
        path='/v1/workspaces/pilot/environments'
        for role in ('viewer','engineer'):
            denied=self.request('POST',path,{'name':self.prefix+'denied','projectId':'engineering'},self.login(role),{'Idempotency-Key':self.prefix+role})
            self.assertEqual(denied[0],403,denied[2])
        admin=self.login('admin')
        self.assertEqual(self.request('POST',path,{'name':self.prefix+'foreign','projectId':'private'},admin,{'Idempotency-Key':self.prefix+'foreign'})[0],404)
        self.assertEqual(self.request('GET','/v1/workspaces/foreign/environments',cookie=admin)[0],404)
        local=[x for x in self.request('GET',path,cookie=admin)[2]['environments'] if x['id']=='local'][0]
        result=self.request('PATCH',path+'/local',{'revision':local['revision'],'archived':True},admin)
        self.assertEqual(result[0],409,result[2]);self.assertEqual(result[2]['error']['code'],'RECOVERY_ENVIRONMENT')
        self.assertEqual(self.request('POST',path,{'name':'x','projectId':'engineering'},admin,{'Idempotency-Key':self.prefix+'bad'})[0],400)

    def test_revision_archive_restore_and_active_work_guard(self):
        project=self.create_resource('projects','archive-project')
        env=self.create_resource('environments','archive-env',projectId=project['id']);admin=self.login('admin')
        path='/v1/workspaces/pilot/environments/'+env['id'];pp='/v1/workspaces/pilot/projects/'+project['id']
        self.assertEqual(self.request('PATCH',pp,{'revision':1,'archived':True},admin)[0],409)
        renamed=self.request('PATCH',path,{'revision':1,'name':self.prefix+'renamed'},admin)
        self.assertEqual(renamed[2]['revision'],2,renamed[2])
        self.assertEqual(self.request('PATCH',path,{'revision':1,'archived':True},admin)[0],409)
        station=self.request('POST',path+'/stations',{'identity':self.prefix+'busy','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},admin,{'Idempotency-Key':self.prefix+'busy'})[2]
        run=self.request('POST',path+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':0},admin,{'Idempotency-Key':self.prefix+'busy-run'})
        self.assertEqual(run[0],202,run[2])
        self.assertEqual(self.request('PATCH',path,{'revision':2,'archived':True},admin)[0],409)
        self.request('POST',path+'/runs/'+run[2]['id']+'/cancel',{},admin)
        archived=self.request('PATCH',path,{'revision':2,'archived':True},admin)
        self.assertEqual(archived[0],200,archived[2])
        self.assertEqual(self.request('GET',path+'/stations',cookie=admin)[0],404)
        self.assertEqual(self.request('PATCH',pp,{'revision':1,'archived':True},admin)[0],200)
        self.assertEqual(self.request('PATCH',path,{'revision':3,'archived':False},admin)[0],409)
        self.assertEqual(self.request('PATCH',pp,{'revision':2,'archived':False},admin)[0],200)
        restored=self.request('PATCH',path,{'revision':3,'archived':False},admin)
        self.assertEqual(restored[0],200,restored[2])
        self.assertEqual(self.request('GET',path+'/runs/'+run[2]['id'],cookie=admin)[0],200)

    def test_seed_failure_rolls_back_environment_and_idempotency(self):
        project=self.create_resource('projects','rollback-project');name=self.prefix+'fail'
        trigger='fail_seed_'+self.prefix.replace('-','')
        db.sql(f"""CREATE FUNCTION evlab.{trigger}() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN
         IF NEW.workspace_id='pilot' AND EXISTS(SELECT 1 FROM evlab.environments WHERE workspace_id=NEW.workspace_id AND id=NEW.environment_id AND name='{name}') THEN RAISE EXCEPTION 'owned seed failure'; END IF; RETURN NEW; END$$;
         CREATE TRIGGER {trigger} BEFORE INSERT ON evlab.models FOR EACH ROW EXECUTE FUNCTION evlab.{trigger}();""",DB)
        try:
            result=self.request('POST','/v1/workspaces/pilot/environments',{'name':name,'projectId':project['id']},self.login('admin'),{'Idempotency-Key':name})
            self.assertEqual(result[0],503,result[2])
            inventory=self.request('GET','/v1/workspaces/pilot/environments',cookie=self.login('admin'))[2]
            self.assertFalse(any(x['name']==name for x in inventory['environments']))
        finally:db.sql(f'DROP TRIGGER {trigger} ON evlab.models; DROP FUNCTION evlab.{trigger}();',DB)
        # Same key may safely retry because no creation committed.
        self.create_resource('environments','fail',projectId=project['id'])

if __name__=='__main__':unittest.main(verbosity=2)
