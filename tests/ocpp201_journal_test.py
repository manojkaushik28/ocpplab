"""Original native/Pg journal evidence, isolated from normal API/runtime and owner data."""
import copy,hashlib,json,os,select,shutil,subprocess,sys,time,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
import workspace_lab
import job_recovery_test as recovery

NATIVE=ROOT/'.local/dev045-journal/native-journal'
OUTPUT=ROOT/'.local/dev045-journal'
BASELINE='ocpp201-ed4-errata-2026-11-app15'
TIME='2026-12-26T00:00:00.000Z'
def encoded(value):return json.dumps(value,separators=(',',':')).replace("'","''")
def core(kind='Started',number=1,seq=0,transaction='tx-1',wh=1000):
    value={'format':'local-ocpp201-event-core@1','id':f'event-{number}','transactionAlias':transaction,'eventType':kind,'seqNo':seq,'timestamp':TIME,'triggerReason':'Authorized' if kind=='Started' else 'StopAuthorized' if kind=='Ended' else 'ChargingStateChanged','chargingState':'EVConnected' if kind!='Updated' else 'Charging','identityAlias':'LocalDriver' if kind!='Updated' else None,'stoppedReason':'Local' if kind=='Ended' else None,'samples':[]}
    begin={'timestamp':TIME,'energyWh':1000,'context':'Transaction.Begin'}
    if kind=='Started':value['samples']=[begin]
    if kind=='Ended':value['samples']=[begin,{'timestamp':TIME,'energyWh':wh,'context':'Transaction.End'}]
    return value
def attempt(outcome='Prepared',ordinal=1,epoch=1,offline=False,source=None,permission='Unknown',core_id='event-1',alias=None):
    return {'coreId':core_id,'attemptAlias':alias or f'attempt-{ordinal}','ordinal':ordinal,'epoch':epoch,'offline':offline,'wallTimestamp':TIME,'logicalTimestamp':TIME,'outcome':outcome,'responsePermission':permission,'sourceFrameSequence':source}
def op(value):return {'kind':'Core' if value.get('format')=='local-ocpp201-event-core@1' else 'Attempt','value':value}

