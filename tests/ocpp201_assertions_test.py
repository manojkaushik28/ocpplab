"""Pure Node comparisons against original fixtures; no DB/native/protocol/UI qualification."""
from pathlib import Path
from copy import deepcopy
import hashlib,json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
PROTOCOL='OCPP 2.0.1';BASELINE='ocpp201-ed4-errata-2026-11-app15';PROFILE='local-ocpp201-internal@1'
SCOPE={'workspaceId':'owned-assertions','environmentId':'local','runId':'owned-run'}
TIME='2026-01-01T00:00:00.000Z'
def fingerprint(value):return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()
def assertion(key,subject,expected,step=3):return {'id':key,'title':'Original '+key,'description':'Original pure evidence comparison.','afterStep':step,'subject':subject,'expected':expected,'required':True}
def base():
    identities=[{'alias':'LAB_DRIVER','decision':'Blocked','validUntil':None,'cacheExpiry':None,'evseIds':[1]}]
    steps=[{'id':'connect','title':'Open owned peer','description':'No protocol action inferred.','kind':'connect'},{'id':'boot','title':'Observe boot','description':'One normal result.','kind':'boot'},{'id':'plug','title':'Plug virtual EV','description':'Owned connector.','kind':'plug'},{'id':'authorize','title':'Authorize alias','description':'Synthetic alias only.','kind':'authorize','alias':'LAB_DRIVER'}]
    suite={'format':'local-ocpp201-suite@1','protocol':PROTOCOL,'baselineId':BASELINE,'profile':PROFILE,'name':'Original pure fixture','description':'Not executed on a socket.','fixture':{'format':'local-ocpp201-reference@1','profile':PROFILE,'bootResponses':[{'status':'Accepted','intervalSeconds':60}],'identities':identities,'logicalEpoch':TIME,'meterUnit':'Wh','initialEnergyWh':1000},'steps':steps,'assertions':[assertion('denied','authorized',False),assertion('events','event-count',0),assertion('inactive','transaction-active',False),assertion('register','energy-wh',1000)]}
    schemas={}
    for action in ['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent']:
        for direction in ['Request','Response']:
            name=action+direction+'.json';schemas[name]={'schemaId':'urn:OCPP:Cp:2:2020:3:'+action+direction,'schemaPath':'schemas/'+name,'schemaSha256':'c'*64}
    data={'format':'local-ocpp201-assertion-input@1','scope':dict(SCOPE),'protocol':PROTOCOL,'baselineId':BASELINE,'profile':PROFILE,'suite':suite,'suiteFingerprint':'d'*64,'validator':{'buildId':'a'*64,'manifestSha256':'b'*64,'schemas':schemas},'source':{'state':'Available','complete':True},'frames':[],'cores':[],'attempts':[]}
    snapshot={'profile':PROFILE,'registration':'Accepted','connected':True,'plugged':True,'authorizedAlias':None,'transaction':None,'energyWh':1000,'eventCount':0,'queued':0,'acknowledged':0,'disposed':0,'interrupted':False,'blocked':None,'complete':False,'epoch':1}
    data['checkpoint']={'scope':dict(SCOPE),'id':'step-3','fingerprint':'','receipt':{'format':'local-ocpp201-step-receipt@1','stepIndex':3,'stepId':'authorize','snapshot':snapshot,'frameSequences':[],'coreIds':[],'attemptRecordIds':[]}}
    add_frame(data,'BootNotification',[2,'rpc-1','BootNotification',{'reason':'PowerUp','chargingStation':{'model':'Owned','vendorName':'EV Charging Lab'}}])
    add_frame(data,'BootNotification',[3,'rpc-1',{'status':'Accepted','interval':60,'currentTime':TIME}])
    add_frame(data,'Authorize',[2,'rpc-2','Authorize',{'idToken':{'idToken':'identity-1','type':'Local'}}])
    add_frame(data,'Authorize',[3,'rpc-2',{'idTokenInfo':{'status':'Blocked'}}])
    return seal(data)
