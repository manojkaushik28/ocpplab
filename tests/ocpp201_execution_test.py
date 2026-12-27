"""Owned native/PG/socket bridge qualification; never connects to normal services."""
import hashlib,json,os,select,shutil,subprocess,sys,time,unittest,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
import workspace_lab
from ocpp201_journal_test import PrivateJournalLab,BASELINE,TIME,encoded

OUT=ROOT/'.local/dev045-execution';NATIVE=OUT/'native-execution'
PROFILE='local-ocpp201-internal@1'
def step(kind,**extra):return {'id':'Step'+uuid.uuid4().hex[:10],'title':'Owned '+kind,'description':'Original isolated integration step.','kind':kind,**extra}
class Ocpp201Execution(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not NATIVE.is_file():raise RuntimeError('Build dedicated native execution helper first.')
        OUT.mkdir(parents=True,exist_ok=True);cls.lab=PrivateJournalLab();cls.addClassCleanup(cls.cleanup_owned);cls.lab.initialize();cls.results=[]
        cls.env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=cls.lab.db.PORT,LAB_DB_USER='lab',LAB_DB_NAME=workspace_lab.DATABASE,LAB_QUALIFICATION_DATA_DIR=str(cls.lab.db.DATA))
    @classmethod
    def cleanup_owned(cls):
        lab=cls.lab;lab.close();data=lab.db.DATA
        if data.exists():
            if data.is_symlink() or not data.resolve().is_relative_to(lab.output.resolve()) or int(lab.db.PORT)==55439 or (data/'postmaster.pid').exists():raise RuntimeError('Refusing to remove non-owned/running execution PGDATA.')
            if subprocess.run([lab.db.tool('pg_ctl'),'-D',str(data),'status'],capture_output=True).returncode==0:raise RuntimeError('Owned execution PostgreSQL unexpectedly running.')
            receipt={'fixture':str(lab.output.relative_to(ROOT)),'port':lab.db.PORT,'normalPortExcluded':True,'stopped':True,'dataRemovedAfterStop':True,'migrations':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in (lab.db.ROOT/'apps/api/migrations').glob('*.sql')}}
            shutil.rmtree(data);(OUT/'postgres-fixture-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n')
        if hasattr(cls,'results'):(OUT/'native-case-results.json').write_text(json.dumps(cls.results,indent=2)+'\n')
    def context(self,steps,boot='Accepted',decision='Accepted',initial=1000,assertions=None):
        w='exec-'+uuid.uuid4().hex[:12]
        fixture={'format':'local-ocpp201-reference@1','profile':PROFILE,'bootResponses':[{'status':boot,'intervalSeconds':60}],'identities':[{'alias':'LocalDriver','decision':decision,'validUntil':None,'cacheExpiry':None,'evseIds':[1]}],'logicalEpoch':TIME,'meterUnit':'Wh','initialEnergyWh':initial}
        common={'protocol':'OCPP 2.0.1','baselineId':BASELINE,'profile':PROFILE}
        model={'format':'local-ocpp201-model@1',**common,'name':'Owned integration model','description':'Original native integration definition.','kind':'AC','maxPowerKw':22,'connectorType':'Type2','vendorName':'EV Charging Lab','wireModel':'Owned201','firmwareVersion':'fixture-1'}
        suite={'format':'local-ocpp201-suite@1',**common,'name':'Owned integration suite','description':'Original actual-wire qualification.','fixture':fixture,'steps':steps,'assertions':assertions or [{'id':'ObservedRegistration','title':'Observe actual registration','description':'Required original assertion, evaluated separately.','afterStep':len(steps)-1,'subject':'registration','expected':boot,'required':True}]}
        snapshot={'executionFixture':'native-owned-execution@1','membershipRevision':1,'protocol':'OCPP 2.0.1','baseline':BASELINE,'profile':PROFILE,'model':{'revisionId':'execution-model@1'},'target':{'revisionId':'ocpp201-internal@1'},'suite':{'revisionId':'execution-suite@1'}}
        self.lab.sql(f"""BEGIN;
         INSERT INTO evlab.workspaces VALUES('{w}','Original owned execution fixture');
         INSERT INTO evlab.projects(workspace_id,id,name) VALUES('{w}','engineering','Engineering');
         INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES('{w}','local','engineering','Local');
         INSERT INTO evlab.members(workspace_id,identity,role) VALUES('{w}','engineer','Operator');
         SELECT evlab.ensure_internal_201_target('{w}','local');
         INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind,schema_revision) VALUES('{w}','local','execution-model@1','Owned integration model','OCPP 2.0.1','{encoded(model)}'::jsonb,'execution-model','AC','local-ocpp201-model@1');
         INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by) VALUES('{w}','local','execution-suite@1','Owned integration suite','{encoded(suite)}'::jsonb,'engineer');
         INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES('{w}','local','execution-station','EXECUTION-OWNED','execution-model@1','ocpp201-internal@1');
         INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,state,snapshot,fence,lease_until,started_at,execution_phase) VALUES('{w}','local','execution-run','execution-station','execution-suite@1','engineer','Running','{encoded(snapshot)}'::jsonb,'execution-fence',clock_timestamp()+INTERVAL '3 minutes',clock_timestamp(),'Executing');
         INSERT INTO evlab.ocpp201_run_secrets(workspace_id,environment_id,run_id,identity_seed) VALUES('{w}','local','execution-run',repeat('7',64));COMMIT;""")
        return [w,'local','execution-run','execution-fence']
    def file(self,args,steps,**extra):
        path=OUT/('input-'+uuid.uuid4().hex+'.json');path.write_text(json.dumps({'args':args,'steps':steps,'prepare':True,**extra},separators=(',',':'))+'\n');return path
    def invoke(self,args,steps,expected=None,**extra):
        done=subprocess.run([str(NATIVE),str(self.file(args,steps,**extra))],cwd=ROOT,env=self.env,capture_output=True,text=True,timeout=90)
        self.assertEqual(done.stderr,'');body=json.loads(done.stdout)
        self.results.append({'test':self.id().split('.')[-1],'ok':body['ok'],'code':body.get('code'),'completedSteps':len(body['receipts'])})
        self.assertEqual(done.returncode,2 if expected else 0,body)
        if expected:self.assertEqual(body['code'],expected,body)
        else:self.assertTrue(body['ok']);self.assertTrue(body['isolatedNativePgSocket']);self.assertFalse(body['mainPlatformEnabled'])
        text=json.dumps(body);self.assertNotIn('identity_seed',text);self.assertNotIn('7777777777777777777777777777777777777777777777777777777777777777',text)
        return body
    def counts(self,args):
        w=args[0];return json.loads(self.lab.sql(f"SELECT json_build_array((SELECT count(*) FROM evlab.frames WHERE workspace_id='{w}'),(SELECT count(*) FROM evlab.ocpp201_event_metadata WHERE workspace_id='{w}'),(SELECT count(*) FROM evlab.ocpp201_step_metadata WHERE workspace_id='{w}'),(SELECT count(*) FROM evlab.ocpp201_execution_metadata WHERE workspace_id='{w}'));"))
    def workflow(self):return [step('connect'),step('boot'),step('plug'),step('authorize',alias='LocalDriver'),step('begin-charging'),step('meter',value=1250),step('stop',alias='LocalDriver'),step('unplug')]
    def test_01_complete_real_wire_durable_journal_and_checkpoints(self):
        steps=self.workflow();args=self.context(steps);body=self.invoke(args,list(range(len(steps))));last=body['receipts'][-1]
        self.assertTrue(last['snapshot']['complete']);self.assertEqual(last['snapshot']['energyWh'],1250);self.assertIsNone(last['snapshot']['transaction']);self.assertEqual(len(last['coreIds']),4)
        counts=self.counts(args);self.assertEqual(counts[1:],[4,8,1]);self.assertGreater(counts[0],0);self.assertEqual(len(last['frameSequences']),counts[0])
        w=args[0];self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.ocpp201_step_metadata m JOIN evlab.ocpp201_step_payloads p USING(workspace_id,environment_id,run_id,step_index) WHERE m.workspace_id='{w}';"),'8')
        self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.frames WHERE workspace_id='{w}' AND wire::text ~ '\"(m-|l-)[a-f0-9]';"),'0')
    def test_02_rejected_boot_is_observed_without_transaction(self):
        args=self.context([step('connect'),step('boot')],boot='Rejected');body=self.invoke(args,[0,1]);self.assertEqual(body['receipts'][-1]['snapshot']['registration'],'Rejected');self.assertFalse(body['receipts'][-1]['snapshot']['complete']);self.assertEqual(self.counts(args),[2,0,2,1])
    def test_03_rejected_authorize_has_zero_committed_events(self):
        args=self.context([step('connect'),step('boot'),step('authorize',alias='LocalDriver')],decision='Blocked');body=self.invoke(args,[0,1,2]);self.assertIsNone(body['receipts'][-1]['snapshot']['authorizedAlias']);self.assertEqual(self.counts(args),[6,0,3,1])
    def test_04_offline_periodic_events_replay_at_new_epoch(self):
        steps=self.workflow()[:5]+[step('disconnect'),step('advance',value=10000),step('reconnect'),step('stop',alias='LocalDriver')];args=self.context(steps);body=self.invoke(args,list(range(len(steps))));offline=body['receipts'][6]['snapshot'];final=body['receipts'][-1]['snapshot']
        self.assertEqual(offline['queued'],2);self.assertEqual(final['epoch'],2);self.assertEqual(final['queued'],0);self.assertEqual(final['acknowledged'],5);self.assertTrue(final['complete'])
        w=args[0];self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.ocpp201_attempt_payloads WHERE workspace_id='{w}' AND payload->>'outcome'='Written' AND payload->>'offline'='true';"),'2')
    def test_05_authority_revoked_before_traffic(self):
        args=self.context(self.workflow());self.invoke(args,[0,1],expected='EXECUTION_AUTHORITY_REVOKED',fault='revoke',faultBefore=1);self.assertEqual(self.counts(args),[0,0,1,1])
    def test_06_changed_admission_source_blocks_next_step(self):
        args=self.context(self.workflow());self.invoke(args,[0,1],expected='OCPP201_EXECUTION_SOURCE_CHANGED',fault='source-change',faultBefore=1);self.assertEqual(self.counts(args),[0,0,1,1])
    def test_07_deleted_private_source_cannot_be_reconstructed(self):
        args=self.context(self.workflow());self.invoke(args,[0,1],expected='OCPP201_EXECUTION_SOURCE_CONTEXT',fault='seed-delete',faultBefore=1);self.assertEqual(self.counts(args),[0,0,1,1])
    def test_08_duplicate_start_reservation_refused_without_socket(self):
        args=self.context(self.workflow());self.invoke(args,[],expected='OCPP201_EXECUTION_RESUME_REFUSED',fault='duplicate-open');self.assertEqual(self.counts(args),[0,0,0,1])
    def test_09_closed_bridge_cannot_resume_or_duplicate_wire(self):
        args=self.context(self.workflow());self.invoke(args,[0,1]);before=self.counts(args);self.invoke(args,[0,1],expected='OCPP201_EXECUTION_RESUME_REFUSED',prepare=False);self.assertEqual(self.counts(args),before)
    def test_10_cancelled_source_stops_before_boot(self):
        args=self.context(self.workflow());self.invoke(args,[0,1],expected='RUN_CANCELLED',fault='cancel',faultBefore=1);self.assertEqual(self.counts(args),[0,0,1,1])
    def test_11_expired_source_stops_before_boot(self):
        args=self.context(self.workflow());self.invoke(args,[0,1],expected='OCPP201_EXECUTION_RUN_UNAVAILABLE',fault='expire',faultBefore=1);self.assertEqual(self.counts(args),[0,0,1,1])
    def test_12_step_order_refusal_does_not_fabricate_checkpoint(self):
        args=self.context(self.workflow());self.invoke(args,[1],expected='OCPP201_EXECUTION_STEP_ORDER');self.assertEqual(self.counts(args),[0,0,0,1])
    def test_13_core_commit_failure_prevents_transaction_wire(self):
        args=self.context(self.workflow());w=args[0]
        self.lab.sql(f"CREATE OR REPLACE FUNCTION evlab.owned_execution_core_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.workspace_id='{w}' THEN RAISE EXCEPTION 'Owned injected journal failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER owned_execution_core_failure BEFORE INSERT ON evlab.ocpp201_event_payloads FOR EACH ROW EXECUTE FUNCTION evlab.owned_execution_core_failure();")
        try:self.invoke(args,[0,1,2,3],expected='EVENT_CORE_COMMIT_FAILED')
        finally:self.lab.sql('DROP TRIGGER owned_execution_core_failure ON evlab.ocpp201_event_payloads; DROP FUNCTION evlab.owned_execution_core_failure();')
        self.assertEqual(self.counts(args),[8,0,3,1]);self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.frames WHERE workspace_id='{w}' AND action='TransactionEvent';"),'0')
    def test_14_killed_worker_never_invents_end_or_resumes(self):
        args=self.context(self.workflow());process=subprocess.Popen([str(NATIVE),str(self.file(args,[0,1,2,3],fault='hold',faultBefore=3))],cwd=ROOT,env=self.env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        try:
            ready=select.select([process.stdout],[],[],30)[0];self.assertTrue(ready,'Owned checkpoint not reached.');self.assertTrue(json.loads(process.stdout.readline())['checkpointReady']);process.kill();process.communicate(timeout=10)
        finally:
            if process.poll() is None:process.kill();process.communicate(timeout=10)
        before=self.counts(args);self.assertEqual(before[1:],[1,4,1]);w=args[0];self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.ocpp201_event_metadata WHERE workspace_id='{w}' AND event_type='Ended';"),'0');self.invoke(args,[0],expected='OCPP201_EXECUTION_RESUME_REFUSED',prepare=False);self.assertEqual(self.counts(args),before)
    def plans(self,index,values):return [{'id':'Assertion'+str(n),'title':'Observe '+subject,'description':'Original source-backed integration comparison.','afterStep':index,'subject':subject,'expected':expected,'required':True} for n,(subject,expected) in enumerate(values)]
    def check_counts(self,args):
        w=args[0];return json.loads(self.lab.sql(f"SELECT json_build_array((SELECT count(*) FROM evlab.ocpp201_check_metadata WHERE workspace_id='{w}'),(SELECT count(*) FROM evlab.ocpp201_check_payloads WHERE workspace_id='{w}'),(SELECT count(*) FROM evlab.ocpp201_check_sources WHERE workspace_id='{w}'));"))
    def test_15_multiple_authored_assertions_from_actual_sources_replay_once(self):
        steps=self.workflow();plans=self.plans(7,[('registration','Accepted'),('authorized',False),('transaction-active',False),('event-count',4),('acknowledged-count',4),('queued-count',0),('energy-wh',1250)]);args=self.context(steps,assertions=plans)
        body=self.invoke(args,list(range(8)),evaluate=True,replayChecks=True);self.assertEqual([c['checkId'] for c in body['checks']],[p['id'] for p in plans]);self.assertEqual([c['status'] for c in body['checks']],['Passed']*7,body['checks']);counts=self.check_counts(args);self.assertEqual(counts[:2],[7,7]);self.assertGreater(counts[2],7)
    def test_16_negative_boot_zero_events_are_proven_without_fake_transaction(self):
        steps=[step('connect'),step('boot')];args=self.context(steps,boot='Rejected',assertions=self.plans(1,[('registration','Rejected'),('event-count',0),('transaction-active',False),('energy-wh',1000)]));body=self.invoke(args,[0,1],evaluate=True);self.assertEqual([c['status'] for c in body['checks']],['Passed']*4,body['checks']);self.assertEqual(self.counts(args),[2,0,2,1]);self.assertFalse(body['receipts'][-1]['snapshot']['complete'])
    def test_17_negative_authorization_zero_events_use_correlated_response(self):
        steps=[step('connect'),step('boot'),step('authorize',alias='LocalDriver')];args=self.context(steps,decision='Blocked',assertions=self.plans(2,[('authorized',False),('event-count',0),('queued-count',0)]));body=self.invoke(args,[0,1,2],evaluate=True);self.assertEqual([c['status'] for c in body['checks']],['Passed']*3,body['checks'])
    def test_18_assertion_mismatch_is_failed_comparison(self):
        steps=[step('connect'),step('boot')];args=self.context(steps,assertions=self.plans(1,[('registration','Rejected')]));body=self.invoke(args,[0,1],evaluate=True);self.assertEqual(body['checks'][0]['status'],'Failed');self.assertEqual(body['checks'][0]['actual'],'Accepted');self.assertEqual(body['checks'][0]['reason'],'ASSERTION_MISMATCH')
    def test_19_missing_core_payload_cannot_prove_zero_or_snapshot_energy(self):
        steps=self.workflow();args=self.context(steps,assertions=self.plans(7,[('energy-wh',1250)]));body=self.invoke(args,list(range(8)),evaluate=True,fault='delete-core-payload-before-check');self.assertEqual(body['checks'][0]['status'],'Inconclusive');self.assertIsNone(body['checks'][0]['actual']);self.assertEqual(body['checks'][0]['refs'],[]);self.assertEqual(self.check_counts(args),[1,1,0])
    def test_20_deleted_check_payload_is_never_regenerated_by_replay(self):
        steps=[step('connect'),step('boot')];args=self.context(steps);body=self.invoke(args,[0,1],evaluate=True,expected='OCPP201_ASSERTION_PAYLOAD_UNAVAILABLE',fault='delete-check-payload-before-replay');self.assertEqual(body['checks'][0]['status'],'Passed');self.assertEqual(self.check_counts(args)[:2],[1,0])
    def test_21_authority_loss_after_comparison_insert_rolls_back_all_rows(self):
        args=self.context([step('connect'),step('boot')]);self.invoke(args,[0,1],evaluate=True,expected='ASSERTION_FIXTURE_GUARD_REVOKED',fault='assertion-guard');self.assertEqual(self.check_counts(args),[0,0,0])
    def test_22_cross_run_frame_source_and_mutations_are_denied(self):
        first=self.context([step('connect'),step('boot')]);self.invoke(first,[0,1],evaluate=True);second=self.context([step('connect'),step('boot')]);self.invoke(second,[0,1]);foreign=self.lab.sql(f"SELECT min(sequence) FROM evlab.frames WHERE workspace_id='{second[0]}';");w=first[0]
        with self.assertRaisesRegex(RuntimeError,'scoped admitted evidence source'):
            self.lab.sql(f"INSERT INTO evlab.ocpp201_check_sources(workspace_id,environment_id,run_id,check_id,source_kind,source_id,fingerprint) VALUES('{w}','local','execution-run','ObservedRegistration','Frame','{foreign}',repeat('0',64));")
        for query in [f"UPDATE evlab.ocpp201_step_payloads SET payload='{{}}' WHERE workspace_id='{w}'",f"UPDATE evlab.ocpp201_check_metadata SET result_status='Failed' WHERE workspace_id='{w}'",f"DELETE FROM evlab.ocpp201_check_sources WHERE workspace_id='{w}'"]:
            with self.assertRaisesRegex(RuntimeError,'immutable|append-only'):self.lab.sql(query)
    def test_23_changed_source_between_checkpoint_and_comparison_is_denied(self):
        args=self.context([step('connect'),step('boot')]);self.invoke(args,[0,1],evaluate=True,expected='OCPP201_ASSERTION_EXECUTION_SOURCE_CHANGED',fault='assertion-source-change');self.assertEqual(self.check_counts(args),[0,0,0])
    def test_24_capture_failure_stays_failed_on_cleanup_replay(self):
        args=self.context([step('connect'),step('boot')]);w=args[0]
        self.lab.sql(f"CREATE OR REPLACE FUNCTION evlab.owned_execution_capture_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.workspace_id='{w}' THEN RAISE EXCEPTION 'Owned injected capture failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER owned_execution_capture_failure BEFORE INSERT ON evlab.frames FOR EACH ROW EXECUTE FUNCTION evlab.owned_execution_capture_failure();")
        try:body=self.invoke(args,[0,1],expected='RECORDING_FAILED')
        finally:self.lab.sql('DROP TRIGGER owned_execution_capture_failure ON evlab.frames; DROP FUNCTION evlab.owned_execution_capture_failure();')
        self.assertTrue(body['cleanupFirstFailed']);self.assertTrue(body['cleanupRepeatFailed']);self.assertEqual(self.counts(args),[0,0,1,1])
    def test_25_expired_cleanup_deadline_stays_uncertain_on_retry(self):
        args=self.context([step('connect'),step('boot')]);body=self.invoke(args,[0,1],expected='CLEANUP_TIMEOUT',fault='cleanup-expired');self.assertTrue(body['cleanupFirstFailed']);self.assertTrue(body['cleanupRepeatFailed']);self.assertEqual(self.counts(args),[4,0,2,1])
    def retention_case(self,mode):
        steps=self.workflow();args=self.context(steps,assertions=self.plans(7,[('registration','Accepted'),('energy-wh',1250)]));body=self.invoke(args,list(range(8)),evaluate=True,retention=mode);self.assertEqual([check['status'] for check in body['checks']],['Passed']*2,body['checks']);self.assertTrue(body['retention']['actualSweep']);self.assertFalse(body['retention']['automaticSchedulerQualified']);return args,body['retention']
    def assert_private_purged_metadata_retained(self,before,after):
        for key in ['secrets','events','attempts','steps','checks','frames']:self.assertEqual(after[key],0,(key,after))
        for key in ['sources','event_metadata','step_metadata','check_metadata']:self.assertEqual(after[key],before[key]);self.assertGreater(after[key],0)
    def test_26_actual_sweep_purges_all_private_sources_and_retains_metadata(self):
        args,value=self.retention_case('expired');self.assert_private_purged_metadata_retained(value['before'],value['after']);self.assertEqual(value['runsExpired'],1);self.assertFalse(value['failed'])
    def test_27_actual_sweep_preserves_unexpired_terminal_sources(self):
        args,value=self.retention_case('unexpired');self.assertEqual(value['after'],value['before']);self.assertEqual(value['runsExpired'],0)
    def test_28_actual_sweep_never_purges_running_even_with_expiry_marker(self):
        args,value=self.retention_case('running');self.assertEqual(value['after'],value['before']);self.assertEqual(value['runsExpired'],0)
    def test_29_tombstone_residual_private_payloads_are_found_and_purged(self):
        args,value=self.retention_case('leftover');self.assert_private_purged_metadata_retained(value['before'],value['after']);self.assertEqual(value['leftoverEligible'],1);self.assert_private_purged_metadata_retained(value['before'],value['repeated'])
    def test_30_retention_failure_rolls_back_payload_and_frame_deletions(self):
        args,value=self.retention_case('rollback');self.assertTrue(value['failed']);self.assertEqual(value['after'],value['before']);self.assertIsNone(value['runsExpired'])
    def finished(self,steps=None,plans=None,**extra):
        steps=steps or self.workflow();args=self.context(steps,assertions=plans);body=self.invoke(args,list(range(len(steps))),evaluate=True,finish=True,**extra);return args,body
    def test_31_terminal_seal_and_independent_current_reader_verify_actual_sources(self):
        args,body=self.finished();self.assertEqual(body['terminal']['current']['gate'],'Passed',body['terminal']);self.assertEqual(body['currentTerminal']['current']['gate'],'Passed',body['currentTerminal']);self.assertEqual(body['currentTerminal']['recorded'],{'state':'Passed','gate':'Passed','cleanup':'Complete'});self.assertEqual(body['currentTerminal']['delivery']['totalCores'],4);self.assertEqual(body['currentTerminal']['delivery']['acknowledged'],4)
        w=args[0];self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.ocpp201_terminal_metadata WHERE workspace_id='{w}';"),'1');self.assertGreater(int(self.lab.sql(f"SELECT count(*) FROM evlab.ocpp201_terminal_sources WHERE workspace_id='{w}';")),0)
    def test_32_negative_boot_can_have_a_verified_passing_terminal_without_events(self):
        steps=[step('connect'),step('boot')];args=self.context(steps,boot='Rejected');body=self.invoke(args,[0,1],evaluate=True,finish=True);self.assertEqual(body['currentTerminal']['current']['gate'],'Passed',body['currentTerminal']);self.assertEqual(body['currentTerminal']['delivery']['totalCores'],0);self.assertFalse(body['receipts'][-1]['snapshot']['complete'])
    def test_33_unended_transaction_blocks_terminal_despite_passing_comparison(self):
        steps=self.workflow()[:5];args,body=self.finished(steps,self.plans(4,[('transaction-active',True)]));self.assertEqual(body['checks'][0]['status'],'Passed');self.assertEqual(body['terminal']['current']['gate'],'Blocked');self.assertEqual(body['terminal']['recorded']['gate'],'Blocked');self.assertEqual(body['terminal']['recorded']['state'],'InfrastructureError');self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.ocpp201_event_metadata WHERE workspace_id='{args[0]}' AND event_type='Ended';"),'0')
    def test_34_missing_required_comparison_cannot_be_promoted_by_terminal_writer(self):
        steps=self.workflow();args=self.context(steps);body=self.invoke(args,list(range(8)),finish=True);self.assertEqual(body['terminal']['current']['gate'],'Blocked');self.assertEqual(body['terminal']['recorded']['gate'],'Blocked');self.assertEqual(body['terminal']['recorded']['state'],'InfrastructureError')
    def test_35_recorded_blocked_outcome_never_upgrades_on_current_read(self):
        args,body=self.finished(finishState='Failed');self.assertEqual(body['checks'][0]['status'],'Passed');self.assertEqual(body['terminal']['recorded']['state'],'Failed');self.assertEqual(body['currentTerminal']['current']['gate'],'Blocked');self.assertEqual(body['currentTerminal']['recorded']['gate'],'Blocked')
    def test_36_historical_proof_survives_later_station_reconfiguration(self):
        args,body=self.finished(finishMutation='rebind');self.assertEqual(body['currentTerminal']['current']['gate'],'Passed',body['currentTerminal']);self.assertEqual(body['currentTerminal']['recorded']['state'],'Passed')
    def test_37_historical_proof_does_not_reconstruct_or_require_private_seed(self):
        args,body=self.finished(finishMutation='seed-delete');self.assertEqual(body['currentTerminal']['current']['gate'],'Passed',body['currentTerminal']);self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.ocpp201_run_secrets WHERE workspace_id='{args[0]}';"),'0')
    def test_38_deleted_frame_blocks_current_proof_and_preserves_original_pass(self):
        args,body=self.finished(finishMutation='frame-delete');self.assertEqual(body['terminal']['current']['gate'],'Passed');self.assertEqual(body['currentTerminal']['recorded']['gate'],'Passed');self.assertEqual(body['currentTerminal']['current']['gate'],'Blocked');self.assertGreater(int(self.lab.sql(f"SELECT source_count FROM evlab.ocpp201_terminal_metadata WHERE workspace_id='{args[0]}';")),0)
    def test_39_deleted_comparison_payload_blocks_current_proof_without_regeneration(self):
        args,body=self.finished(finishMutation='check-delete');self.assertEqual(body['currentTerminal']['recorded']['gate'],'Passed');self.assertEqual(body['currentTerminal']['current']['gate'],'Blocked');self.assertEqual(self.check_counts(args)[:2],[1,0])
    def test_40_expired_current_reader_keeps_recorded_metadata_and_blocks_payload_proof(self):
        args,body=self.finished(finishMutation='expire');self.assertEqual(body['currentTerminal']['source']['state'],'Expired');self.assertEqual(body['currentTerminal']['recorded']['gate'],'Passed');self.assertEqual(body['currentTerminal']['current']['gate'],'Blocked');self.assertEqual(body['currentTerminal']['checks'][0]['recordedStatus'],'Passed')
    def test_41_actual_sweep_purges_terminal_payload_but_retains_expected_inventory(self):
        args,body=self.finished(retention='expired');value=body['retention'];self.assertEqual(body['terminal']['current']['gate'],'Passed',body['terminal']);self.assertEqual(value['before']['terminal_payloads'],1);self.assertEqual(value['after']['terminal_payloads'],0);self.assertEqual(value['after']['terminal_metadata'],1);self.assertEqual(value['after']['terminal_sources'],value['before']['terminal_sources']);self.assertGreater(value['after']['terminal_sources'],0);self.assertEqual(value['currentResultAfterSweep']['recorded']['gate'],'Passed');self.assertEqual(value['currentResultAfterSweep']['current']['gate'],'Blocked');self.assertEqual(value['currentResultAfterSweep']['source']['state'],'Expired');self.assert_private_purged_metadata_retained(value['before'],value['after'])
    def test_42_changed_run_row_cannot_replace_immutable_original_recorded_facts(self):
        args,body=self.finished(finishMutation='row-change');self.assertEqual(body['currentTerminal']['recorded'],{'state':'Passed','gate':'Passed','cleanup':'Complete'});self.assertEqual(body['currentTerminal']['current']['gate'],'Blocked');self.assertEqual(body['currentTerminal']['source']['state'],'Unavailable')

if __name__=='__main__':unittest.main()