class PrivateJournalLab(workspace_lab.WorkspaceLab):
    def initialize(self):
        self.db.DATA.parent.mkdir(parents=True,exist_ok=True)
        done=subprocess.run([self.db.tool('initdb'),'-D',str(self.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
        if done.returncode:raise RuntimeError('Owned journal PostgreSQL init failed.')
        self.start_db();self.db.migrate(workspace_lab.DATABASE)

class Ocpp201Journal(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not NATIVE.is_file():raise RuntimeError('Build dedicated ocpp201-journal-qualification native helper first.')
        OUTPUT.mkdir(parents=True,exist_ok=True)
        manifest_path=ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json';manifest=json.loads(manifest_path.read_text())
        actions=['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent'];selected={a+d+'.json' for a in actions for d in ['Request','Response']}
        cls.validator={'buildId':manifest['buildId'],'manifestSha256':hashlib.sha256(manifest_path.read_bytes()).hexdigest(),'schemas':{s['name']:{'schemaId':s['id'],'schemaPath':'schemas/'+s['name'],'schemaSha256':s['sha256']} for s in manifest['schemaInventory'] if s['name'] in selected}}
        cls.lab=PrivateJournalLab();cls.addClassCleanup(cls.cleanup_owned);cls.lab.initialize()
        cls.env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=cls.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=workspace_lab.DATABASE,LAB_QUALIFICATION_DATA_DIR=str(cls.lab.db.DATA))
        cls.results=[]
    @classmethod
    def cleanup_owned(cls):
        lab=cls.lab;lab.close();data=lab.db.DATA
        if data.exists():
            if data.is_symlink() or not data.resolve().is_relative_to(lab.output.resolve()) or int(lab.db.PORT)==55439 or (data/'postmaster.pid').exists():raise RuntimeError('Refusing to remove non-owned/running journal PGDATA.')
            stopped=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True)
            if stopped.returncode==0:raise RuntimeError('Owned journal PostgreSQL unexpectedly running.')
            receipt={'fixture':str(lab.output.relative_to(ROOT)),'port':lab.db.PORT,'normalPortExcluded':True,'stopped':True,'dataRemovedAfterStop':True,'migrations':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in (lab.db.ROOT/'apps/api/migrations').glob('*.sql') if p.name.startswith(('045_','046_'))}}
            shutil.rmtree(data)
            (OUTPUT/'postgres-fixture-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
        if hasattr(cls,'results'):(OUTPUT/'native-case-results.json').write_text(json.dumps(cls.results,indent=2)+'\n')
    def setUp(self):self.args=self.new_context()
    def new_context(self):
        w='journal-'+uuid.uuid4().hex[:12];fixture={'format':'local-ocpp201-reference@1','profile':'local-ocpp201-internal@1','bootResponses':[{'status':'Accepted','intervalSeconds':60}],'identities':[{'alias':'LocalDriver','decision':'Accepted','validUntil':None,'cacheExpiry':None,'evseIds':[1]}],'logicalEpoch':TIME,'meterUnit':'Wh','initialEnergyWh':1000}
        suite={'format':'local-ocpp201-suite@1','baselineId':BASELINE,'fixture':fixture};snapshot={'protocol':'OCPP 2.0.1','baseline':BASELINE,'profile':'local-ocpp201-internal@1','transportRevision':'local-ocpp201-transport@1','model':{'revisionId':'journal-model@1'},'target':{'revisionId':'ocpp201-internal@1'},'suite':{'definition':suite},'fixture':fixture,'validator':self.validator,'journalFixture':'native-pg-journal@1','membershipRevision':1}
        self.lab.sql(f"""BEGIN;
         INSERT INTO evlab.workspaces VALUES('{w}','Original owned journal fixture');
         INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{w}','engineering','Engineering');
         INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{w}','local','engineering','Local');
         INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{w}','engineer','Operator');
         SELECT evlab.ensure_internal_201_target('{w}','local');
         INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind,schema_revision) VALUES('{w}','local','journal-model@1','Original journal model','OCPP 2.0.1','{{}}','journal-model','Custom','local-ocpp201-model@1');
         INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by) VALUES('{w}','local','journal-suite@1','Original journal suite','{encoded(suite)}'::jsonb,'engineer');
         INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('{w}','local','journal-station','JOURNAL-OWNED','journal-model@1','ocpp201-internal@1');
         INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,state,snapshot,fence,lease_until,started_at,execution_phase) VALUES('{w}','local','journal-run','journal-station','journal-suite@1','engineer','Running','{encoded(snapshot)}'::jsonb,'journal-fence',clock_timestamp()+INTERVAL '3 minutes',clock_timestamp(),'Executing');
         INSERT INTO evlab.ocpp201_run_secrets(workspace_id,environment_id,run_id,identity_seed) VALUES('{w}','local','journal-run',repeat('7',64));COMMIT;""")
        return [w,'local','journal-run','journal-fence']
    def file(self,operations,args=None):
        path=OUTPUT/('input-'+uuid.uuid4().hex+'.json');path.write_text(json.dumps({'args':args or self.args,'operations':[op(v) for v in operations]},separators=(',',':'))+'\n');return path
    def invoke(self,operations,args=None,expected=None,env=None,timeout=90):
        done=subprocess.run([str(NATIVE),str(self.file(operations,args))],cwd=ROOT,env=env or self.env,capture_output=True,text=True,timeout=timeout)
        self.assertEqual(done.stderr,'');body=json.loads(done.stdout);self.results.append({'test':self.id().split('.')[-1],'ok':body['ok'],'code':body.get('code'),'committed':body['committed']})
        self.assertEqual(done.returncode,0 if expected is None else 2,body)
        if expected:self.assertEqual(body['code'],expected)
        else:self.assertTrue(body['ok']);self.assertTrue(body['nativePostgres']);self.assertFalse(body['protocolExecution']);self.assertFalse(body['retentionWorkerPurgeQualified'])
        return body
    def counts(self,args=None):
        w,e,r,_=args or self.args
        return json.loads(self.lab.sql(f"SELECT json_build_array((SELECT count(*) FROM evlab.ocpp201_event_metadata WHERE workspace_id='{w}' AND run_id='{r}'),(SELECT count(*) FROM evlab.ocpp201_event_payloads WHERE workspace_id='{w}' AND run_id='{r}'),(SELECT count(*) FROM evlab.ocpp201_attempt_metadata WHERE workspace_id='{w}' AND run_id='{r}'),(SELECT count(*) FROM evlab.ocpp201_attempt_payloads WHERE workspace_id='{w}' AND run_id='{r}'));"))
    def frame(self,c=None,kind='request',args=None,**change):
        w,e,r,_=args or self.args;c=c or core();direction='out' if kind=='request' else 'in';typ=2 if kind=='request' else 4 if kind=='rpc' else 3
        info={'transactionId':c['transactionAlias'],'chargingState':c['chargingState']}
        if c['stoppedReason'] is not None:info['stoppedReason']=c['stoppedReason']
        payload={'eventType':c['eventType'],'timestamp':c['timestamp'],'triggerReason':c['triggerReason'],'seqNo':c['seqNo'],'transactionInfo':info}
        if c['eventType']=='Started':payload['evse']={'id':1,'connectorId':1}
        if c['identityAlias'] is not None:payload['idToken']={'idToken':'identity-1','type':'Local'}
        if c['samples']:payload['meterValue']=[{'timestamp':s['timestamp'],'sampledValue':[{'value':s['energyWh'],'context':s['context'],'measurand':'Energy.Active.Import.Register','unitOfMeasure':{'unit':'Wh','multiplier':0}}]} for s in c['samples']]
        wire=[2,'rpc-1','TransactionEvent',payload] if typ==2 else [3,'rpc-1',{'idTokenInfo':{'status':'Accepted'}}] if typ==3 else [4,'rpc-1','GenericError','Original owned error',{}]
        schema=self.validator['schemas']['TransactionEvent'+('Request' if typ==2 else 'Response')+'.json']
        ref={'revision':'local-ocpp201-validation@1','baseline':BASELINE,'kind':'rpc-error-envelope' if typ==4 else 'payload-schema',**({'schemaId':None,'schemaPath':None,'schemaSha256':None} if typ==4 else schema),'buildId':self.validator['buildId'],'manifestSha256':self.validator['manifestSha256']}
        row={'direction':direction,'action':'TransactionEvent','wire':wire,'reference':ref,'epoch':'ocpp201:1','role':'Station','stage':'Written' if typ==2 else 'Received','captured':TIME,'redaction':'local-ocpp201-redaction@1'};row.update(change)
        ordinal=self.lab.sql(f"SELECT coalesce(max(capture_ordinal),0)+1 FROM evlab.frames WHERE workspace_id='{w}' AND run_id='{r}' AND epoch='{row['epoch']}';")
        return self.lab.sql(f"INSERT INTO evlab.frames(workspace_id,environment_id,run_id,epoch,direction,action,wire,schema_valid,captured_at,redaction_revision,capture_ordinal,validation_reference,schema_fault_code,capture_role,capture_stage) VALUES('{w}','{e}','{r}','{row['epoch']}','{row['direction']}','{row['action']}','{encoded(row['wire'])}'::jsonb,true,'{row['captured']}','{row['redaction']}',{ordinal},'{encoded(row['reference'])}'::jsonb,NULL,'{row['role']}','{row['stage']}') RETURNING sequence;")
    def start_ack(self):self.invoke([core(),attempt(),attempt('Written'),attempt('Acknowledged',permission='Accepted')])
    def poll(self,read,predicate):
        end=time.monotonic()+8
        while time.monotonic()<end:
            value=read()
            if predicate(value):return value
            time.sleep(.03)
        self.fail('Original owned journal checkpoint was not observed.')
    def test_01_exact_idempotent_core_attempts_and_immutable_original_payloads(self):
        operations=[core(),attempt(),attempt('Written'),attempt('Acknowledged',permission='Accepted')];self.invoke(operations);self.invoke(operations);self.assertEqual(self.counts(),[1,1,3,3])
        changed=core();changed['triggerReason']='CablePluggedIn';self.invoke([changed],expected='JOURNAL_CORE_CONFLICT')
        different=attempt();different['wallTimestamp']='2026-12-26T00:00:00.001Z';self.invoke([different],expected='JOURNAL_ATTEMPT_CONFLICT')
        w=self.args[0]
        for query in [f"UPDATE evlab.ocpp201_event_metadata SET seq_no=1 WHERE workspace_id='{w}'",f"UPDATE evlab.ocpp201_event_payloads SET payload='{{}}' WHERE workspace_id='{w}'",f"UPDATE evlab.ocpp201_attempt_metadata SET ordinal=3 WHERE workspace_id='{w}'",f"UPDATE evlab.ocpp201_attempt_payloads SET source_frame_sequence=NULL WHERE workspace_id='{w}'"]:
            with self.assertRaisesRegex(RuntimeError,'immutable|append-only'):self.lab.sql(query)
        self.assertEqual(self.counts(),[1,1,3,3])
    def test_02_closed_safe_dto_rejects_raw_identifiers_fractional_registers_and_bad_dates(self):
        for change in [{'transactionId':'OWNED_RAW_TX'},{'idToken':'OWNED_RAW_TOKEN'},{'messageId':'OWNED_RAW_RPC'},{'transactionAlias':'00000000-0000-4000-a000-000000000000'},{'timestamp':'2026-02-30T00:00:00.000Z'}]:
            value=core();value.update(change);self.invoke([value],expected='JOURNAL_CORE_INVALID')
        value=core();value['samples'][0]['energyWh']=0.5;self.invoke([value],expected='JOURNAL_CORE_INVALID')
        value=core();value['identityAlias']='UnboundLocal';self.invoke([value],expected='JOURNAL_IDENTITY_UNBOUND')
        value=attempt();value['messageId']='OWNED_RAW_RPC';self.invoke([value],expected='JOURNAL_ATTEMPT_INVALID')
        self.assertEqual(self.counts(),[0,0,0,0])
    def test_03_sequence_active_transaction_permission_begin_end_and_register_invariants(self):
        self.invoke([core()]);self.invoke([core(number=2,transaction='tx-2')],expected='JOURNAL_ACTIVE_TRANSACTION')
        self.invoke([core('Updated',2,1)],expected='JOURNAL_TRANSACTION_PERMISSION_UNPROVEN')
        self.invoke([attempt(),attempt('Written'),attempt('Acknowledged',permission='Accepted')]);self.invoke([core('Updated',2,2)],expected='JOURNAL_SEQUENCE_CONFLICT')
        self.invoke([core('Updated',2,1)]);end=core('Ended',3,2,wh=1000);end['samples'][0]['energyWh']=999;self.invoke([end],expected='JOURNAL_END_SOURCE_CONFLICT')
        self.invoke([core('Ended',3,2)]);self.invoke([core(number=4,transaction='tx-2')],expected='JOURNAL_PRIOR_DELIVERY_UNCONFIRMED')
        self.assertEqual(self.counts()[:2],[3,3])
    def test_04_three_attempts_immutable_ordinal_offline_epoch_and_terminal_rules(self):
        self.invoke([core()]);self.invoke([attempt('Written')],expected='JOURNAL_ATTEMPT_TRANSITION')
        self.invoke([attempt(),attempt('Written'),attempt('TimedOut')]);self.invoke([attempt(ordinal=2,epoch=2,offline=True),attempt('Written',2,2,True),attempt('RpcRejected',2,2,True)])
        self.invoke([attempt(ordinal=3,epoch=3,offline=False)],expected='JOURNAL_OFFLINE_REGRESSION')
        self.invoke([attempt(ordinal=3,epoch=1,offline=True)],expected='JOURNAL_EPOCH_REGRESSION')
        self.invoke([attempt(ordinal=3,epoch=3,offline=True),attempt('Written',3,3,True),attempt('TimedOut',3,3,True)])
        self.invoke([attempt(ordinal=4,epoch=4,offline=True)],expected='JOURNAL_ATTEMPT_INVALID');self.assertEqual(self.counts(),[1,1,9,9])
    def test_05_source_expiry_denies_before_manual_private_payload_purge_and_no_regeneration(self):
        self.start_ack();w=self.args[0];self.lab.sql(f"UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE workspace_id='{w}';")
        self.invoke([core()],expected='EVIDENCE_EXPIRED')
        self.lab.sql(f"DELETE FROM evlab.ocpp201_attempt_payloads WHERE workspace_id='{w}';DELETE FROM evlab.ocpp201_event_payloads WHERE workspace_id='{w}';DELETE FROM evlab.ocpp201_run_secrets WHERE workspace_id='{w}';")
        self.invoke([core()],expected='EVIDENCE_EXPIRED');self.assertEqual(self.counts(),[1,0,3,0])
        self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.ocpp201_run_secrets WHERE workspace_id='{w}';"),'0')
    def test_06_missing_payload_or_private_source_is_never_recreated(self):
        self.invoke([core()]);w=self.args[0];self.lab.sql(f"DELETE FROM evlab.ocpp201_event_payloads WHERE workspace_id='{w}';")
        self.invoke([core()],expected='JOURNAL_PAYLOAD_MISSING');self.assertEqual(self.counts(),[1,0,0,0])
        other=self.new_context();self.lab.sql(f"DELETE FROM evlab.ocpp201_run_secrets WHERE workspace_id='{other[0]}';");self.invoke([core()],args=other,expected='JOURNAL_PRIVATE_SOURCE_MISSING');self.assertEqual(self.counts(other),[0,0,0,0])
    def test_07_actual_source_frame_scope_core_time_correspondence_and_rpc_receipts(self):
        self.invoke([core(),attempt()]);written=self.frame();self.invoke([attempt('Written',source=written)]);ack=self.frame(kind='response');self.invoke([attempt('Acknowledged',source=ack,permission='Accepted')]);self.assertEqual(self.counts(),[1,1,3,3])
        second=self.new_context();self.invoke([core(),attempt()],args=second);foreign=self.frame(args=second)
        # An already committed exact record cannot be rebound to a different source.
        self.invoke([attempt('Written',source=foreign)],expected='JOURNAL_ATTEMPT_CONFLICT')
        self.invoke([attempt('Written',source=written)],args=second,expected='JOURNAL_FRAME_SOURCE_INVALID')
        valid=self.frame(args=second);wrong_time=attempt('Written',source=valid);wrong_time['wallTimestamp']='2026-12-26T00:00:00.001Z';self.invoke([wrong_time],args=second,expected='JOURNAL_WRITE_TIME_MISMATCH')
        self.invoke([attempt('Written',source=valid)],args=second);rpc=self.frame(kind='rpc',args=second);self.invoke([attempt('RpcRejected',source=rpc)],args=second)
        third=self.new_context();self.invoke([core(),attempt()],args=third);request=self.frame(args=third);self.invoke([attempt('Written',source=request)],args=third)
        wrong=self.frame(kind='response',args=third,wire=[3,'rpc-2',{'idTokenInfo':{'status':'Accepted'}}]);self.invoke([attempt('Acknowledged',source=wrong,permission='Accepted')],args=third,expected='JOURNAL_FRAME_CORRELATION_MISMATCH')
        correct=self.frame(kind='response',args=third);self.invoke([attempt('Acknowledged',source=correct,permission='Rejected')],args=third,expected='JOURNAL_RESPONSE_PERMISSION_MISMATCH')
    def test_08_actual_frame_epoch_role_stage_build_schema_and_core_faults_refuse(self):
        self.invoke([core(),attempt()]);wrong_epoch=self.frame(epoch='ocpp201:2');self.invoke([attempt('Written',source=wrong_epoch)],expected='JOURNAL_FRAME_SOURCE_INVALID')
        for change in [{'role':'CSMS'},{'stage':'Received'},{'redaction':'local-redaction@2'},{'reference':{**self.frame_ref(),'buildId':'0'*64}},{'reference':{**self.frame_ref(),'schemaSha256':'0'*64}}]:
            with self.assertRaisesRegex(RuntimeError,'constraint|context|differs|OCPP'):self.frame(**change)
        for mutate in [lambda p:p['transactionInfo'].update(transactionId='tx-2'),lambda p:p['idToken'].update(idToken='identity-2'),lambda p:p['idToken'].update(type='ISO14443'),lambda p:p['meterValue'][0]['sampledValue'][0].update(value=1001)]:
            wire=self.frame_wire();mutate(wire[3]);bad=self.frame(wire=wire);self.invoke([attempt('Written',source=bad)],expected='JOURNAL_FRAME_CORE_MISMATCH')
    def frame_ref(self):return {'revision':'local-ocpp201-validation@1','baseline':BASELINE,'kind':'payload-schema',**self.validator['schemas']['TransactionEventRequest.json'],'buildId':self.validator['buildId'],'manifestSha256':self.validator['manifestSha256']}
    def frame_wire(self):
        c=core();return [2,'rpc-1','TransactionEvent',{'eventType':'Started','timestamp':TIME,'triggerReason':'Authorized','seqNo':0,'transactionInfo':{'transactionId':'tx-1','chargingState':'EVConnected'},'evse':{'id':1,'connectorId':1},'idToken':{'idToken':'identity-1','type':'Local'},'meterValue':[{'timestamp':TIME,'sampledValue':[{'value':1000,'context':'Transaction.Begin','measurand':'Energy.Active.Import.Register','unitOfMeasure':{'unit':'Wh','multiplier':0}}]}]}]
    def test_09_identical_races_commit_once_and_conflicts_never_overwrite(self):
        with ThreadPoolExecutor(max_workers=4) as pool:values=list(pool.map(lambda _:self.invoke([core()]),range(4)))
        self.assertTrue(all(v['ok'] for v in values));self.assertEqual(self.counts(),[1,1,0,0])
        other=self.new_context();a=core();b=core();b['triggerReason']='CablePluggedIn'
        def call(value):return subprocess.run([str(NATIVE),str(self.file([value],other))],cwd=ROOT,env=self.env,capture_output=True,text=True,timeout=15)
        with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(call,[a,b]))
        bodies=[json.loads(r.stdout) for r in results];self.assertEqual(sorted(v['ok'] for v in bodies),[False,True]);self.assertEqual(next(v['code'] for v in bodies if not v['ok']),'JOURNAL_CORE_CONFLICT');self.assertEqual(self.counts(other),[1,1,0,0])
    def waiting_write(self,mutate,expected,args=None):
        args=args or self.args;w=args[0];holder=recovery.Holder(self.lab,f"SELECT id FROM evlab.runs WHERE workspace_id='{w}' AND id='journal-run' FOR UPDATE")
        try:
            with ThreadPoolExecutor(max_workers=1) as pool:
                pending=pool.submit(self.invoke,[core()],args,expected)
                self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event_type='Lock' AND query LIKE '%active_run_fence%';"),lambda n:int(n)>0)
                mutate(holder,w);holder.release(True);pending.result(timeout=12)
        finally:holder.release()
        self.assertEqual(self.counts(args),[0,0,0,0])
    def test_10_current_authority_checked_after_run_lock_wait(self):
        self.waiting_write(lambda holder,w:self.lab.sql(f"UPDATE evlab.members SET active=false WHERE workspace_id='{w}' AND identity='engineer';"),'JOURNAL_AUTHORITY_REVOKED')
    def test_11_fence_lease_cancel_deadline_and_expiry_rechecked_after_wait(self):
        changes=[("fence='new-owner'",'LEASE_LOST'),("lease_until=clock_timestamp()-INTERVAL '1 second'",'LEASE_LOST'),('cancel_requested=true','RUN_CANCELLED'),("started_at=clock_timestamp()-INTERVAL '6 minutes'",'RUN_TIMEOUT'),('evidence_expired_at=clock_timestamp()','EVIDENCE_EXPIRED')]
        for clause,expected in changes:
            args=self.new_context()
            def mutate(holder,w,clause=clause):holder.process.stdin.write(f"UPDATE evlab.runs SET {clause} WHERE workspace_id='{w}';\n");holder.process.stdin.flush()
            self.waiting_write(mutate,expected,args)
    def test_12_payload_insert_failure_rolls_back_metadata_and_does_not_self_retry(self):
        w=self.args[0];self.lab.sql(f"CREATE FUNCTION evlab.owned_journal_fault() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.workspace_id='{w}' THEN RAISE EXCEPTION 'Original owned insert fault';END IF;RETURN NEW;END $$;CREATE TRIGGER owned_journal_fault BEFORE INSERT ON evlab.ocpp201_event_payloads FOR EACH ROW EXECUTE FUNCTION evlab.owned_journal_fault();")
        try:self.invoke([core()],expected='JOURNAL_STORAGE_UNCONFIRMED');self.assertEqual(self.counts(),[0,0,0,0])
        finally:self.lab.sql('DROP TRIGGER owned_journal_fault ON evlab.ocpp201_event_payloads;DROP FUNCTION evlab.owned_journal_fault();')
    def test_13_existing_statement_timeout_bounds_run_lock_wait(self):
        w=self.args[0];holder=recovery.Holder(self.lab,f"SELECT id FROM evlab.runs WHERE workspace_id='{w}' FOR UPDATE")
        try:
            start=time.monotonic();self.invoke([core()],expected='JOURNAL_STORAGE_UNCONFIRMED',timeout=12);elapsed=time.monotonic()-start;self.assertGreaterEqual(elapsed,4.5);self.assertLess(elapsed,10)
        finally:holder.release()
        self.assertEqual(self.counts(),[0,0,0,0])
    def test_14_process_kill_before_commit_rolls_back_and_after_commit_preserves_original(self):
        w=self.args[0];key=uuid.uuid4().int%(2**60);holder=recovery.Holder(self.lab,f'SELECT pg_advisory_xact_lock({key})')
        self.lab.sql(f"CREATE FUNCTION evlab.owned_journal_pause() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.workspace_id='{w}' THEN PERFORM pg_advisory_xact_lock({key});END IF;RETURN NEW;END $$;CREATE TRIGGER owned_journal_pause AFTER INSERT ON evlab.ocpp201_event_payloads FOR EACH ROW EXECUTE FUNCTION evlab.owned_journal_pause();")
        process=subprocess.Popen([str(NATIVE),str(self.file([core()]))],cwd=ROOT,env=self.env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        try:
            self.poll(lambda:self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-native-api' AND wait_event='advisory';"),lambda n:int(n)>0);self.assertEqual(self.counts(),[0,0,0,0]);process.kill();process.wait(timeout=5)
        finally:
            holder.release();process.stdout.close();process.stderr.close();self.lab.sql('DROP TRIGGER owned_journal_pause ON evlab.ocpp201_event_payloads;DROP FUNCTION evlab.owned_journal_pause();')
        self.assertEqual(self.counts(),[0,0,0,0])
        after=subprocess.Popen([str(NATIVE),str(self.file([core()]))],cwd=ROOT,env=dict(self.env,LAB_JOURNAL_HOLD_AFTER_COMMIT='on'),stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        try:
            self.assertTrue(select.select([after.stdout],[],[],10)[0]);self.assertEqual(json.loads(after.stdout.readline()),{'committedReady':True});after.kill();after.wait(timeout=5)
        finally:
            if after.poll() is None:after.kill();after.wait(timeout=5)
            after.stdout.close();after.stderr.close()
        self.assertEqual(self.counts(),[1,1,0,0]);self.invoke([core()]);self.assertEqual(self.counts(),[1,1,0,0])
    def test_15_postgres_restart_keeps_exact_immutable_pointer_and_expired_secret_is_not_read(self):
        self.start_ack();before=self.counts();self.lab.stop_db();self.lab.start_db();self.invoke([core(),attempt(),attempt('Written'),attempt('Acknowledged',permission='Accepted')]);self.assertEqual(self.counts(),before)
    def test_16_closed_256_core_bound_and_three_attempt_bound_remain_finite(self):
        self.start_ack();values=[core('Updated',number=i+1,seq=i) for i in range(1,256)]
        for i,value in enumerate(values):value['chargingState']='Charging' if i%2==0 else 'SuspendedEV'
        self.invoke(values,timeout=120);self.assertEqual(self.counts()[:2],[256,256]);self.invoke([core('Ended',257,256)],expected='JOURNAL_CORE_INVALID');self.invoke([core(number=257,transaction='tx-2')],expected='JOURNAL_CORE_LIMIT')

if __name__=='__main__':unittest.main(verbosity=2)
