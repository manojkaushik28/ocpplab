"""Pure worker observation projection only; no PG/native worker qualification."""
import copy,hashlib,json,subprocess,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PROFILE='local-ocpp201-internal@1';BASELINE='ocpp201-ed4-errata-2026-11-app15';TIME='2026-12-22T10:00:00.000Z'
ACTIONS=['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent']
def fingerprint(value):return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()
def base():
 state={'profile':PROFILE,'registration':'Unknown','connected':True,'plugged':False,'authorizedAlias':None,'transaction':None,'energyWh':0,'eventCount':0,'queued':0,'acknowledged':0,'disposed':0,'interrupted':False,'blocked':None,'complete':False,'epoch':1}
 receipt={'format':'local-ocpp201-step-receipt@1','stepIndex':0,'stepId':'connect','snapshot':state,'frameSequences':[],'coreIds':[],'attemptRecordIds':[]}
 schemas={action+direction+'.json':{'schemaId':'urn:OCPP:Cp:2:2020:3:'+action+direction,'schemaPath':'schemas/'+action+direction+'.json','schemaSha256':'a'*64} for action in ACTIONS for direction in ['Request','Response']}
 return {'scope':{'workspaceId':'owned','environmentId':'local','runId':'run'},'snapshot':{'protocol':'OCPP 2.0.1','baseline':BASELINE,'profile':PROFILE,'suite':{'definition':{'steps':[{'id':'connect','kind':'connect'}]}},'validator':{'buildId':'b'*64,'manifestSha256':'c'*64,'schemas':schemas}},'checkpoint':{'step_index':0,'step_id':'connect','fingerprint':fingerprint(receipt),'frame_count':0,'core_count':0,'attempt_count':0,'payload':receipt},'frames':[],'frameInventory':[],'observedAt':'2026-12-22T10:00:10.000Z'}
def seal(data):
 receipt=data['checkpoint']['payload'];receipt['frameSequences']=data['frameInventory'][:];data['checkpoint'].update(fingerprint=fingerprint(receipt),frame_count=len(receipt['frameSequences']),core_count=len(receipt['coreIds']),attempt_count=len(receipt['attemptRecordIds']));return data

