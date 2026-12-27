"""Actual native/Pg station store fixtures, no API or wire execution."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib,json,os,shutil,subprocess,sys,threading,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
import workspace_lab
import job_recovery_test as recovery
import ocpp201_resource_store_test as definitions

OUTPUT=ROOT/'.local/dev045-station-store';NATIVE=OUTPUT/'native-station-store'
OPS=['models201.create','suites201.create','stations201.create','stations201.list','stations201.get','stations201.rebind','stations201.archive']
SOURCES=['apps/api/ocpp201-station-qualification.ts','apps/api/ocpp201_stations.ts','apps/api/ocpp201_resources.ts','apps/api/run_store.ts','apps/api/store.ts','packages/contracts/ocpp201_resources.ts','packages/contracts/ocpp201_runtime.ts']
def text(value):return "'"+str(value).replace("'","''")+"'"
def jsonsql(value):return text(json.dumps(value,separators=(',',':')))+'::jsonb'

class StationStore201(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not NATIVE.is_file():raise RuntimeError('Build the dedicated native station-store fixture first.')
        OUTPUT.mkdir(parents=True,exist_ok=True);cls.results=[];cls.result_lock=threading.Lock();cls.lab=workspace_lab.WorkspaceLab();cls.addClassCleanup(cls.cleanup_owned);cls.lab.guard()
        # Central assertion migration048 is a separate root checkpoint.
        for path in (cls.lab.db.ROOT/'apps/api/migrations').glob('*.sql'):
            if int(path.name[:3])>47:path.unlink()
        cls.lab.db.DATA.parent.mkdir(parents=True,exist_ok=True)
        done=subprocess.run([cls.lab.db.tool('initdb'),'-D',str(cls.lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
        if done.returncode:raise RuntimeError('Owned station fixture PostgreSQL init failed.')
        cls.lab.start_db();cls.lab.db.migrate(workspace_lab.DATABASE)
        cls.lab.sql('CREATE TABLE evlab.station201_fixture_gates(workspace_id text NOT NULL,identity text NOT NULL,operation text NOT NULL,allowed boolean NOT NULL DEFAULT true,PRIMARY KEY(workspace_id,identity,operation));')
        cls.env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=cls.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=workspace_lab.DATABASE,LAB_QUALIFICATION_DATA_DIR=str(cls.lab.db.DATA))
        cls.pins={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in SOURCES};cls.binary=hashlib.sha256(NATIVE.read_bytes()).hexdigest()
    @classmethod
    def cleanup_owned(cls):
        lab=cls.lab;lab.close();lab.guard();data=lab.db.DATA
        if data.exists():
            status=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode
            if status==0 or data.is_symlink() or not data.resolve().is_relative_to(lab.output.resolve()) or (data/'postmaster.pid').exists():raise RuntimeError('Refusing foreign/running station PGDATA removal.')
            migrations=sorted((lab.db.ROOT/'apps/api/migrations').glob('*.sql'));receipt={'fixture':str(lab.output.relative_to(ROOT)),'port':int(lab.db.PORT),'normalPortExcluded':int(lab.db.PORT)!=55439,'stopped':True,'ownedPgdataRemoved':True,'appliedMigrations':[p.name for p in migrations],'migrations':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in migrations}}
            shutil.rmtree(data);(OUTPUT/'postgres-fixture-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
    def setUp(self):
        self.workspace=self.context();self.first_model,self.second_model=self.call([{'kind':'model-create','key':uuid.uuid4().hex,'value':definitions.model(name='Original station model one')},{'kind':'model-create','key':uuid.uuid4().hex,'value':definitions.model(name='Original station model two',wireModel='StationTwo')}])
    def context(self):
        w='station-'+uuid.uuid4().hex[:14]
        self.lab.sql(f"INSERT INTO evlab.workspaces VALUES('{w}','Original station fixture');INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{w}','engineering','Engineering');INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{w}','local','engineering','Local'),('{w}','other','engineering','Other');INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{w}','engineer','Operator'),('{w}','viewer','Viewer');SELECT evlab.ensure_internal_201_target('{w}','local');SELECT evlab.ensure_internal_201_target('{w}','other');")
        values=','.join('('+text(w)+','+text(principal)+','+text(operation)+',true)' for principal in ['engineer','viewer'] for operation in OPS)
        self.lab.sql('INSERT INTO evlab.station201_fixture_gates VALUES'+values+';');return w
    def call(self,operations,expected=None,workspace=None,principal='engineer',**options):
        path=OUTPUT/('input-'+uuid.uuid4().hex+'.json');path.write_text(json.dumps({'workspaceId':workspace or self.workspace,'principal':principal,'operations':operations,**options},separators=(',',':'))+'\n')
        done=subprocess.run([str(NATIVE),str(path)],cwd=ROOT,env=self.env,capture_output=True,text=True,timeout=30);self.assertEqual(done.stderr,'');body=json.loads(done.stdout)
        self.assertEqual(done.returncode,2 if expected else 0,body)
        if expected:self.assertEqual(body['code'],expected,body);self.assertNotIn('results',body)
        else:self.assertTrue(body['ok']);self.assertTrue(body['nativePostgres']);self.assertFalse(body['apiActivated']);self.assertFalse(body['protocolExecution'])
        for name,digest in self.pins.items():self.assertEqual(hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),digest,name+' changed during station qualification')
        with self.result_lock:
            self.results.append({'test':self.id().split('.')[-1],'ok':body['ok'],'code':body.get('code'),'expectedCode':expected,'completed':body['completed'],'gateCalls':body['gateCalls']});(OUTPUT/'native-station-results.json').write_text(json.dumps({'binarySha256':self.binary,'sourceHashes':self.pins,'cases':self.results,'scope':'isolated native/Pg station resource store only'},indent=2)+'\n')
        return body if expected else body['results']
    def binding(self,second=False):return {'modelRevisionId':(self.second_model if second else self.first_model)['revisionId'],'targetRevisionId':'ocpp201-internal@1'}
    def create(self,key=None,identity=None):return self.call([{'kind':'create','value':{'identity':identity or 'STATION-'+uuid.uuid4().hex[:12],**self.binding()},'key':key or uuid.uuid4().hex}])[0]
    def get(self,item):return self.call([{'kind':'get','id':item['id']}])[0]
    def rebind(self,item,key=None,second=True,expected=None):return self.call([{'kind':'rebind','id':item['id'],'revision':item['revision'],'value':self.binding(second),'key':key or uuid.uuid4().hex}],expected=expected)
    def archive(self,item,key=None,expected=None):return self.call([{'kind':'archive','id':item['id'],'revision':item['revision'],'key':key or uuid.uuid4().hex}],expected=expected)
    def counters(self):
        w=text(self.workspace);return json.loads(self.lab.sql(f"SELECT json_build_array((SELECT count(*) FROM evlab.stations WHERE workspace_id={w}),(SELECT count(*) FROM evlab.idempotency WHERE workspace_id={w} AND operation LIKE 'stations201.%'),(SELECT count(*) FROM evlab.audit WHERE workspace_id={w} AND action LIKE 'station201.%'))"))
    def run_row(self,item,state='Queued',protocol='OCPP 2.0.1'):
        saved=self.call([{'kind':'suite-create','value':definitions.suite(name='Owned busy-state fixture'),'key':uuid.uuid4().hex}])[0];run='owned-'+uuid.uuid4().hex[:16]
        snapshot={'protocol':protocol,'baseline':definitions.BASELINE,'profile':definitions.PROFILE,'model':{'revisionId':item['modelRevisionId']},'target':{'revisionId':item['targetRevisionId']},'suite':{'definition':saved['definition']},'fixture':saved['definition']['fixture']}
        self.lab.sql(f"INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,state,cleanup,snapshot,fence,lease_until,started_at,finished_at,execution_phase) VALUES({text(self.workspace)},'local',{text(run)},{text(item['id'])},{text(saved['revisionId'])},'engineer',{text(state)},{text('Uncertain' if state=='InfrastructureError' else 'Pending')},{jsonsql(snapshot)},'owned-station-fence',clock_timestamp()+INTERVAL '3 minutes',CASE WHEN {text(state)}='Queued' THEN NULL ELSE clock_timestamp() END,CASE WHEN {text(state)}='InfrastructureError' THEN clock_timestamp() ELSE NULL END,{text('Finished' if state=='InfrastructureError' else 'Executing')});")
        return run
    def test_01_actual_create_list_get_scoped_uuid_and_unverified_dto(self):
        item=self.create();self.assertRegex(item['id'],r'^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$');self.assertEqual(item['revision'],1);self.assertEqual(item['protocol'],'OCPP 2.0.1');self.assertEqual(item['physicalCapability'],'Unverified');self.assertEqual(item['connection']['state'],'NeverConnected');self.assertEqual(self.get(item),item)
        listing=self.call([{'kind':'list'}])[0];self.assertEqual((listing['matchedCount'],listing['returnedCount'],listing['truncated']),(1,1,False));self.assertEqual(listing['items'],[item]);self.assertEqual(self.counters(),[1,1,1])
    def test_02_same_key_replay_changed_body_conflict_and_unique_identity(self):
        key=uuid.uuid4().hex;value={'identity':'REPLAY-STATION',**self.binding()};first=self.call([{'kind':'create','value':value,'key':key}])[0];self.assertEqual(self.call([{'kind':'create','value':value,'key':key}])[0],first)
        self.call([{'kind':'create','value':{**value,'identity':'OTHER-STATION'},'key':key}],expected='IDEMPOTENCY_CONFLICT');self.call([{'kind':'create','value':value,'key':uuid.uuid4().hex}],expected='STATION_IDENTITY_CONFLICT');self.assertEqual(self.counters(),[1,1,1])
    def test_03_actual_rebind_retains_identity_resets_legacy_observations_and_stale_revision(self):
        item=self.create();self.lab.sql(f"UPDATE evlab.stations SET connection_state='Ready',registration_status='Accepted',observed_at=clock_timestamp(),last_boot_at=clock_timestamp(),last_heartbeat_at=clock_timestamp(),heartbeat_interval_seconds=60,connection_fresh_until=clock_timestamp()+INTERVAL '1 minute' WHERE workspace_id={text(self.workspace)} AND id={text(item['id'])};")
        unknown=self.get(item);self.assertEqual(unknown['connection']['state'],'Unknown');self.assertEqual(unknown['connection']['qualification'],'Unverified')
        key=uuid.uuid4().hex;updated=self.rebind(item,key)[0];self.assertEqual((updated['identity'],updated['revision'],updated['modelRevisionId']),(item['identity'],2,self.second_model['revisionId']));self.assertEqual(updated['connection']['state'],'Unknown');self.assertIsNone(updated['connection']['observedAt']);self.assertEqual(self.rebind(item,key)[0],updated)
        self.rebind(item,expected='STATION_REVISION_CONFLICT');cleared=self.lab.sql(f"SELECT (connection_run_id IS NULL AND connection_epoch IS NULL AND registration_status IS NULL AND last_boot_at IS NULL AND last_heartbeat_at IS NULL AND heartbeat_interval_seconds IS NULL AND connection_fresh_until IS NULL)::text FROM evlab.stations WHERE workspace_id={text(self.workspace)} AND id={text(item['id'])};");self.assertEqual(cleared,'true')
    def test_04_archive_replay_detail_active_list_and_no_implicit_restore(self):
        item=self.create();key=uuid.uuid4().hex;archived=self.archive(item,key)[0];self.assertEqual(archived['revision'],2);self.assertIsNotNone(archived['archivedAt']);self.assertEqual(self.archive(item,key)[0],archived);self.assertEqual(self.get(item),archived);self.assertEqual(self.call([{'kind':'list'}])[0]['items'],[])
        self.archive(archived,expected='STATION_ARCHIVED');self.rebind(archived,expected='STATION_ARCHIVED');self.assertEqual(self.counters(),[1,2,2])
    def test_05_original_create_and_rebind_receipts_become_explicitly_stale_after_later_mutation(self):
        key=uuid.uuid4().hex;value={'identity':'ORIGINAL-RECEIPT',**self.binding()};item=self.call([{'kind':'create','value':value,'key':key}])[0];rebindkey=uuid.uuid4().hex;second=self.rebind(item,rebindkey)[0]
        self.call([{'kind':'create','value':value,'key':key}],expected='STATION_REVISION_CONFLICT');self.archive(second);self.rebind(item,rebindkey,expected='STATION_REVISION_CONFLICT');self.assertEqual(self.counters(),[1,3,3])
    def test_06_actual_concurrent_same_key_and_competing_expected_revision(self):
        key=uuid.uuid4().hex
        with ThreadPoolExecutor(max_workers=4) as pool:items=list(pool.map(lambda _:self.create(key,'RACE-STATION'),range(4)))
        self.assertEqual(len({i['id'] for i in items}),1);self.assertEqual(self.counters(),[1,1,1]);item=items[0]
        operations=[{'kind':'rebind','id':item['id'],'revision':1,'value':self.binding(True),'key':uuid.uuid4().hex},{'kind':'archive','id':item['id'],'revision':1,'key':uuid.uuid4().hex}]
        def raw(operation):
            path=OUTPUT/('race-'+uuid.uuid4().hex+'.json');path.write_text(json.dumps({'workspaceId':self.workspace,'operations':[operation]}));return subprocess.run([str(NATIVE),str(path)],cwd=ROOT,env=self.env,capture_output=True,text=True,timeout=20)
        with ThreadPoolExecutor(max_workers=2) as pool:responses=list(pool.map(raw,operations))
        bodies=[json.loads(r.stdout) for r in responses];self.assertEqual(sorted(r.returncode for r in responses),[0,2]);self.assertEqual(next(b['code'] for b in bodies if not b['ok']),'STATION_REVISION_CONFLICT');self.assertEqual(self.counters(),[1,2,2])
    def test_07_viewer_read_and_current_role_denial_override_cached_operator(self):
        item=self.create();self.assertEqual(self.call([{'kind':'get','id':item['id']}],principal='viewer')[0],item)
        for operation in [{'kind':'create','value':{'identity':'VIEWER',**self.binding()},'key':uuid.uuid4().hex},{'kind':'rebind','id':item['id'],'revision':1,'value':self.binding(True),'key':uuid.uuid4().hex},{'kind':'archive','id':item['id'],'revision':1,'key':uuid.uuid4().hex}]:self.call([operation],principal='viewer',staleRole='Operator',expected='ACCESS_DENIED')
        self.assertEqual(self.counters(),[1,1,1])
    def test_08_foreign_workspace_environment_and_mixed_protocol_bindings_refuse(self):
        item=self.create();foreign=self.context();self.call([{'kind':'get','id':item['id']}],workspace=foreign,expected='NOT_FOUND');self.call([{'kind':'get','id':item['id']}],environmentId='other',expected='NOT_FOUND')
        self.lab.sql(f"INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id) VALUES({text(self.workspace)},'local','legacy-model@1','Legacy','OCPP 1.6J','{{}}','legacy-model');INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES({text(self.workspace)},'local','legacy-target@1','Legacy','internal');")
        for binding,code in [({'modelRevisionId':'legacy-model@1','targetRevisionId':'ocpp201-internal@1'},'NOT_FOUND'),({'modelRevisionId':self.first_model['revisionId'],'targetRevisionId':'legacy-target@1'},'TARGET_NOT_APPROVED')]:
            self.call([{'kind':'create','value':{'identity':'MIXED',**binding},'key':uuid.uuid4().hex}],expected=code);self.call([{'kind':'rebind','id':item['id'],'revision':1,'value':binding,'key':uuid.uuid4().hex}],expected=code)
        self.assertEqual(self.counters(),[1,1,1]);self.assertEqual(self.get(item),item)
    def test_09_queued_running_any_protocol_and_unreleased_online_reservations_block_mutation(self):
        item=self.create()
        for state,protocol in [('Queued','OCPP 1.6J'),('Running','OCPP 2.0.1')]:
            run=self.run_row(item,state,protocol);before=self.lab.sql(f"SELECT row_to_json(q) FROM evlab.run_reservations q WHERE workspace_id={text(self.workspace)} AND run_id={text(run)};")
            self.rebind(item,expected='STATION_BUSY');self.archive(item,expected='STATION_BUSY');self.assertEqual(self.get(item),item);self.assertEqual(self.lab.sql(f"SELECT row_to_json(q) FROM evlab.run_reservations q WHERE workspace_id={text(self.workspace)} AND run_id={text(run)};"),before)
            self.lab.sql(f"UPDATE evlab.runs SET state='Failed',cleanup='Complete',execution_phase='Finished',finished_at=clock_timestamp() WHERE workspace_id={text(self.workspace)} AND id={text(run)};")
        run=self.run_row(item,'InfrastructureError');self.lab.sql(f"UPDATE evlab.run_reservations SET online_reserved_at=clock_timestamp(),online_connected_at=clock_timestamp(),online_released_at=NULL WHERE workspace_id={text(self.workspace)} AND run_id={text(run)};")
        self.rebind(item,expected='STATION_BUSY');self.archive(item,expected='STATION_BUSY');self.assertEqual(self.counters(),[1,1,1])
        self.lab.sql(f"UPDATE evlab.run_reservations SET online_released_at=clock_timestamp() WHERE workspace_id={text(self.workspace)} AND run_id={text(run)};");self.assertEqual(self.archive(item)[0]['revision'],2)
    def test_10_gate_denial_before_after_mutation_and_after_receipt_rolls_back(self):
        for at in [1,2,3,4]:
            self.call([{'kind':'create','value':{'identity':'DENIED-'+str(at),**self.binding()},'key':uuid.uuid4().hex}],denyAt=at,expected='STATION_GATE_REVOKED');self.assertEqual(self.counters(),[0,0,0])
        key=uuid.uuid4().hex;value={'identity':'ORIGINAL-ALLOWED',**self.binding()};self.call([{'kind':'create','value':value,'key':key}]);before=self.counters();self.call([{'kind':'create','value':value,'key':key}],denyAt=2,expected='STATION_GATE_REVOKED');self.assertEqual(self.counters(),before)
        self.lab.sql(f"UPDATE evlab.station201_fixture_gates SET allowed=false WHERE workspace_id={text(self.workspace)} AND operation='stations201.create' AND identity='engineer';");self.call([{'kind':'create','value':value,'key':key}],expected='STATION_GATE_REVOKED');self.assertEqual(self.counters(),before)
    def poll(self,read,predicate):
        until=time.monotonic()+8
        while time.monotonic()<until:
            value=read()
            if predicate(value):return value
            time.sleep(.03)
        self.fail('Original station-store wait checkpoint was not observed.')
    def test_11_current_gate_and_membership_rechecked_after_workspace_wait(self):
        for revoke,expected in [('gate','STATION_GATE_REVOKED'),('membership','NOT_FOUND')]:
            w=self.workspace;holder=recovery.Holder(self.lab,f"SELECT id FROM evlab.workspaces WHERE id={text(w)} FOR UPDATE")
            try:
                with ThreadPoolExecutor(max_workers=1) as pool:
                    pending=pool.submit(self.call,[{'kind':'create','value':{'identity':'WAIT-'+revoke,**self.binding()},'key':uuid.uuid4().hex}],expected)
                    self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM evlab.workspaces%';"),lambda n:int(n)>0)
                    if revoke=='gate':self.lab.sql(f"UPDATE evlab.station201_fixture_gates SET allowed=false WHERE workspace_id={text(w)} AND identity='engineer' AND operation='stations201.create';")
                    else:self.lab.sql(f"UPDATE evlab.members SET active=false WHERE workspace_id={text(w)} AND identity='engineer';")
                    holder.release(True);pending.result(timeout=12)
            finally:holder.release()
            self.assertEqual(self.counters(),[0,0,0]);self.lab.sql(f"UPDATE evlab.station201_fixture_gates SET allowed=true WHERE workspace_id={text(w)};UPDATE evlab.members SET active=true WHERE workspace_id={text(w)};")
    def test_12_read_postgate_denial_does_not_export_computed_station_data(self):
        item=self.create()
        for operation in [{'kind':'get','id':item['id']},{'kind':'list'}]:self.call([operation],denyAt=2,expected='STATION_GATE_REVOKED')
        self.assertEqual(self.counters(),[1,1,1])
    def test_13_actual_atomic_audit_failure_has_no_station_or_receipt(self):
        self.lab.sql(f"CREATE FUNCTION evlab.owned_station_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.workspace_id={text(self.workspace)} AND NEW.action LIKE 'station201.%' THEN RAISE EXCEPTION 'Original owned station audit failure';END IF;RETURN NEW;END $$;CREATE TRIGGER owned_station_audit_failure BEFORE INSERT ON evlab.audit FOR EACH ROW EXECUTE FUNCTION evlab.owned_station_audit_failure();")
        try:self.call([{'kind':'create','value':{'identity':'AUDIT-FAIL',**self.binding()},'key':uuid.uuid4().hex}],expected='STATION_FIXTURE_FAILED');self.assertEqual(self.counters(),[0,0,0])
        finally:self.lab.sql('DROP TRIGGER owned_station_audit_failure ON evlab.audit;DROP FUNCTION evlab.owned_station_audit_failure();')
    def test_14_original_source_unavailability_refuses_saved_receipt_without_regeneration(self):
        key=uuid.uuid4().hex;value={'identity':'SOURCE-RECEIPT',**self.binding()};self.call([{'kind':'create','value':value,'key':key}]);before=self.counters();model_id=self.first_model['revisionId'];definition=self.first_model['definition'];changed={**definition,'wireModel':'L'*21}
        try:
            self.lab.sql(f"BEGIN;ALTER TABLE evlab.models DISABLE TRIGGER immutable_model;UPDATE evlab.models SET configuration={jsonsql(changed)} WHERE workspace_id={text(self.workspace)} AND revision_id={text(model_id)};ALTER TABLE evlab.models ENABLE TRIGGER immutable_model;COMMIT;")
            self.call([{'kind':'create','value':value,'key':key}],expected='MODEL_NOT_APPROVED');self.assertEqual(self.counters(),before)
        finally:self.lab.sql(f"BEGIN;ALTER TABLE evlab.models DISABLE TRIGGER immutable_model;UPDATE evlab.models SET configuration={jsonsql(definition)} WHERE workspace_id={text(self.workspace)} AND revision_id={text(model_id)};ALTER TABLE evlab.models ENABLE TRIGGER immutable_model;COMMIT;")
    def test_15_original_loader_has_no_nested_transaction_and_hides_archived_by_default(self):
        item=self.create();loaded=self.call([{'kind':'neutral-load','id':item['id']}])[0];self.assertTrue(loaded['sameTransaction']);self.assertEqual(loaded['item'],item);archived=self.archive(item)[0]
        self.call([{'kind':'neutral-load','id':item['id']}],expected='NOT_FOUND');again=self.call([{'kind':'neutral-load','id':item['id'],'includeArchived':True}])[0];self.assertTrue(again['sameTransaction']);self.assertEqual(again['item'],archived)
    def test_16_list_201_denominator_bound_and_legacy_rows_remain_original(self):
        first=self.create();w=text(self.workspace);model_id=text(first['modelRevisionId'])
        values=','.join('('+','.join([w,"'local'",text(str(uuid.uuid4())),text('BULK-'+str(i)),model_id,"'ocpp201-internal@1'"])+')' for i in range(200));self.lab.sql('INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES'+values+';')
        self.lab.sql(f"INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id) VALUES({w},'local','legacy-model@1','Original legacy','OCPP 1.6J','{{}}','legacy-model');INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind) VALUES({w},'local','legacy-target@1','Original legacy','internal');INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES({w},'local','legacy-station','LEGACY','legacy-model@1','legacy-target@1');")
        before=self.lab.sql(f"SELECT row_to_json(st) FROM evlab.stations st WHERE workspace_id={w} AND id='legacy-station';");page=self.call([{'kind':'list'}])[0];self.assertEqual((page['matchedCount'],page['returnedCount'],page['truncated']),(201,200,True));self.assertTrue(all(item['protocol']=='OCPP 2.0.1' for item in page['items']))
        self.call([{'kind':'get','id':'legacy-station'}],expected='NOT_FOUND');self.call([{'kind':'rebind','id':'legacy-station','revision':1,'value':self.binding(),'key':uuid.uuid4().hex}],expected='NOT_FOUND');self.assertEqual(self.lab.sql(f"SELECT row_to_json(st) FROM evlab.stations st WHERE workspace_id={w} AND id='legacy-station';"),before)

if __name__=='__main__':unittest.main(verbosity=2)