def add_frame(data,action,wire):
    index=len(data['frames'])+1;direction='Request' if wire[0]==2 else 'Response'
    reference={'revision':'local-ocpp201-validation@1','baseline':BASELINE,'kind':'payload-schema',**data['validator']['schemas'][action+direction+'.json'],'buildId':data['validator']['buildId'],'manifestSha256':data['validator']['manifestSha256']}
    data['frames'].append({'scope':dict(SCOPE),'sequence':str(index),'epoch':'ocpp201:1','captureOrdinal':str(index),'direction':'out' if wire[0]==2 else 'in','captureRole':'Station','captureStage':'Written' if wire[0]==2 else 'Received','action':action,'wire':wire,'schemaValid':True,'schemaFaultCode':None,'validationReference':reference,'capturedAt':TIME})
    return str(index)
def seal(data):
    receipt=data['checkpoint']['receipt'];receipt['frameSequences']=[f['sequence'] for f in data['frames']];receipt['coreIds']=[c['coreId'] for c in data['cores']];receipt['attemptRecordIds']=[a['recordId'] for a in data['attempts']];data['checkpoint']['fingerprint']=fingerprint(receipt);return data
def attempt(data,ordinal,outcome,sequence=None,permission='Unknown'):
    payload={'coreId':'event-1','attemptAlias':'attempt-'+str(ordinal),'ordinal':ordinal,'epoch':1,'offline':False,'wallTimestamp':TIME,'logicalTimestamp':TIME,'outcome':outcome,'responsePermission':permission,'sourceFrameSequence':sequence}
    data['attempts'].append({'scope':dict(SCOPE),'recordId':'event-1:'+str(ordinal)+':'+outcome,'fingerprint':fingerprint(payload),'payload':payload})
def started(retry=False):
    data=base();data['suite']['fixture']['identities'][0]['decision']='Accepted';data['frames'][3]['wire'][2]['idTokenInfo']['status']='Accepted'
    core={'format':'local-ocpp201-event-core@1','id':'event-1','transactionAlias':'tx-1','eventType':'Started','seqNo':0,'timestamp':TIME,'triggerReason':'Authorized','chargingState':'EVConnected','identityAlias':'LAB_DRIVER','stoppedReason':None,'samples':[{'timestamp':TIME,'energyWh':1000,'context':'Transaction.Begin'}]}
    data['cores']=[{'scope':dict(SCOPE),'coreId':'event-1','fingerprint':fingerprint(core),'payload':core}]
    payload={'eventType':'Started','timestamp':TIME,'triggerReason':'Authorized','seqNo':0,'transactionInfo':{'transactionId':'tx-1','chargingState':'EVConnected'},'evse':{'id':1,'connectorId':1},'idToken':{'idToken':'identity-1','type':'Local'},'meterValue':[{'timestamp':TIME,'sampledValue':[{'value':1000,'context':'Transaction.Begin','measurand':'Energy.Active.Import.Register','unitOfMeasure':{'unit':'Wh','multiplier':0}}]}]}
    sequence=add_frame(data,'TransactionEvent',[2,'rpc-3','TransactionEvent',deepcopy(payload)]);attempt(data,1,'Prepared');attempt(data,1,'Written',sequence)
    ordinal=1
    if retry:
        attempt(data,1,'TimedOut');ordinal=2;sequence=add_frame(data,'TransactionEvent',[2,'rpc-4','TransactionEvent',deepcopy(payload)]);attempt(data,2,'Prepared');attempt(data,2,'Written',sequence)
    response=add_frame(data,'TransactionEvent',[3,'rpc-4' if retry else 'rpc-3',{'idTokenInfo':{'status':'Accepted'}}]);attempt(data,ordinal,'Acknowledged',response,'Accepted')
    state=data['checkpoint']['receipt']['snapshot'];state.update(authorizedAlias='LAB_DRIVER',transaction={'alias':'tx-1','chargingState':'EVConnected','ended':False,'startAcknowledged':True,'permission':True,'nextSeqNo':1},eventCount=1,acknowledged=1)
    data['suite']['assertions']=[assertion('active','transaction-active',True),assertion('acks','acknowledged-count',1),assertion('events','event-count',1),assertion('register','energy-wh',1000),assertion('queued','queued-count',0)]
    return seal(data)