def pair(data,action,request,response,epoch=1,stamp=TIME):
 alias='rpc-'+str(len(data['frames'])//2+1);ordinal=sum(1 for frame in data['frames'] if frame['epoch']=='ocpp201:'+str(epoch))
 for wire,direction,stage,kind in [([2,alias,action,request],'out','Written','Request'),([3,alias,response],'in','Received','Response')]:
  entry=data['snapshot']['validator']['schemas'][action+kind+'.json'];sequence=str(len(data['frameInventory'])+1);ordinal+=1
  data['frames'].append({'workspace_id':'owned','environment_id':'local','run_id':'run','sequence':sequence,'epoch':'ocpp201:'+str(epoch),'capture_ordinal':str(ordinal),'direction':direction,'capture_role':'Station','capture_stage':stage,'action':action,'wire':wire,'schema_valid':True,'schema_fault_code':None,'validation_reference':{'revision':'local-ocpp201-validation@1','baseline':BASELINE,'kind':'payload-schema',**entry,'buildId':'b'*64,'manifestSha256':'c'*64},'redaction_revision':'local-ocpp201-redaction@1','captured_at':stamp});data['frameInventory'].append(sequence)
 return seal(data)
def boot(data,status='Accepted',interval=60,epoch=1,stamp=TIME):
 data['checkpoint']['payload']['snapshot']['registration']=status
 return pair(data,'BootNotification',{'reason':'PowerUp','chargingStation':{'model':'Original','vendorName':'EV Lab'}},{'status':status,'interval':interval,'currentTime':stamp},epoch,stamp)
def status(data,epoch=1,stamp=TIME):return pair(data,'StatusNotification',{'timestamp':stamp,'connectorStatus':'Available','evseId':1,'connectorId':1},{},epoch,stamp)
def ready():return status(boot(base()))
class Worker201ObservationPure(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory(prefix='evlab201-worker-observation-');cls.addClassCleanup(cls.temp.cleanup);cls.bundle=Path(cls.temp.name)/'observation.cjs'
  subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(ROOT/'apps/api/station_observation201.ts'),'--bundle','--platform=node','--format=cjs','--outfile='+str(cls.bundle)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
 def observe(self,value):
  source="const m=require(process.argv[1]),fs=require('fs');try{console.log(JSON.stringify({value:m.deriveObservation201(JSON.parse(fs.readFileSync(0,'utf8')))}))}catch(e){console.log(JSON.stringify({error:e.code||'UNEXPECTED',message:e.message}))}"
  result=subprocess.run(['node','-e',source,str(self.bundle)],input=json.dumps(value),cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(result.returncode,0,result.stderr);return json.loads(result.stdout)
 def known(self,value,state):
  result=self.observe(value);self.assertNotIn('error',result,result);self.assertEqual(result['value']['state'],state);return result['value']
 def invalid(self,value):
  result=self.observe(value);self.assertIn('error',result);self.assertNotEqual(result['error'],'UNEXPECTED',result);return result
 def test_01_connected_checkpoint_does_not_invent_boot_or_ready(self):
  result=self.known(base(),'Connected');self.assertEqual(result['epoch'],'ocpp201:1');self.assertIsNone(result['registration']);self.assertIsNone(result['freshUntil'])
 def test_02_accepted_boot_requires_later_current_epoch_status_ack(self):
  self.known(boot(base()),'Connected');result=self.known(ready(),'Ready');self.assertEqual(result['registration'],'Accepted');self.assertEqual(result['lastBootAt'],TIME);self.assertEqual(result['heartbeatIntervalSeconds'],60);self.assertEqual(result['freshUntil'],'2026-12-22T10:02:30.000Z')
 def test_03_pending_rejected_and_zero_interval_use_original_stamp(self):
  for state,wanted in [('Pending','BootPending'),('Rejected','BootRejected')]:
   result=self.known(boot(base(),state,0),wanted);self.assertIsNone(result['heartbeatIntervalSeconds']);self.assertEqual(result['freshUntil'],'2026-12-22T10:01:00.000Z')
  self.known(status(boot(base(),interval=0)),'Connected')
 def test_04_projection_wall_time_never_refreshes_retained_boot(self):
  data=ready();data['observedAt']='2026-12-22T10:01:59.000Z';result=self.known(data,'Ready');self.assertEqual(result['freshUntil'],'2026-12-22T10:02:30.000Z')
 def test_05_heartbeat_uses_original_capture_not_payload_or_projection_clock(self):
  data=ready();pair(data,'Heartbeat',{}, {'currentTime':'2026-12-23T00:00:00.000Z'},stamp='2026-12-22T10:00:05.000Z');result=self.known(data,'Ready');self.assertEqual(result['lastHeartbeatAt'],'2026-12-22T10:00:05.000Z');self.assertEqual(result['freshUntil'],'2026-12-22T10:02:35.000Z')
 def test_06_same_run_reconnect_retains_boot_without_inventing_new_status(self):
  data=ready();data['checkpoint']['payload']['snapshot']['epoch']=2;seal(data);result=self.known(data,'Connected');self.assertEqual(result['lastBootAt'],TIME);self.assertEqual(result['epoch'],'ocpp201:2');status(data,2,stamp='2026-12-22T10:00:05.000Z');self.known(data,'Ready')
 def test_07_newer_nonaccepted_boot_overrides_prior_accepted_registration(self):
  data=ready();data['checkpoint']['payload']['snapshot']['epoch']=2;boot(data,'Pending',0,2,'2026-12-22T10:00:05.000Z');self.known(data,'BootPending')
 def test_08_disconnected_and_interrupted_snapshots_withdraw_readiness(self):
  data=ready();data['checkpoint']['payload']['snapshot']['connected']=False;seal(data);self.assertIsNone(self.known(data,'Disconnected')['freshUntil'])
  for key,value in [('interrupted',True),('blocked','DEPENDENCY_UNAVAILABLE')]:
   data=ready();data['checkpoint']['payload']['snapshot'][key]=value;seal(data);self.assertIsNone(self.known(data,'Unknown')['freshUntil'])
 def test_09_checkpoint_fingerprint_metadata_and_full_inventory_are_required(self):
  for change in ['fp','index','id','count','missing','extra']:
   data=ready()
   if change=='fp':data['checkpoint']['fingerprint']='d'*64
   elif change=='index':data['checkpoint']['step_index']=1
   elif change=='id':data['checkpoint']['step_id']='another'
   elif change=='count':data['checkpoint']['frame_count']-=1
   elif change=='missing':data['frameInventory'].pop()
   else:data['frameInventory'].append('99')
   self.invalid(data)
 def test_10_original_scope_role_redaction_and_eight_field_validation_reference(self):
  cases=[('workspace_id','foreign'),('run_id','other'),('capture_role','CSMS'),('redaction_revision','legacy'),('schema_valid',False),('schema_fault_code','ProtocolError')]
  for key,value in cases:
   data=ready();data['frames'][0][key]=value;self.invalid(data)
  for key,value in [('buildId','e'*64),('schemaSha256','e'*64),('schemaPath','schemas/Other.json'),('baseline','old')]:
   data=ready();data['frames'][0]['validation_reference'][key]=value;self.invalid(data)
  data=ready();data['frames'][0]['validation_reference']['extra']='forbidden';self.invalid(data)
 def test_11_duplicate_unmatched_or_out_of_order_pairs_never_qualify(self):
  for change in ['duplicate','unmatched','rpc','ordinal','time']:
   data=ready()
   if change=='duplicate':data['frames'].append(copy.deepcopy(data['frames'][-1]))
   elif change=='unmatched':data['frames'].pop()
   elif change=='rpc':data['frames'][-1]['wire'][1]='rpc-999'
   elif change=='ordinal':data['frames'][-1]['capture_ordinal']='1'
   else:data['frames'][0]['captured_at']='2026-12-22T10:00:01.000Z'
   self.invalid(data)
 def test_12_wrong_epoch_status_foreign_evse_or_status_before_boot_not_ready(self):
  data=base();status(data);boot(data);self.known(data,'Connected')
  data=ready();data['checkpoint']['payload']['snapshot']['epoch']=2;seal(data);self.known(data,'Connected')
  data=ready();data['frames'][2]['wire'][3]['evseId']=2;self.invalid(data)
 def test_13_future_timestamp_old_context_and_registration_disagreement_block(self):
  for change in ['future','registration','baseline','validator','epoch']:
   data=ready()
   if change=='future':data['frames'][1]['captured_at']='2026-12-22T10:00:20.000Z'
   elif change=='registration':data['checkpoint']['payload']['snapshot']['registration']='Pending';seal(data)
   elif change=='baseline':data['snapshot']['baseline']='legacy'
   elif change=='validator':data['snapshot']['validator']['schemas'].pop('HeartbeatRequest.json')
   else:data['frames'][-1]['epoch']='ocpp201:2'
   self.invalid(data)
 def test_14_frames_above_bound_and_invalid_sources_do_not_echo_payload(self):
  data=ready();data['frames']*=1025;self.invalid(data)
  data=ready();data['frames'][0]['wire'][3]['canary']='private-original-canary';data['frames'][0]['capture_role']='CSMS';result=self.invalid(data);self.assertNotIn('private-original-canary',json.dumps(result))
 def test_15_cleanup_closure_needs_actual_closed_socket_and_observed_ordered_release(self):
  row={'quality':'Observed','online_reserved_at':TIME,'online_connected_at':TIME,'online_released_at':'2026-12-22T10:00:01.000Z','observed_at':'2026-12-22T10:00:02.000Z'}
  cases=[(row,True),(row,False),({**row,'quality':'Uncertain'},True),({**row,'online_connected_at':None},True),({**row,'online_released_at':None},True),({**row,'online_released_at':'2026-12-22T09:59:59.000Z'},True),({**row,'online_released_at':'2026-12-22T10:00:03.000Z'},True)]
  source='const m=require(process.argv[1]);console.log(JSON.stringify('+json.dumps(cases)+'.map(([row,closed])=>m.closureObservation201(row,closed))));'
  result=subprocess.run(['node','-e',source,str(self.bundle)],cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(result.returncode,0,result.stderr);self.assertEqual(json.loads(result.stdout),['Disconnected']+['Unknown']*6)
if __name__=='__main__':unittest.main()
