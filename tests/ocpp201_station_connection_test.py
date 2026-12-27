"""Pure 201 connection proof checks; no native/PG/socket qualification claim."""
from copy import deepcopy
from pathlib import Path
import hashlib,json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
PROTOCOL='OCPP 2.0.1';BASE='ocpp201-ed4-errata-2026-11-app15';PROFILE='local-ocpp201-internal@1'
def fp(value):return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def seal(value):
    value['proof']['checkpoint']['fingerprint']=fp(value['proof']['checkpoint']['payload']);value['proof']['run']['execution_fingerprint']=fp(value['proof']['run']['snapshot']);return value
def fixture():
    row={'id':'owned-station','identity':'LAB201','revision':1,'model_protocol':PROTOCOL,'model_revision_id':'model@1','target_revision_id':'target@1','source':'Simulated','created_at':'2026-12-22T00:00:00.000Z','archived_at':None,'connection_run_id':'owned-run','connection_epoch':'ocpp201:1','connection_state':'Ready','observed_at':'2026-12-22T00:00:04.000Z','registration_status':'Accepted','last_boot_at':'2026-12-22T00:00:02.000Z','last_heartbeat_at':None,'heartbeat_interval_seconds':30,'connection_fresh_until':'2026-12-22T00:01:32.000Z'}
    schemas={a+d+'.json':{'schemaId':a+d,'schemaPath':'schemas/'+a+d+'.json','schemaSha256':'c'*64} for a in ['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent'] for d in ['Request','Response']}
    validator={'buildId':'a'*64,'manifestSha256':'b'*64,'schemas':schemas}
    snapshot={'protocol':PROTOCOL,'baseline':BASE,'profile':PROFILE,'engineRevision':'local-native-runner201@1','transportRevision':'local-ocpp201-transport@1','station':{'id':row['id'],'identity':row['identity'],'modelRevisionId':'model@1','targetRevisionId':'target@1'},'model':{'revisionId':'model@1'},'target':{'revisionId':'target@1'},'suite':{'definition':{'steps':[{'id':'boot','kind':'boot'}]}},'validator':validator}
    run={'id':'owned-run','station_id':row['id'],'snapshot':snapshot,'fence':'owned-fence','state':'Running','started_at':'2026-12-22T00:00:00.000Z','cancel_requested':False,'execution_phase':'Executing','lease_until':'2026-12-22T00:00:30.000Z','reservation_station_id':row['id'],'reservation_fence':'owned-fence','reservation_state':'Executing','reservation_quality':'Observed','online_reserved_at':'2026-12-22T00:00:00.000Z','online_connected_at':'2026-12-22T00:00:00.100Z','online_released_at':None,'expired':False}
    frames=[]
    def frame(n,action,payload,response=False):
        d='Response' if response else 'Request';return {'sequence':str(n),'epoch':'ocpp201:1','capture_ordinal':str(n),'direction':'in' if response else 'out','capture_role':'Station','capture_stage':'Received' if response else 'Written','action':action,'wire':[3,'rpc-'+str((n+1)//2),payload] if response else [2,'rpc-'+str((n+1)//2),action,payload],'schema_valid':True,'schema_fault_code':None,'redaction_revision':'local-ocpp201-redaction@1','validation_reference':{'revision':'local-ocpp201-validation@1','baseline':BASE,'kind':'payload-schema','buildId':validator['buildId'],'manifestSha256':validator['manifestSha256'],**schemas[action+d+'.json']},'captured_at':f'2026-12-22T00:00:0{n}.000Z'}
    frames=[frame(1,'BootNotification',{'reason':'PowerUp','chargingStation':{'model':'Virtual201','vendorName':'EV Lab'}}),frame(2,'BootNotification',{'status':'Accepted','interval':30,'currentTime':'2026-12-22T00:00:02.000Z'},True),frame(3,'StatusNotification',{'timestamp':'2026-12-22T00:00:03.000Z','connectorStatus':'Available','evseId':1,'connectorId':1}),frame(4,'StatusNotification',{},True)]
    receipt={'format':'local-ocpp201-step-receipt@1','stepIndex':0,'stepId':'boot','snapshot':{'profile':PROFILE,'epoch':1,'connected':True,'registration':'Accepted','interrupted':False,'blocked':None},'frameSequences':['1','2','3','4'],'coreIds':[],'attemptRecordIds':[]}
    return seal({'row':row,'proof':{'sourceCurrent':True,'run':run,'frames':frames,'checkpoint':{'step_index':0,'frame_count':4,'payload':receipt}},'now':1797897605000}) # 2026-12-22T00:00:05Z
class Connection201Pure(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory(prefix='evlab-pure-201-connection-');cls.addClassCleanup(cls.temp.cleanup);cls.module=Path(cls.temp.name)/'connection.cjs'
        subprocess.run(['node','-e','require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:"node",format:"cjs"})',str(ROOT/'apps/api/ocpp201_stations.ts'),str(cls.module)],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
    def invoke(self,value):
        driver='const api=require(process.argv[1]);let data="";process.stdin.on("data",s=>data+=s);process.stdin.on("end",()=>{const v=JSON.parse(data);console.log(JSON.stringify(api.stationConnection201(v.row,v.proof,v.now)));});'
        r=subprocess.run(['node','-e',driver,str(self.module)],input=json.dumps(value),capture_output=True,text=True,check=True,timeout=15);self.assertEqual(r.stderr,'');out=json.loads(r.stdout);self.assertEqual(set(out),{'source','state','observedAt','qualification'});return out
    def unknown(self,value):
        result=self.invoke(value);self.assertEqual((result['state'],result['qualification']),('Unknown','Unverified'));return result
    def public(self,mode):
        driver=r'''const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript'),crypto=require('node:crypto'),assert=require('node:assert/strict');let raw='';process.stdin.on('data',s=>raw+=s);process.stdin.on('end',async()=>{const cache=new Map(),mode=process.argv[1],fixture=JSON.parse(raw),queries=[];let gates=0,scopeChecks=0;
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
const scope={workspaceId:'owned',environmentId:'local',principal:'owned',role:'Operator'};
const stubs={'./run_store':{},'./store':{verifyScope:async()=>{scopeChecks++;if(mode==='revoked'&&scopeChecks===2)throw {status:403,code:'ACCESS_DENIED'};return scope;}},'./ocpp201_journal':{fingerprintJournal201:v=>crypto.createHash('sha256').update(canonical(v)).digest('hex')},'./ocpp201_resources':{canonical201:canonical,fingerprint201:v=>crypto.createHash('sha256').update(canonical(v)).digest('hex'),loadModel201:async()=>fixture.proof.run.snapshot.model,loadTarget201:async()=>mode==='source-change'?{revisionId:'wrong'}:fixture.proof.run.snapshot.target,loadSuite201:async()=>fixture.proof.run.snapshot.suite}};
function load(file){file=path.resolve(file);if(!path.extname(file))file+='.ts';if(cache.has(file))return cache.get(file).exports;const module={exports:{}};cache.set(file,module);const sandbox={module,exports:module.exports,Buffer,URL,console,Object};sandbox.require=r=>{if(stubs[r])return stubs[r];if(r==='node:http'||r==='node:https'||r==='node:child_process')throw Error('Network/process forbidden');if(r.startsWith('node:'))return require(r);if(!r.startsWith('.'))throw Error('Unexpected package '+r);return load(path.resolve(path.dirname(file),r));};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,sandbox);return module.exports;}
const client={query:async(sql,args=[])=>{queries.push(sql);if(sql.startsWith('SELECT st.*,clock_timestamp()'))return {rows:[{...fixture.row,...(mode==='replacement'?{connection_run_id:'new-owned-run',connection_state:'Connecting'}:{}),connection_evaluated_at:new Date(fixture.now+(mode==='expiry-wait'?90000:0)).toISOString()}]};if(sql.includes('SELECT st.*,m.protocol')||sql.includes('SELECT st.* FROM evlab.stations'))return {rows:[fixture.row]};if(sql.includes('FROM evlab.runs r LEFT JOIN')){assert.ok(sql.includes('FOR SHARE OF r'));return {rows:[fixture.proof.run]};}if(sql.includes('FROM evlab.ocpp201_step_metadata'))return {rows:[fixture.proof.checkpoint]};if(sql.includes('FROM evlab.frames f'))return {rows:fixture.proof.frames};if(sql==='SELECT clock_timestamp() AS connection_evaluated_at')return {rows:[{connection_evaluated_at:new Date(fixture.now+(mode==='expiry-wait'?90000:0)).toISOString()}]};return {rows:[]};}};
try{const out=await load('apps/api/ocpp201_stations.ts').stations201(client,scope,async()=>{gates++;},'owned-station');assert.equal(gates,3);assert.equal(scopeChecks,2);assert.equal(out.connection.state,mode==='ready'?'Ready':'Unknown');assert.ok(queries.includes('COMMIT'));assert.ok(!queries.some(q=>q.includes('station_current_connection')));console.log(JSON.stringify({ok:true}));}catch(e){if(mode!=='revoked')throw e;assert.equal(e.status,403);assert.ok(queries.includes('ROLLBACK'));console.log(JSON.stringify({ok:true}));}});'''
        # Controlled resource stubs retain producer shapes; no DB/provider access.
        done=subprocess.run(['node','-e',driver,mode],cwd=ROOT,input=json.dumps(fixture()),text=True,capture_output=True,timeout=20)
        self.assertEqual(done.returncode,0,done.stderr);self.assertTrue(json.loads(done.stdout)['ok'])
    def test_public_reader_observes_scoped_proof_without_legacy_function(self):self.public('ready')
    def test_public_reader_rechecks_clock_after_gate_wait(self):self.public('expiry-wait')
    def test_public_reader_rejects_current_scope_loss_after_source_reads(self):self.public('revoked')
    def test_public_reader_withholds_previous_run_observation_after_owner_replacement(self):self.public('replacement')
    def test_public_reader_marks_changed_immutable_source_unknown(self):self.public('source-change')
    def test_ready_requires_current_original_boot_status_and_owner(self):
        self.assertEqual(self.invoke(fixture())['state'],'Ready')
    def test_legacy_epoch_and_selected_protocol_cannot_upgrade(self):
        for key,value in [('connection_epoch','legacy'),('archived_at','2026-12-22T00:00:01.000Z')]:v=fixture();v['row'][key]=value;self.unknown(v)
        v=fixture();v['proof']['run']['snapshot']['protocol']='OCPP 1.6J';self.unknown(seal(v))
    def test_wrong_station_binding_or_source_seal_is_unknown(self):
        for change in ['binding','fingerprint','source']:
            v=fixture()
            if change=='binding':v['row']['model_revision_id']='model@2'
            elif change=='fingerprint':v['proof']['run']['execution_fingerprint']='0'*64
            else:v['proof']['sourceCurrent']=False
            self.unknown(v)
    def test_expired_lease_fence_cancel_and_uncertain_reservation_are_unknown(self):
        for key,value in [('lease_until','2026-12-22T00:00:05.000Z'),('fence','other'),('cancel_requested',True),('reservation_quality','Uncertain'),('reservation_state','Released'),('online_released_at','2026-12-22T00:00:05.000Z')]:v=fixture();v['proof']['run'][key]=value;self.unknown(v)
    def test_status_missing_ack_and_later_epoch_cannot_ready(self):
        for change in ['missing','uncorrelated','epoch','beforeboot']:
            v=fixture()
            if change=='missing':v['proof']['frames'].pop()
            elif change=='uncorrelated':v['proof']['frames'][-1]['wire'][1]='rpc-8'
            elif change=='epoch':v['row']['connection_epoch']='ocpp201:2'
            else:v['proof']['frames'][2]['capture_ordinal']='1'
            self.unknown(v)
    def test_frame_role_stage_manifest_schema_and_membership_fail_closed(self):
        for key,value in [('capture_role','CSMS'),('capture_stage','Written'),('schema_valid',False),('redaction_revision','legacy'),('validation_reference',{}),('sequence','99')]:v=fixture();v['proof']['frames'][1][key]=value;self.unknown(v)
    def test_snapshot_and_frame_correlation_cannot_replace_fingerprint(self):
        v=fixture();v['proof']['checkpoint']['fingerprint']='0'*64;self.unknown(v)
    def test_freshness_comes_from_original_response_not_projection_time(self):
        v=fixture();v['now']+=90000;self.unknown(v)
        v=fixture();v['row']['connection_fresh_until']='2026-12-22T00:10:00.000Z';self.unknown(v)
        v=fixture();v['row']['last_boot_at']='2026-12-22T00:00:04.000Z';self.unknown(v)
    def test_pending_and_rejected_normal_boot_are_observed(self):
        for status,state in [('Pending','BootPending'),('Rejected','BootRejected')]:
            v=fixture();v['row']['connection_state']=state;v['row']['registration_status']=status;v['proof']['frames']=v['proof']['frames'][:2];v['proof']['frames'][1]['wire'][2]['status']=status;v['proof']['checkpoint']['payload']['snapshot']['registration']=status;v['proof']['checkpoint']['payload']['frameSequences']=['1','2'];v['proof']['checkpoint']['frame_count']=2;out=self.invoke(seal(v));self.assertEqual((out['state'],out['qualification']),(state,'ObservedInternal'))
    def test_connected_is_not_accepted_boot_readiness(self):
        v=fixture();v['row'].update(connection_state='Connected',registration_status=None,last_boot_at=None);v['proof']['frames']=[];v['proof']['checkpoint']['payload']['snapshot']['registration']='Unknown';v['proof']['checkpoint']['payload']['frameSequences']=[];v['proof']['checkpoint']['frame_count']=0;out=self.invoke(seal(v));self.assertEqual(out['state'],'Connected')
    def test_reconnect_retained_registration_never_infers_new_epoch_boot(self):
        v=fixture();v['row'].update(connection_state='Connected',registration_status=None,last_boot_at=None);v['proof']['frames']=[];v['proof']['checkpoint']['payload']['frameSequences']=[];v['proof']['checkpoint']['frame_count']=0;out=self.invoke(seal(v));self.assertEqual((out['state'],out['qualification']),('Connected','ObservedInternal'))
    def test_prior_epoch_boot_and_current_epoch_status_can_prove_ready(self):
        v=fixture();v['row']['connection_epoch']='ocpp201:2';v['proof']['checkpoint']['payload']['snapshot']['epoch']=2
        for f in v['proof']['frames'][2:]:f['epoch']='ocpp201:2';f['capture_ordinal']=str(int(f['capture_ordinal'])-2)
        self.assertEqual(self.invoke(seal(v))['state'],'Ready')
    def test_connecting_is_only_unverified_fenced_intent(self):
        v=fixture();v['row']['connection_state']='Connecting';v['row']['connection_epoch']=None;v['proof']['checkpoint']=None;out=self.invoke(v);self.assertEqual((out['state'],out['qualification']),('Connecting','Unverified'))
    def test_explicit_disconnect_checkpoint_proves_close_not_ended(self):
        v=fixture();v['row']['connection_state']='Disconnected';v['proof']['checkpoint']['payload']['snapshot']['connected']=False;v['proof']['run']['snapshot']['suite']['definition']['steps'][0]['kind']='disconnect';self.assertEqual(self.invoke(seal(v))['state'],'Disconnected')
        v=fixture();v['row']['connection_state']='Disconnected';v['proof']['checkpoint']['payload']['snapshot']['transaction']={'ended':True};self.unknown(seal(v))
    def test_resolved_cleanup_and_original_reservation_prove_historical_close(self):
        v=fixture();v['row']['connection_state']='Disconnected';v['proof']['run'].update(state='Passed',fence=None,execution_phase='Finished',cleanup='Complete',cleanup_finished_at='2026-12-22T00:00:05.000Z',online_released_at='2026-12-22T00:00:04.500Z',reservation_state='Released');out=self.invoke(v);self.assertEqual((out['state'],out['qualification']),('Disconnected','ObservedInternal'))
        v['proof']['run']['reservation_quality']='Uncertain';self.unknown(v)
    def test_terminal_or_ended_alone_never_infers_disconnected(self):
        v=fixture();v['proof']['run'].update(state='Passed',execution_phase='Finished',cleanup='Complete');self.unknown(v)
    def test_expired_private_boot_never_becomes_ready(self):
        v=fixture();v['proof']['run']['expired']=True;self.unknown(v)
    def test_pristine_only_is_never_connected(self):
        v=fixture();v['proof']=None;v['row'].update(connection_state='NeverConnected',connection_run_id=None,connection_epoch=None,observed_at=None,registration_status=None,last_boot_at=None,last_heartbeat_at=None,heartbeat_interval_seconds=None,connection_fresh_until=None);self.assertEqual(self.invoke(v)['state'],'NeverConnected');v['row']['last_boot_at']='2026-12-22T00:00:02.000Z';self.unknown(v)
if __name__=='__main__':unittest.main(verbosity=2)