class PureOcpp201Assertions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory(prefix='evlab-pure-201-assertions-');cls.addClassCleanup(cls.temp.cleanup);cls.bundle=Path(cls.temp.name)/'evaluator.cjs'
        result=subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'apps/api/ocpp201_assertions.ts'),'--bundle','--platform=node','--format=cjs','--outfile='+str(cls.bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
        if result.returncode:raise RuntimeError(result.stderr)
    def evaluate(self,data,key):
        code="const fs=require('node:fs');const {evaluateOcpp201Assertion}=require(process.argv[1]);const x=JSON.parse(fs.readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(evaluateOcpp201Assertion(x.input,x.key)));"
        result=subprocess.run(['node','-e',code,str(self.bundle)],input=json.dumps({'input':data,'key':key}),capture_output=True,text=True,timeout=10)
        self.assertEqual(result.returncode,0,result.stderr);return json.loads(result.stdout)
    def assert_status(self,data,key,status):
        value=self.evaluate(data,key);self.assertEqual(value['status'],status,value);self.assertFalse(value['protocolActionsEnabled']);return value
    def test_01_negative_authorization_and_zero_events_have_original_proof(self):
        data=base()
        for key in ['denied','events','inactive','register']:
            value=self.assert_status(data,key,'Passed');self.assertEqual(value['checkId'],key);self.assertTrue(value['refs']);self.assertTrue(any(ref['kind']=='Checkpoint' for ref in value['refs']))
    def test_02_normal_rejected_boot_is_not_rpc_failure_or_transaction_complete(self):
        data=base();data['frames']=data['frames'][:2];data['frames'][1]['wire'][2]['status']='Rejected';data['suite']['assertions']=[assertion('rejected','registration','Rejected',1)];data['checkpoint']['id']='step-1';data['checkpoint']['receipt'].update(stepIndex=1,stepId='boot');data['checkpoint']['receipt']['snapshot'].update(registration='Rejected',plugged=False)
        self.assert_status(seal(data),'rejected','Passed')
    def test_03_proven_mismatch_is_failed(self):
        data=base();data['suite']['assertions'][0]['expected']=True;value=self.assert_status(data,'denied','Failed');self.assertEqual(value['reason'],'ASSERTION_MISMATCH');self.assertFalse(value['actual'])
    def test_04_snapshot_without_required_sources_is_inconclusive(self):
        data=base();data['frames']=[];value=self.assert_status(seal(data),'denied','Inconclusive');self.assertIsNone(value['actual'])
    def test_05_cross_scope_version_and_manifest_fail_closed(self):
        for mutate in [lambda d:d['frames'][0]['scope'].update(runId='other-run'),lambda d:d.update(protocol='OCPP 1.6J'),lambda d:d['frames'][1]['validationReference'].update(manifestSha256='e'*64),lambda d:d['validator']['schemas'].pop('HeartbeatRequest.json')]:
            data=base();mutate(data);self.assert_status(data,'denied','Inconclusive')
    def test_06_source_expiry_incomplete_and_unknown_keys(self):
        for mutate in [lambda d:d['source'].update(state='Expired'),lambda d:d['source'].update(complete=False),lambda d:d.update(unreviewed=True),lambda d:d['frames'][0].update(unreviewed=True)]:
            data=base();mutate(data);self.assert_status(data,'events','Inconclusive')
    def test_07_checkpoint_identity_fingerprint_and_membership_are_required(self):
        for mutate in [lambda d:d['checkpoint'].update(fingerprint='f'*64),lambda d:d['checkpoint']['receipt']['frameSequences'].pop(),lambda d:d['checkpoint']['receipt'].update(stepId='other'),lambda d:d['checkpoint'].update(id='step-0')]:
            data=base();mutate(data);self.assert_status(data,'denied','Inconclusive')
    def test_08_successful_core_and_ack_refs_are_not_numeric_16_ids(self):
        data=started()
        for key in ['active','acks','events','register','queued']:self.assert_status(data,key,'Passed')
        value=self.evaluate(data,'acks');self.assertTrue(any(ref['kind']=='EventCore' and ref['id']=='event-1' for ref in value['refs']));self.assertTrue(any(ref['kind']=='EventAttempt' for ref in value['refs']))
    def test_09_recovered_retry_counts_one_event_and_one_ack(self):
        data=started(True);self.assert_status(data,'events','Passed');self.assert_status(data,'acks','Passed');self.assertEqual(len(data['attempts']),6)
    def test_10_missing_core_attempt_source_or_changed_fingerprint(self):
        for mutate in [lambda d:d['cores'][0].update(payload=None),lambda d:d['cores'][0].update(fingerprint='f'*64),lambda d:d['attempts'][-1]['payload'].update(sourceFrameSequence='1')]:
            data=started();mutate(data);self.assert_status(data,'acks','Inconclusive')
    def test_11_snapshot_energy_cannot_replace_committed_sample(self):
        data=started();data['checkpoint']['receipt']['snapshot']['energyWh']=1001;data['suite']['assertions'][3]['expected']=1001;self.assert_status(seal(data),'register','Inconclusive')
    def test_12_frame_sample_must_match_the_exact_committed_core(self):
        data=started();data['frames'][4]['wire'][3]['meterValue'][0]['sampledValue'][0]['value']=1001;self.assert_status(data,'register','Inconclusive')
    def test_13_reply_correlation_and_capture_gap_are_not_qualifying(self):
        for mutate in [lambda d:d['frames'][-1]['wire'].__setitem__(1,'rpc-90'),lambda d:d['frames'][-1].update(captureOrdinal='9')]:
            data=started();mutate(data);self.assert_status(data,'acks','Inconclusive')
    def test_14_interruption_and_unknown_assertion_are_not_invented(self):
        data=base();data['suite']['assertions']=[assertion('interrupt','interrupted',False)];self.assert_status(data,'interrupt','Inconclusive');self.assert_status(data,'not-in-plan','Inconclusive')
    def test_16_zero_queue_does_not_erase_disposed_delivery(self):
        data=started();data['attempts']=[row for row in data['attempts'] if row['payload']['outcome']!='Acknowledged'];data['frames']=data['frames'][:-1];attempt(data,1,'TimedOut')
        original=deepcopy(data['frames'][-1]['wire'][3])
        seq=add_frame(data,'TransactionEvent',[2,'rpc-4','TransactionEvent',original]);attempt(data,2,'Prepared');attempt(data,2,'Written',seq);attempt(data,2,'TimedOut');attempt(data,3,'Prepared');attempt(data,3,'Unconfirmed')
        state=data['checkpoint']['receipt']['snapshot'];state.update(acknowledged=0,queued=0,disposed=1);state['transaction'].update(startAcknowledged=False,permission=False)
        value=self.assert_status(seal(data),'queued','Passed');self.assertEqual(value['diagnostics'],{'queuedCount':0,'disposedCount':1});self.assertNotIn('gate',value)
    def test_17_local_state_flags_cannot_forge_a_start_ack(self):
        data=started();data['checkpoint']['receipt']['snapshot']['transaction']['permission']=False;self.assert_status(seal(data),'active','Inconclusive')
        data=started();data['frames'][3]['wire'][2]['idTokenInfo']['status']='Blocked';self.assert_status(data,'active','Inconclusive')
    def test_18_unknown_rpc_envelope_code_is_not_original_proof(self):
        data=started();frame=data['frames'][-1];frame['wire']=[4,'rpc-3','UnreviewedCode','',{}];frame['validationReference'].update(kind='rpc-error-envelope',schemaId=None,schemaPath=None,schemaSha256=None)
        self.assert_status(data,'acks','Inconclusive')
    def test_15_duplicate_source_ids_and_wrong_step_are_not_accepted(self):
        data=base();data['frames'].append(deepcopy(data['frames'][0]));self.assert_status(seal(data),'denied','Inconclusive')
        data=base();data['suite']['assertions'][0]['afterStep']=2;self.assert_status(data,'denied','Inconclusive')
if __name__=='__main__':unittest.main(verbosity=2)
