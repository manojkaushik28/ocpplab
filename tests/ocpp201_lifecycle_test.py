"""Original native lifecycle port fixtures; explicitly not persistence/transport proof."""
import json,subprocess,unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
NATIVE=ROOT/'.local/dev045-lifecycle/native-lifecycle'
ARTIFACTS=ROOT/'.local/ocpp201-runtime/artifacts'

class Ocpp201Lifecycle(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not NATIVE.is_file():raise RuntimeError('Build apps/api/ocpp201-lifecycle-qualification.ts to .local/dev045-lifecycle/native-lifecycle with --ocpp201-private first.')
    def invoke(self,scenario):
        done=subprocess.run([str(NATIVE),str(ARTIFACTS),scenario],cwd=ROOT,capture_output=True,text=True,timeout=35)
        self.assertEqual(done.stderr,'');body=json.loads(done.stdout)
        self.assertEqual(done.returncode,0,body);self.assertTrue(body['ok'],body)
        self.assertEqual(body['qualification'],'native-owned-loopback-with-in-memory-journal' if scenario.startswith('loopback-') else 'in-memory-peer-and-journal-fixture')
        self.assertFalse(body['databaseDurabilityProven']);self.assertFalse(body['physicalInteroperabilityProven'])
        if scenario not in ['identity-allocation','meter-conversions','immutable-core']:self.assertGreater(body['validationCalls'],0)
        return body['result']
    def test_01_cable_first_exact_wh_and_kwh_workflows(self):
        for name,value in [('cable-wh',1006),('cable-kwh',1.006)]:
            with self.subTest(name=name):
                body=self.invoke(name);self.assertTrue(body['snapshot']['complete']);self.assertEqual(body['snapshot']['eventCount'],8)
                self.assertEqual(body['lastWireValue'],value);self.assertEqual(body['startTrigger'],'Authorized')
                self.assertEqual([c['seqNo'] for c in body['cores']],list(range(8)))
                self.assertEqual([s['context'] for s in body['cores'][-1]['samples']],['Transaction.Begin','Transaction.End'])
                self.assertEqual(body['cores'][0]['samples'][0]['energyWh'],1000)
                self.assertEqual(body['cores'][-1]['samples'][-1]['energyWh'],1006)
                self.assertEqual(body['actions'].count('Authorize'),1)
    def test_02_token_first_waits_for_both_start_conditions(self):
        body=self.invoke('token-first');self.assertEqual(body['startTrigger'],'CablePluggedIn');self.assertTrue(body['snapshot']['complete'])
    def test_03_pending_rejected_and_zero_interval_registration_gates(self):
        body=self.invoke('registration');self.assertEqual(body['actions'],['BootNotification']*3+['StatusNotification']);self.assertEqual(body['snapshot']['registration'],'Accepted')
        zero=self.invoke('accepted-zero');self.assertEqual(zero['snapshot']['blocked'],'ACCEPTED_ZERO_INTERVAL_UNSUPPORTED');self.assertEqual(zero['actions'],['BootNotification'])
    def test_04_initial_denials_create_no_transaction(self):
        for row in self.invoke('negative-auth')['rows']:
            self.assertIsNone(row['snapshot']['transaction']);self.assertEqual(row['snapshot']['eventCount'],0)
    def test_05_timeout_and_rpc_retry_preserve_core_and_three_total_attempts(self):
        for scenario,outcome in [('retry-success','TimedOut'),('rpc-retry','RpcRejected')]:
            with self.subTest(scenario=scenario):
                body=self.invoke(scenario);self.assertEqual(len(body['cores']),1);self.assertEqual(body['waits'],[1000,2000]);self.assertEqual(body['snapshot']['acknowledged'],1)
                self.assertEqual([a['outcome'] for a in body['attempts']],['Prepared','Written',outcome,'Prepared','Written',outcome,'Prepared','Written','Acknowledged'])
                self.assertEqual([a['ordinal'] for a in body['attempts']],[1,1,1,2,2,2,3,3,3])
    def test_06_exhaustion_retains_uncertain_started_and_prevents_replacement(self):
        body=self.invoke('retry-exhausted');self.assertEqual(body['snapshot']['disposed'],1);self.assertFalse(body['snapshot']['complete']);self.assertIsNotNone(body['snapshot']['transaction']);self.assertEqual(len(body['cores']),1)
    def test_07_offline_replay_binds_context_epoch_and_immutable_core(self):
        body=self.invoke('offline-reconnect');self.assertTrue(body['snapshot']['complete']);self.assertEqual(body['snapshot']['epoch'],2)
        self.assertEqual(body['replayActions'],['TransactionEvent']*3);self.assertEqual(body['replayOffline'],[True]*3);self.assertTrue(body['replayMessageIdsUnique'])
        self.assertEqual([a['offline'] for a in body['attempts'] if a['epoch']==2],[True]*9)
    def test_08_core_and_attempt_commits_precede_dispatch_ack_commit_failure_is_uncertain(self):
        for scenario,expected in [('journal-core',0),('journal-attempt',0),('journal-ack',1)]:
            with self.subTest(scenario=scenario):
                body=self.invoke(scenario);self.assertEqual(body['eventCalls'],expected);self.assertFalse(body['snapshot']['complete']);self.assertIsNotNone(body['snapshot']['transaction']);self.assertIsNotNone(body['snapshot']['blocked'])
    def test_09_started_rejection_preserves_start_and_evidences_deauthorized_end(self):
        body=self.invoke('revoked-start');self.assertEqual([c['eventType'] for c in body['cores']],['Started','Ended']);self.assertEqual(body['cores'][1]['stoppedReason'],'DeAuthorized');self.assertEqual(body['snapshot']['energyWh'],1000)
    def test_10_interrupt_and_cleanup_do_not_fabricate_ended(self):
        for name in ['interruption','cleanup']:
            with self.subTest(name=name):
                body=self.invoke(name);self.assertEqual([c['eventType'] for c in body['cores']],['Started']);self.assertFalse(body['snapshot']['connected']);self.assertIsNotNone(body['snapshot']['transaction']);self.assertFalse(body['snapshot']['complete'])
    def test_11_exact_register_authoring_limits_and_decimal_encoding(self):
        body=self.invoke('meter-bounds');self.assertEqual(body['snapshot']['energyWh'],1000000000)
        from fractions import Fraction
        for row in body['conversions']:self.assertEqual(Fraction(str(row['kwh']))*1000,row['wh'])
    def test_12_event_bound_refuses_without_mutating_meter(self):
        body=self.invoke('event-bound');self.assertEqual(body['eventCount'],256);self.assertEqual(body['snapshot']['energyWh'],1253)
    def test_13_activity_resets_application_heartbeat_without_inventing_status(self):
        body=self.invoke('heartbeat');self.assertEqual(body['actions'],['BootNotification','StatusNotification','StatusNotification','Heartbeat'])
    def test_14_backward_time_blocks_without_host_clock_mutation(self):
        body=self.invoke('time-backward');self.assertEqual(body['snapshot']['blocked'],'TIME_SOURCE_BACKWARD')
    def test_15_authority_and_prewire_timeout_do_not_retry_as_transmissions(self):
        for name in ['authority','prewire-timeout']:
            with self.subTest(name=name):
                body=self.invoke(name);self.assertEqual(body['waits'],[]);self.assertEqual(body['snapshot']['blocked'],'EVENT_DELIVERY_UNCONFIRMED')
    def test_16_run_owned_identity_namespace_stable_reconstruction_and_nonreuse(self):
        body=self.invoke('identity-allocation');self.assertEqual(body,{'messages':1024,'transactions':256,'stableToken':True})
        self.assertTrue(self.invoke('immutable-core')['immutable'])
        sequential=self.invoke('sequential-transactions');self.assertTrue(sequential['snapshot']['complete']);self.assertEqual(sequential['snapshot']['energyWh'],1006)
        self.assertEqual([c['transactionAlias'] for c in sequential['cores'] if c['eventType']=='Started'],['tx-1','tx-2'])
    def test_17_native_decimal_point_conversion_matches_independent_fraction_oracle(self):
        from fractions import Fraction
        rows=self.invoke('meter-conversions')['conversions'];self.assertEqual(len(rows),268)
        for row in rows:self.assertEqual(Fraction(str(row['kwh']))*1000,row['wh'])
    def test_18_actual_owned_loopback_complete_workflows_and_independent_counterpart(self):
        for name in ['loopback-wh','loopback-kwh','loopback-token-first']:
            with self.subTest(name=name):
                body=self.invoke(name);self.assertTrue(body['snapshot']['complete']);self.assertTrue(body['reference']['transactions'][0]['complete'])
                self.assertEqual(body['reference']['transactions'][0]['diagnostics'],[]);self.assertEqual(len(body['cores']),8)
                self.assertTrue(body['compressionNegotiated'])
                self.assertEqual(sum(1 for a in body['attempts'] if a['outcome']=='Written'),8)
                self.assertTrue(all(a['sourceFrameSequence'] is not None for a in body['attempts'] if a['outcome'] in ['Written','Acknowledged']))
    def test_19_actual_reply_loss_retries_started_updated_ended_without_duplicate_logical_events(self):
        for name in ['loopback-started-timeout','loopback-updated-timeout','loopback-ended-timeout']:
            with self.subTest(name=name):
                body=self.invoke(name);self.assertTrue(body['snapshot']['complete']);self.assertTrue(body['reference']['transactions'][0]['complete']);self.assertEqual(body['dropCount'],1)
                self.assertEqual(len(body['cores']),8);self.assertEqual(sum(a['outcome']=='TimedOut' for a in body['attempts']),1);self.assertGreaterEqual(body['elapsedMs'],3900)
    def test_20_actual_rpc_retry_and_final_disposal_keep_receipt_and_business_state_distinct(self):
        body=self.invoke('loopback-rpc-retry');self.assertTrue(body['snapshot']['complete']);self.assertEqual(sum(a['outcome']=='RpcRejected' for a in body['attempts']),1)
        missing=self.invoke('loopback-retry-exhausted');self.assertEqual(missing['dropCount'],3);self.assertFalse(missing['snapshot']['complete']);self.assertEqual(missing['snapshot']['disposed'],1)
        self.assertEqual(sum(a['outcome']=='TimedOut' for a in missing['attempts']),3);self.assertEqual(sum(a['outcome']=='Written' for a in missing['attempts']),3);self.assertGreaterEqual(missing['elapsedMs'],11900)
        self.assertEqual(len(missing['cores']),1);self.assertTrue(missing['reference']['transactions'][0]['started']);self.assertFalse(missing['reference']['transactions'][0]['ended'])
    def test_21_actual_offline_queue_reconnect_backoff_before_socket_and_replay(self):
        body=self.invoke('loopback-offline');self.assertTrue(body['snapshot']['complete']);self.assertEqual(body['snapshot']['epoch'],2);self.assertGreaterEqual(body['reconnectFactoryElapsed'],1000)
        replay=[row for row in body['wire'] if row['epoch']==2 and row['direction']=='Outbound' and row['stage']=='Written'];self.assertEqual([row['action'] for row in replay],['TransactionEvent']*3)
        self.assertTrue(all(a['offline'] for a in body['attempts'] if a['epoch']==2))
    def test_22_actual_pending_rejected_registration_and_deauthorization(self):
        registration=self.invoke('loopback-registration');self.assertEqual(registration['snapshot']['registration'],'Accepted')
        rejected=self.invoke('loopback-deauthorized');self.assertEqual([c['eventType'] for c in rejected['cores']],['Started','Ended']);self.assertEqual(rejected['cores'][1]['stoppedReason'],'DeAuthorized')
        self.assertEqual(rejected['snapshot']['energyWh'],1000);self.assertFalse(rejected['reference']['transactions'][0]['accepted'])
    def test_23_actual_interruption_authority_and_written_journal_failure(self):
        interrupted=self.invoke('loopback-interruption');self.assertTrue(interrupted['snapshot']['interrupted']);self.assertFalse(any(c['eventType']=='Ended' for c in interrupted['cores']))
        denied=self.invoke('loopback-authority');self.assertFalse(any(row['action']=='TransactionEvent' and row['stage']=='Written' and row['direction']=='Outbound' for row in denied['wire']))
        failed=self.invoke('loopback-written-barrier');self.assertFalse(any(a['outcome']=='Acknowledged' for a in failed['attempts']));self.assertIsNotNone(failed['snapshot']['blocked'])
    def test_24_actual_written_unacknowledged_started_replays_same_core_offline_and_ignores_old_reply(self):
        body=self.invoke('loopback-written-loss-replay');self.assertTrue(body['snapshot']['complete']);self.assertTrue(body['reference']['transactions'][0]['complete'])
        self.assertTrue(body['staleReplyIgnored']);self.assertTrue(body['unacknowledgedBeforeFreshResult']);self.assertTrue(body['originalCoreUnchanged']);self.assertTrue(body['onlyOfflineChanged']);self.assertTrue(body['independentCoreDeduplicated'])
        self.assertGreaterEqual(body['reconnectFactoryDelay'],1000)
        attempts=[a for a in body['attempts'] if a['coreId']=='event-1']
        self.assertEqual([a['outcome'] for a in attempts],['Prepared','Written','Unconfirmed','Prepared','Written','Acknowledged'])
        self.assertEqual([a['epoch'] for a in attempts],[1,1,1,2,2,2]);self.assertEqual([a['offline'] for a in attempts],[False,False,False,True,True,True])
        self.assertEqual([a['ordinal'] for a in attempts],[1,1,1,2,2,2]);self.assertEqual(body['cores'][0]['seqNo'],0)
    def test_25_actual_prewrite_socket_loss_consumes_intent_and_reconnect_never_reuses_prepared(self):
        body=self.invoke('loopback-prewrite-loss');self.assertTrue(body['snapshot']['complete']);self.assertEqual(body['prewriteLosses'],1)
        first=[a for a in body['attempts'] if a['coreId']=='event-1'];self.assertEqual([a['outcome'] for a in first],['Prepared','Unconfirmed','Prepared','Written','Acknowledged']);self.assertEqual([a['ordinal'] for a in first],[1,1,2,2,2])
        self.assertFalse(any(w['epoch']==1 and w['direction']=='Outbound' and w['stage']=='Written' and w['action']=='TransactionEvent' for w in body['wire']))
        exhausted=self.invoke('loopback-prewrite-exhausted');self.assertEqual(exhausted['prewriteLosses'],3);self.assertEqual(exhausted['snapshot']['disposed'],1);self.assertEqual(len(exhausted['cores']),1)
        self.assertEqual([a['ordinal'] for a in exhausted['attempts'] if a['outcome']=='Prepared'],[1,2,3]);self.assertFalse(any(a['outcome'] in ['Written','Acknowledged'] for a in exhausted['attempts']));self.assertEqual(exhausted['reference']['transactions'],[])
    def test_26_actual_partial_logical_advance_preserves_five_second_period_and_next_meter_boundary(self):
        body=self.invoke('loopback-scheduler-partial');periodic=[c for c in body['cores'] if c['triggerReason']=='MeterValuePeriodic']
        self.assertEqual([c['timestamp'] for c in periodic],['2026-12-26T00:00:05.000Z','2026-12-26T00:00:10.000Z']);self.assertEqual([c['samples'][0]['energyWh'] for c in periodic],[1000,1003]);self.assertTrue(body['snapshot']['complete'])
    def test_27_actual_offline_and_suspended_periodic_generator_keeps_current_register_and_stop_clears(self):
        for name in ['loopback-scheduler-offline','loopback-scheduler-suspended']:
            with self.subTest(name=name):
                body=self.invoke(name);periodic=[c for c in body['cores'] if c['triggerReason']=='MeterValuePeriodic'];self.assertEqual(len(periodic),2)
                self.assertEqual([c['timestamp'] for c in periodic],['2026-12-26T00:00:05.000Z','2026-12-26T00:00:10.000Z']);self.assertTrue(all(c['samples'][0]['energyWh']==1000 for c in periodic));self.assertTrue(body['snapshot']['complete'])
                if name.endswith('offline'):
                    self.assertEqual(body['logicalNow'],'2026-12-26T00:00:20.000Z');self.assertTrue(all(a['offline'] for a in body['attempts'] if a['coreId'] in [c['id'] for c in periodic]));self.assertEqual(body['snapshot']['epoch'],2)
    def test_28_actual_periodic_storage_authority_failure_and_unexpected_clock_jump_never_fabricate_samples_or_ack(self):
        for name,code in [('loopback-scheduler-storage','EVENT_CORE_COMMIT_FAILED'),('loopback-scheduler-authority','PERIODIC_AUTHORITY_UNAVAILABLE'),('loopback-scheduler-gap','PERIODIC_SCHEDULE_GAP')]:
            with self.subTest(name=name):
                body=self.invoke(name);self.assertEqual(body['snapshot']['blocked'],code);self.assertEqual(body['snapshot']['eventCount'],2);self.assertEqual(body['snapshot']['acknowledged'],2);self.assertFalse(any(c['triggerReason']=='MeterValuePeriodic' for c in body['cores']))
    def test_29_actual_unacknowledged_started_has_no_periodic_generator_until_ack_reanchors(self):
        body=self.invoke('loopback-scheduler-uncertain');periodic=[c for c in body['cores'] if c['triggerReason']=='MeterValuePeriodic'];self.assertEqual([c['timestamp'] for c in periodic],['2026-12-26T00:00:15.000Z']);self.assertTrue(body['advanceBeforeAck']);self.assertTrue(body['snapshot']['complete'])
    def test_30_only_idle_application_heartbeats_and_periodic_preflight_bound(self):
        idle=self.invoke('loopback-scheduler-idle-heartbeat');heartbeats=[w for w in idle['wire'] if w['action']=='Heartbeat' and w['direction']=='Outbound' and w['stage']=='Written'];self.assertEqual([w['logicalTimestamp'] for w in heartbeats],['2026-12-26T00:01:00.000Z','2026-12-26T00:02:00.000Z']);self.assertEqual(idle['cores'],[])
        bounded=self.invoke('scheduler-bounds');self.assertEqual(bounded['periodicCount'],200);self.assertEqual(bounded['snapshot']['eventCount'],202)
    def test_31_public_execution_seed_reproduces_jitter_without_consuming_private_wire_identity(self):
        body=self.invoke('seeded-backoff');self.assertTrue(body['privateIdentityAllocatorUnconsumed']);self.assertEqual(body['runs'][0]['wait'],body['runs'][1]['wait']);self.assertNotEqual(body['runs'][0]['wait'],body['runs'][2]['wait'])

if __name__=='__main__':unittest.main()
