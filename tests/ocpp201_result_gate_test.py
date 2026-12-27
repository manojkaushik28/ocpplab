"""Pure Node terminal-gate tests. No DB/native/worker/UI qualification."""
from copy import deepcopy
import hashlib,json,subprocess,tempfile,unittest
from pathlib import Path
from ocpp201_assertions_test import base,started,add_frame,seal,attempt,assertion,fingerprint,SCOPE,TIME,PROFILE,BASELINE,PROTOCOL

ROOT=Path(__file__).resolve().parents[1]
def terminal(data):
    final=deepcopy(data['checkpoint']);index=final['receipt']['stepIndex'];checkpoints=[]
    boot_status=next((row['wire'][2]['status'] for row in data['frames'] if row['action']=='BootNotification' and row['wire'][0]==3),'Unknown')
    for step_index in range(index+1):
        checkpoint=deepcopy(final);checkpoint['id']='step-'+str(step_index);receipt=checkpoint['receipt'];receipt['stepIndex']=step_index;receipt['stepId']=data['suite']['steps'][step_index]['id']
        if step_index<3:
            keep=0 if step_index==0 else 2
            receipt['frameSequences']=[row['sequence'] for row in data['frames'][:keep]];receipt['coreIds']=[];receipt['attemptRecordIds']=[]
            state=receipt['snapshot'];state.update(registration='Unknown' if step_index==0 else boot_status,plugged=step_index>=2,authorizedAlias=None,transaction=None,energyWh=1000,eventCount=0,queued=0,acknowledged=0,disposed=0,complete=False)
        checkpoint['fingerprint']=fingerprint(receipt);checkpoints.append(checkpoint)
    return {'format':'local-ocpp201-terminal-input@1','scope':dict(SCOPE),'protocol':PROTOCOL,'baselineId':BASELINE,'profile':PROFILE,'evaluatedAt':TIME,
        'recorded':{'state':'Passed','gate':'Passed','cleanup':'Complete'},'source':{'state':'Available','complete':True},
        'admitted':{'sourceFingerprint':'e'*64,'suite':deepcopy(data['suite']),'suiteFingerprint':data['suiteFingerprint'],'validator':deepcopy(data['validator'])},'executionSourceFingerprint':'e'*64,
        'seal':{},'frames':deepcopy(data['frames']),'cores':deepcopy(data['cores']),'attempts':deepcopy(data['attempts']),'checkpoints':checkpoints,'checks':[],'diagnostics':[]}

def complete(retry=False):
    data=started(retry);start_checkpoint=deepcopy(data['checkpoint'])
    core={'format':'local-ocpp201-event-core@1','id':'event-2','transactionAlias':'tx-1','eventType':'Ended','seqNo':1,'timestamp':TIME,'triggerReason':'StopAuthorized','chargingState':'EVConnected','identityAlias':'LAB_DRIVER','stoppedReason':'Local',
        'samples':[{'timestamp':TIME,'energyWh':1000,'context':'Transaction.Begin'},{'timestamp':TIME,'energyWh':1100,'context':'Transaction.End'}]}
    data['cores'].append({'scope':dict(SCOPE),'coreId':'event-2','fingerprint':fingerprint(core),'payload':core})
    payload={'eventType':'Ended','timestamp':TIME,'triggerReason':'StopAuthorized','seqNo':1,'transactionInfo':{'transactionId':'tx-1','chargingState':'EVConnected','stoppedReason':'Local'},'idToken':{'idToken':'identity-1','type':'Local'},
        'meterValue':[{'timestamp':sample['timestamp'],'sampledValue':[{'value':sample['energyWh'],'context':sample['context'],'measurand':'Energy.Active.Import.Register','unitOfMeasure':{'unit':'Wh','multiplier':0}}]} for sample in core['samples']]}
    alias='rpc-5' if retry else 'rpc-4';request=add_frame(data,'TransactionEvent',[2,alias,'TransactionEvent',payload]);response=add_frame(data,'TransactionEvent',[3,alias,{'idTokenInfo':{'status':'Accepted'}}])
    for outcome,source in [('Prepared',None),('Written',request),('Acknowledged',response)]:
        value={'coreId':'event-2','attemptAlias':'attempt-3' if retry else 'attempt-2','ordinal':1,'epoch':1,'offline':False,'wallTimestamp':TIME,'logicalTimestamp':TIME,'outcome':outcome,'responsePermission':'Accepted' if outcome=='Acknowledged' else 'Unknown','sourceFrameSequence':source}
        data['attempts'].append({'scope':dict(SCOPE),'recordId':'event-2:1:'+outcome,'fingerprint':fingerprint(value),'payload':value})
    data['suite']['steps'].append({'id':'stop','title':'Stop','description':'Original token local stop.','kind':'stop','alias':'LAB_DRIVER'})
    data['suite']['assertions'].extend([assertion('closed','transaction-active',False,4),assertion('final-acks','acknowledged-count',2,4)])
    data['checkpoint']['id']='step-4';data['checkpoint']['receipt']['stepIndex']=4;data['checkpoint']['receipt']['stepId']='stop'
    data['checkpoint']['receipt']['snapshot'].update(transaction=None,authorizedAlias=None,energyWh=1100,eventCount=2,acknowledged=2,queued=0,disposed=0,complete=True)
    seal(data);result=terminal(data);result['checkpoints'][3]=start_checkpoint;return result

class PureTerminal201(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory(prefix='evlab-terminal201-pure-');cls.addClassCleanup(cls.temp.cleanup);cls.folder=Path(cls.temp.name)
        cls.gate=cls.folder/'gate.cjs';cls.assertions=cls.folder/'assertions.cjs'
        for source,target in [('apps/api/ocpp201_result_gate.ts',cls.gate),('apps/api/ocpp201_assertions.ts',cls.assertions)]:
            done=subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/source),'--bundle','--platform=node','--format=cjs','--outfile='+str(target)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            if done.returncode:raise RuntimeError(done.stderr)
        cls.code=r'''const fs=require('node:fs'),g=require(process.argv[1]),a=require(process.argv[2]),x=JSON.parse(fs.readFileSync(0,'utf8')),d=x.data;
const fp=a.fingerprintAssertion201;
function dataset(c){return {format:'local-ocpp201-assertion-input@1',scope:d.scope,protocol:d.protocol,baselineId:d.baselineId,profile:d.profile,suite:d.admitted.suite,suiteFingerprint:d.admitted.suiteFingerprint,validator:d.admitted.validator,checkpoint:c,source:{state:'Available',complete:true},frames:d.frames.filter(v=>c.receipt.frameSequences.includes(v.sequence)),cores:d.cores.filter(v=>c.receipt.coreIds.includes(v.coreId)),attempts:d.attempts.filter(v=>c.receipt.attemptRecordIds.includes(v.recordId))};}
if(x.mode==='prepare'){
 if(x.checks!==false)d.checks=d.admitted.suite.assertions.map(p=>{const payload=a.evaluateOcpp201Assertion(dataset(d.checkpoints[p.afterStep]),p.id);return {scope:d.scope,checkId:p.id,stepIndex:p.afterStep,subject:p.subject,resultStatus:payload.status,resultReason:payload.reason,fingerprint:fp(payload),sourceCount:payload.refs.length,payload,sources:payload.refs};});
 const refs=[...d.frames.map(v=>({kind:'Frame',id:v.sequence,fingerprint:fp(v)})),...d.cores.map(v=>({kind:'EventCore',id:v.coreId,fingerprint:v.fingerprint})),...d.attempts.map(v=>({kind:'EventAttempt',id:v.recordId,fingerprint:v.fingerprint})),...d.checkpoints.map(v=>({kind:'Checkpoint',id:v.id,fingerprint:v.fingerprint})),...d.checks.map(v=>({kind:'Check',id:v.checkId,fingerprint:v.fingerprint})),...d.diagnostics.map(v=>({kind:'Diagnostic',id:v.id,fingerprint:fp(v)}))];
 const last=d.checkpoints.at(-1),payload={format:'local-ocpp201-terminal-seal@1',policy:g.RESULT201_POLICY,sourceFingerprint:d.admitted.sourceFingerprint,suiteFingerprint:d.admitted.suiteFingerprint,planFingerprint:g.terminal201PlanFingerprint(d.admitted.suite),lastCheckpointId:last?.id??null,lastCheckpointFingerprint:last?.fingerprint??null,recorded:d.recorded,inventoryFingerprint:g.terminal201InventoryFingerprint(refs)};
 d.seal={scope:d.scope,fingerprint:fp(payload),sourceCount:refs.length,payload,sources:refs};process.stdout.write(JSON.stringify(d));
}else process.stdout.write(JSON.stringify(g.evaluateOcpp201Terminal(d)));'''
    def invoke(self,data,mode='evaluate',checks=True):
        done=subprocess.run(['node','-e',self.code,str(self.gate),str(self.assertions)],input=json.dumps({'mode':mode,'data':data,'checks':checks}),cwd=ROOT,capture_output=True,text=True,timeout=30)
        self.assertEqual(done.returncode,0,done.stderr);return json.loads(done.stdout)
    def prepare(self,data,checks=True):return self.invoke(data,'prepare',checks)
    def passed(self,data):
        result=self.invoke(data);self.assertEqual(result['current']['gate'],'Passed',result);self.assertEqual(result['source']['integrity'],'Verified');self.assertFalse(result['protocolActionsEnabled']);return result
    def blocked(self,data,reason=None):
        result=self.invoke(data);self.assertEqual(result['current']['gate'],'Blocked',result)
        if reason:self.assertIn(reason,result['current']['reasons'],result)
        return result
    def test_01_negative_authorization_zero_events_can_pass(self):
        value=self.prepare(terminal(base()));result=self.passed(value);self.assertEqual(result['delivery']['totalCores'],0);self.assertEqual(result['comparisonCoverage']['planned'],4);self.assertFalse(value['checkpoints'][-1]['receipt']['snapshot']['complete'])
    def test_02_normal_complete_transaction_and_ignored_controller_complete_flag(self):
        value=complete();value['checkpoints'][-1]['receipt']['snapshot']['complete']=False;value['checkpoints'][-1]['fingerprint']=fingerprint(value['checkpoints'][-1]['receipt']);result=self.passed(self.prepare(value));self.assertEqual((result['delivery']['totalCores'],result['delivery']['acknowledged']),(2,2))
    def test_03_classified_recovered_timeout_is_capture_complete(self):
        result=self.passed(self.prepare(complete(True)));self.assertEqual(result['capture']['recoveredTimeouts'],1);self.assertEqual(result['capture']['unclassified'],0)
    def test_04_active_transaction_blocks_even_if_all_authored_checks_pass(self):self.blocked(self.prepare(terminal(started())),'TRANSACTION_NOT_ENDED')
    def test_05_expiry_preserves_recorded_gate_and_statuses_without_payloads(self):
        value=self.prepare(terminal(base()));value['source']={'state':'Expired','complete':False};value['frames']=[];value['cores']=[];value['attempts']=[];value['checkpoints']=[];value['seal']['payload']=None
        for row in value['checks']:row['payload']=None;row['sources']=[]
        result=self.blocked(value,'EVIDENCE_EXPIRED');self.assertEqual(result['recorded']['gate'],'Passed');self.assertTrue(all(row['recordedStatus']=='Passed' and row['currentStatus']=='Inconclusive' for row in result['checks']))
    def test_06_missing_payload_or_reference_never_becomes_zero(self):
        value=self.prepare(terminal(base()));value['checks'][0]['payload']=None;result=self.blocked(value,'RESULT_RECORDED_CHECK_INTEGRITY');self.assertIsNone(result['delivery']['totalCores'])
        value=self.prepare(terminal(base()));value['checks'][0]['sources'].pop();self.blocked(value,'RESULT_RECORDED_CHECK_METADATA')
    def test_07_deleted_extra_and_changed_source_inventory_block(self):
        for mutation in ['delete','extra','change']:
            value=self.prepare(terminal(base()))
            if mutation=='delete':value['frames'].pop()
            elif mutation=='extra':row=deepcopy(value['frames'][-1]);row['sequence']='99';value['frames'].append(row)
            else:value['frames'][0]['wire'][3]['reason']='ApplicationReset'
            self.blocked(value,'RESULT_WHOLE_INVENTORY_CHANGED')
    def test_08_unplanned_or_missing_check_denominator_blocks_even_if_resealed(self):
        value=self.prepare(terminal(base()));value['checks'].pop();self.blocked(self.prepare(value,False),'RESULT_CHECK_MEMBERSHIP')
        value=self.prepare(terminal(base()));row=deepcopy(value['checks'][0]);row['checkId']='unplanned';value['checks'].append(row);self.blocked(self.prepare(value,False),'RESULT_CHECK_MEMBERSHIP')
    def test_09_no_universal_green_for_original_blocked_or_incomplete_cleanup(self):
        for field,text,reason in [('gate','Blocked','ORIGINAL_GATE_NOT_PASSED'),('state','Failed','EXECUTION_NOT_PASSED'),('cleanup','Uncertain','CLEANUP_NOT_COMPLETE')]:
            value=terminal(base());value['recorded'][field]=text;self.blocked(self.prepare(value),reason)
    def test_10_failed_comparison_is_recorded_complete_but_gate_blocked(self):
        value=terminal(base());value['admitted']['suite']['assertions'][0]['expected']=True;result=self.blocked(self.prepare(value),'REQUIRED_COMPARISON_FAILED');self.assertEqual(result['comparisonCoverage']['failed'],1);self.assertEqual(result['comparisonCoverage']['missing'],0);self.assertEqual(result['source']['integrity'],'Verified')
    def test_11_unmatched_unclassified_request_blocks_independent_capture(self):
        value=terminal(base());source={'suite':value['admitted']['suite'],'validator':value['admitted']['validator'],'frames':value['frames']};sequence=add_frame(source,'Heartbeat',[2,'rpc-3','Heartbeat',{}]);value['checkpoints'][-1]['receipt']['frameSequences'].append(sequence);value['checkpoints'][-1]['fingerprint']=fingerprint(value['checkpoints'][-1]['receipt'])
        result=self.blocked(self.prepare(value),'UNCLASSIFIED_UNMATCHED_REQUEST');self.assertEqual(result['capture']['state'],'Incomplete')
    def test_12_diagnostic_whole_inventory_and_blocking_severity(self):
        diagnostic={'scope':dict(SCOPE),'id':'ocpp201:1:OCPP201_UNKNOWN_TYPE_IGNORED','epoch':'ocpp201:1','code':'OCPP201_UNKNOWN_TYPE_IGNORED','severity':'Info','occurrences':1,'schemaVerdict':'Unavailable','firstAt':TIME,'lastAt':TIME}
        value=terminal(base());value['diagnostics']=[diagnostic];self.passed(self.prepare(value));value['diagnostics'][0]['severity']='Blocking';self.blocked(self.prepare(value),'BLOCKING_CAPTURE_DIAGNOSTIC')
        value=self.prepare(terminal(base()));value['diagnostics']=[diagnostic];self.blocked(value,'RESULT_WHOLE_INVENTORY_CHANGED')
    def test_13_unconfirmed_attempt_blocks_even_after_recovered_core_ack(self):
        value=complete();rows=[row for row in value['attempts'] if row['payload']['coreId']=='event-1'];new=[]
        prepared=deepcopy(rows[0]);unconfirmed=deepcopy(prepared);unconfirmed['recordId']='event-1:1:Unconfirmed';unconfirmed['payload']['outcome']='Unconfirmed';unconfirmed['fingerprint']=fingerprint(unconfirmed['payload']);new.extend([prepared,unconfirmed])
        for row in rows:
            changed=deepcopy(row);changed['recordId']=changed['recordId'].replace(':1:',':2:');changed['payload'].update(ordinal=2,attemptAlias='attempt-2');changed['fingerprint']=fingerprint(changed['payload']);new.append(changed)
        for row in value['attempts']:
            if row['payload']['coreId']=='event-2':row['payload']['attemptAlias']='attempt-3';row['fingerprint']=fingerprint(row['payload']);new.append(row)
        value['attempts']=new
        for cp in value['checkpoints'][3:]:cp['receipt']['attemptRecordIds']=[row['recordId'] for row in new if row['payload']['coreId'] in cp['receipt']['coreIds']];cp['fingerprint']=fingerprint(cp['receipt'])
        self.blocked(self.prepare(value),'UNCONFIRMED_ATTEMPT')
    def test_14_no_final_checkpoint_or_partial_execution_never_invents_one(self):
        value=terminal(base());value['checkpoints']=[];value['checks']=[];value['recorded']={'state':'InfrastructureError','gate':'Blocked','cleanup':'Uncertain'};self.blocked(self.prepare(value,False))
    def test_15_cross_scope_policy_fingerprint_and_source_ref_corruption(self):
        value=self.prepare(terminal(base()));value['frames'][0]['scope']['runId']='foreign';self.blocked(value,'RESULT_SCOPE_MISMATCH')
        value=self.prepare(terminal(base()));value['executionSourceFingerprint']='0'*64;self.blocked(value,'RESULT_EXECUTION_SOURCE_CHANGED')
        value=self.prepare(terminal(base()));value['seal']['sourceCount']-=1;self.blocked(value,'RESULT_SEAL_MEMBERSHIP')
    def test_16_all_steps_validated_and_sources_after_latest_assertion_accounted(self):
        value=complete();value['admitted']['suite']['assertions']=[row for row in value['admitted']['suite']['assertions'] if row['afterStep']==3];self.passed(self.prepare(value))
        value['checkpoints'][4]['receipt']['frameSequences']=value['checkpoints'][3]['receipt']['frameSequences'];value['checkpoints'][4]['receipt']['coreIds']=value['checkpoints'][3]['receipt']['coreIds'];value['checkpoints'][4]['receipt']['attemptRecordIds']=value['checkpoints'][3]['receipt']['attemptRecordIds'];value['checkpoints'][4]['receipt']['snapshot']=deepcopy(value['checkpoints'][3]['receipt']['snapshot']);value['checkpoints'][4]['fingerprint']=fingerprint(value['checkpoints'][4]['receipt']);self.blocked(self.prepare(value),'RESULT_UNACCOUNTED_TERMINAL_SOURCE')
    def test_17_reordered_record_reference_sets_are_not_missing_members(self):
        value=self.prepare(terminal(base()));value['checks'][0]['sources'].reverse();self.passed(value)
    def test_18_structure_and_frame_count_limits_fail_closed(self):
        value=self.prepare(terminal(base()));value['frames']=value['frames']*1025;self.blocked(value,'RESULT_SOURCE_LIMIT')
        value=self.prepare(terminal(base()));value['admitted']['suite']['description']='x'*16777217;self.blocked(value,'RESULT_SOURCE_LIMIT')
        value=self.prepare(terminal(base()));value['oversizeEscaped']='\0'*2800000;self.blocked(value,'RESULT_SOURCE_LIMIT')
    def test_19_negative_boot_rejected_and_pending_zero_events_can_pass(self):
        for status in ['Rejected','Pending']:
            data=base();data['suite']['steps']=data['suite']['steps'][:2];data['suite']['fixture']['bootResponses']=[{'status':status,'intervalSeconds':10}];data['suite']['assertions']=[assertion('boot-negative','registration',status,1),assertion('no-events','event-count',0,1)];data['frames']=data['frames'][:2];data['frames'][1]['wire'][2].update(status=status,interval=10)
            data['checkpoint']['id']='step-1';data['checkpoint']['receipt'].update(stepIndex=1,stepId='boot');data['checkpoint']['receipt']['snapshot'].update(registration=status,plugged=False);seal(data)
            result=self.passed(self.prepare(terminal(data)));self.assertEqual(result['delivery']['totalCores'],0)
    def test_20_disposed_empty_queue_blocks_with_earlier_comparisons_passed(self):
        value=complete();value['admitted']['suite']['assertions']=[row for row in value['admitted']['suite']['assertions'] if row['afterStep']==3]
        end_request=deepcopy(value['frames'][-2]);value['frames'].pop();value['attempts']=[row for row in value['attempts'] if row['payload']['coreId']=='event-1']
        for ordinal in range(1,4):
            if ordinal==1:sequence=end_request['sequence']
            else:
                wire=deepcopy(end_request['wire']);wire[1]='rpc-'+str(ordinal+3);source={'suite':value['admitted']['suite'],'validator':value['admitted']['validator'],'frames':value['frames']};sequence=add_frame(source,'TransactionEvent',wire)
            for outcome,ref in [('Prepared',None),('Written',sequence),('TimedOut',None)]:
                payload={'coreId':'event-2','attemptAlias':'attempt-'+str(ordinal+1),'ordinal':ordinal,'epoch':1,'offline':False,'wallTimestamp':TIME,'logicalTimestamp':TIME,'outcome':outcome,'responsePermission':'Unknown','sourceFrameSequence':ref}
                value['attempts'].append({'scope':dict(SCOPE),'recordId':'event-2:'+str(ordinal)+':'+outcome,'fingerprint':fingerprint(payload),'payload':payload})
        receipt=value['checkpoints'][-1]['receipt'];receipt['frameSequences']=[row['sequence'] for row in value['frames']];receipt['attemptRecordIds']=[row['recordId'] for row in value['attempts']]
        receipt['snapshot'].update(acknowledged=1,disposed=1,queued=0,complete=False,transaction={'alias':'tx-1','chargingState':'EVConnected','ended':True,'startAcknowledged':True,'permission':False,'nextSeqNo':2});value['checkpoints'][-1]['fingerprint']=fingerprint(receipt)
        result=self.blocked(self.prepare(value),'EVENT_DELIVERY_DISPOSED');self.assertEqual(result['delivery']['queued'],0);self.assertEqual(result['delivery']['disposed'],1);self.assertEqual(result['comparisonCoverage']['failed'],0)
    def test_21_unknown_context_and_raw_corruption_never_export_body(self):
        value=self.prepare(terminal(base()));value['protocol']='OCPP 1.6J';self.blocked(value,'RESULT_CONTEXT_INVALID')
        value=self.prepare(terminal(base()));value['frames'][2]['wire'][3]['idToken']['idToken']='RAW-CANARY-TOKEN';result=self.blocked(value);self.assertNotIn('RAW-CANARY-TOKEN',json.dumps(result))

if __name__=='__main__':unittest.main(verbosity=2)
