#!/usr/bin/env python3
"""Finite native/PG component qualification. No API, IAM or real socket claim.

Requires Root's exclusive PG-slot release. Applies the ORIGINAL proposal only to
one disposable cluster copied from migrations001..049; never normal55439.
"""
from __future__ import annotations
import hashlib, importlib.util, json, os, secrets, shutil, socket, subprocess, sys, tempfile, time, unittest, uuid
from pathlib import Path

# This file lives one level deeper than ordinary tracked tests.
ROOT=Path(__file__).resolve().parents[1]
HERE=ROOT/'.local/dev046-canonical-source'
HERE.mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(ROOT/'scripts'))
import workspace_lab

PROFILE='local-ocpp201-device-controls@1'
BASELINE='ocpp201-ed4-errata-2026-11-app15'
RECEIPT='f5741287efb9a833710740b9c6f28fea863b4599c964d97d6137f7605d78a978'
EXCLUDED={55439,8792,8787,18881,8025,*range(61010,61013),*range(61110,61116),*range(61410,61416),61310,61311,61313,61314}
SOURCE_FILES=['apps/api/device201/source/'+n for n in ['types.ts','policy.ts','privacy.ts','store.ts','postgres.ts','schema.proposal.sql']]+['apps/api/device201-source-qualification.ts','apps/api/device201-admission-qualification.ts','apps/api/device201/private_identity.ts','apps/api/device201/admission.ts','apps/api/device201/profile.ts','apps/api/device201/types.ts','apps/api/device201/reference.ts','apps/api/identity201.ts','apps/api/ocpp201_validation.ts','apps/api/run_fence.ts','apps/api/store.ts','apps/api/run_store.ts','packages/contracts/ocpp201_device.ts','packages/contracts/ocpp201_resources.ts','tests/device201_source_store_test.py']
def encoded(v):return json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False)
def sha(v):return hashlib.sha256(encoded(v).encode()).hexdigest()
def filehash(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def text(v):return "'"+str(v).replace("'","''")+"'"
def js(v):return text(encoded(v))+'::jsonb'
def private_json(p,v):
    p.write_text(encoded(v)+'\n');p.chmod(0o600)
def floor():
    available=shutil.disk_usage(ROOT).free
    if available<1073741824:raise RuntimeError('OWNED_PG_DISK_FLOOR_REQUIRED')
    return available
def protected_hashes():
    paths=[ROOT/n for n in ['.local/native/control-api','.local/native/lab','dist/site-manifest.json','.local/identity/app.json','.local/identity/providers.json','.local/identity/secrets.json','.local/identity/smtp.json','.local/assistant/config.json','.local/assistant/native-qualification.json','.local/identity/compose.env']]
    paths+=sorted(p for sub in ['artifacts','runtime'] for p in (ROOT/'.local/ocpp201-runtime'/sub).rglob('*') if p.is_file())
    if any(not p.is_file() or p.is_symlink() for p in paths):raise RuntimeError('PROTECTED_FILE_REQUIRED')
    return {str(p.relative_to(ROOT)):filehash(p) for p in paths}

class OwnedPG(workspace_lab.WorkspaceLab):
    def __init__(self):
        super().__init__()
        target=self.output.with_name('dev046-source-'+uuid.uuid4().hex[:12]);self.output.rename(target);self.output=target
        self.db.ROOT=target/'workspace';self.db.DATA=self.db.ROOT/'.local/postgres'
        for p in (self.db.ROOT/'apps/api/migrations').glob('*.sql'):
            if int(p.name[:3])>49:p.unlink()
        while int(self.db.PORT) in EXCLUDED:self.db.PORT=str(workspace_lab.free_port())
    def guard(self):
        if (self.output.is_symlink() or not self.output.resolve().is_relative_to(ROOT/'.local/qualification')
            or not self.output.name.startswith('dev046-source-') or int(self.db.PORT) in EXCLUDED
            or self.output.stat().st_uid!=os.getuid()):raise RuntimeError('FOREIGN_CLUSTER_REFUSED')
    def initialize(self):
        floor();self.guard();self.db.DATA.parent.mkdir(parents=True,exist_ok=True)
        p=subprocess.run([self.db.tool('initdb'),'-D',str(self.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],capture_output=True,text=True,timeout=60)
        (self.output/'initdb.log').write_text(p.stdout+p.stderr)
        if p.returncode:raise RuntimeError('OWNED_INITDB_FAILED')
        self.start_db();self.db.migrate(workspace_lab.DATABASE)
        self.sql((ROOT/'apps/api/device201/source/schema.proposal.sql').read_text())
    def psql(self,sql,timeout=15):
        self.guard()
        guard="DO $$BEGIN IF current_setting('data_directory')<>"+text(str(self.db.DATA.resolve()))+" THEN RAISE EXCEPTION 'FOREIGN_CLUSTER';END IF;END$$;\n"
        return subprocess.run([self.db.tool('psql'),'-q','-X','-w','-h','127.0.0.1','-p',self.db.PORT,'-U','lab','-d',workspace_lab.DATABASE,'-v','ON_ERROR_STOP=1','-A','-t'],input=guard+sql,text=True,capture_output=True,timeout=timeout)
    def sql(self,sql):
        result=self.psql(sql)
        if result.returncode:
            # SQL may contain private source input; keep full diagnostics private,
            # never insert a database error/statement in a test exception.
            p=self.output/('sql-fault-'+uuid.uuid4().hex+'.log');p.write_text(result.stderr);p.chmod(0o600)
            raise RuntimeError('OWNED_SQL_FAILED:'+p.name)
        return result.stdout.strip()

@unittest.skipUnless(os.environ.get('EVLAB_DEVICE_SOURCE_PG')=='owned-slot-approved','Requires explicitly released owned PG/native fixture slot')
class NativeDurableTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.environ.get('EVLAB_DEVICE_SOURCE_PG')!='owned-slot-approved':raise RuntimeError('ROOT_PG_SLOT_RELEASE_REQUIRED')
        cls.floorBefore=floor();cls.protected=protected_hashes();private_json(HERE/'protected-before.json',cls.protected);cls.lab=OwnedPG();cls.invocations=[];cls.case_receipts=[];cls.success=False
        cls.pins={n:filehash(ROOT/n) for n in SOURCE_FILES};cls.pins['source-probe']=filehash(HERE/'source-probe');cls.pins['admission-probe']=filehash(HERE/'admission-probe')
        cls.migrationPins={p.name:filehash(p) for p in sorted((cls.lab.db.ROOT/'apps/api/migrations').glob('*.sql'))}
        private_json(HERE/'pg-start.json',{'sourcePins':cls.pins,'migrations':cls.migrationPins,'freeBytes':cls.floorBefore,'port':int(cls.lab.db.PORT),'expectedPgdata':str(cls.lab.db.DATA),'normalExcluded':sorted(EXCLUDED)})
        try:cls.lab.initialize()
        except BaseException:
            cls.cleanup(False);raise
        cls.applied=int(cls.lab.sql('SELECT count(*) FROM evlab.schema_migrations;'))
        if cls.applied!=49:raise RuntimeError('EXACT_49_MIGRATIONS_REQUIRED')
        cls.manifestPath=ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json'
        cls.manifest=json.loads(cls.manifestPath.read_text())
        cls.schemas={r['name']:{'schemaId':r['id'],'schemaPath':'schemas/'+r['name'],'schemaSha256':r['sha256']} for r in cls.manifest['schemaInventory'] if any(r['name']==a+d+'.json' for a in ['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent','Reset','ChangeAvailability','GetVariables','SetVariables'] for d in ['Request','Response'])}
        assert len(cls.schemas)==18
    @classmethod
    def cleanup(cls,retain):
        lab=cls.lab;lab.guard()
        if retain:
            private_json(HERE/'owned-pg-lease.json',{'fixture':'SyntheticAdmissionMembershipOnly','port':int(lab.db.PORT),'expectedPgdata':str(lab.db.DATA.resolve()),'output':str(lab.output),'normalExcluded':sorted(EXCLUDED),'sourcePins':cls.pins,'schemaApplied':True,'migrations':49,'availableForRootSeparateProbe':True,'resources':getattr(cls,'root_resources',None)})
            return
        lab.close();stopped=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True).returncode!=0
        if not stopped:raise RuntimeError('OWNED_CLUSTER_STILL_RUNNING')
        data=lab.db.DATA.resolve();lab.guard()
        if data.exists() and data.is_relative_to(lab.output.resolve()) and data.name=='postgres':shutil.rmtree(data)
        private_json(HERE/'pg-cleanup.json',{'port':int(lab.db.PORT),'expectedPgdata':str(data),'stopped':stopped,'ownedDataRemoved':not data.exists(),'normalDatabaseExcluded':int(lab.db.PORT)!=55439,'normalApiNotStarted':True,'retainedLogs':str(lab.output)})
    @classmethod
    def tearDownClass(cls):
        after={n:filehash(ROOT/n) for n in SOURCE_FILES};after['source-probe']=filehash(HERE/'source-probe');after['admission-probe']=filehash(HERE/'admission-probe')
        unchanged=after==cls.pins
        keep=False  # Complete both probes in this owned turn; never leave a service.
        cls.cleanup(keep)
        protected_after=protected_hashes();private_json(HERE/'protected-after.json',protected_after)
        private_json(HERE/'pg-summary.json',{'fixture':'SyntheticAdmissionMembershipOnly','protocolActionsDispatched':0,'appliedMigrations':cls.applied,'sourcePins':cls.pins,'sourceUnchanged':unchanged,'migrationPins':cls.migrationPins,'nativeInvocations':len(cls.invocations),'invocations':cls.invocations,'cases':cls.case_receipts,'retainedForRoot':keep,'scope':['actual native Perry','actual disposable PostgreSQL','synthetic admission and claim','membership-only current guard','actual original private AOT schema validator','synthetic observations, no socket transport'],'notRun':['public HTTP admission','real account/current released operation authority','shared queue claim/capacity admission','actual wire transport','cleanup drain/effect integration','actual retention worker','full device profile integration']})
        private_json(HERE/'protection-summary.json',{'beforeAfterEqual':cls.protected==protected_after,'files':len(protected_after),'normalArtifacts':3,'protectedConfigurations':7,'privateCacheFiles':len(protected_after)-10,'scope':'fresh immediately before/after this canonical qualification only'})
        if not unchanged:raise RuntimeError('FROZEN_SOURCE_CHANGED')
        if cls.protected!=protected_after:raise RuntimeError('PROTECTED_FILES_CHANGED')
    def setUp(self):
        self.started=time.monotonic();self.fixtures=[]
    def tearDown(self):
        self.case_receipts.append({'id':self._testMethodName,'seconds':round(time.monotonic()-self.started,4),'contexts':len(self.fixtures)})
    def seed(self,start=True,evse_ids=(1,),cache_expiry=None):
        floor()
        token=uuid.uuid4().hex[:12];w='durable-'+token;c={'workspaceId':w,'environmentId':'local','runId':'run-'+token,'stationId':'station-'+token};fence=str(uuid.uuid4())
        model={'format':'local-ocpp201-model@1','protocol':'OCPP 2.0.1','baselineId':BASELINE,'profile':'local-ocpp201-internal@1','name':'Original fixture model','description':'Synthetic controlled model source','kind':'AC','maxPowerKw':7.2,'connectorType':'Type2','wireModel':'EVLabLocal201','vendorName':'EV Charging Lab','firmwareVersion':None}
        target={'runtime':'owned-loopback','protocol':'ocpp2.0.1','implementation':'local-reference201@1','policy':'internal-201@1','baselineId':BASELINE,'profile':'local-ocpp201-internal@1'}
        extension={'format':'local-device201-extension@1','profile':PROFILE,'baselineId':BASELINE,'receiptSha256':RECEIPT,'actions':['Reset','ChangeAvailability','GetVariables','SetVariables'],'initialSettings':{'IndicatorEnabled':'false','OutputLimit':'25','StartupMode':'Eco','ImmutableLabel':'EV Charging Lab virtual station','GetItemLimit':'16','SetItemLimit':'16','GetByteLimit':'16384','SetByteLimit':'16384'}}
        fixture={'format':'local-ocpp201-reference@1','profile':'local-ocpp201-internal@1','bootResponses':[{'status':'Accepted','intervalSeconds':30}],'identities':[{'alias':'driver','decision':'Accepted','validUntil':None,'cacheExpiry':cache_expiry,'evseIds':None if evse_ids is None else list(evse_ids)}],'logicalEpoch':'2026-12-26T00:00:00.000Z','meterUnit':'Wh','initialEnergyWh':0}
        suite={'format':'local-ocpp201-suite@1','protocol':'OCPP 2.0.1','baselineId':BASELINE,'profile':'local-ocpp201-internal@1','name':'Fixture source only','description':'Authored steps deliberately not executed','fixture':fixture,'steps':[{'id':'Connect','title':'Connect','description':'Source fixture only','kind':'connect'},{'id':'Boot','title':'Boot','description':'Source fixture only','kind':'boot'}],'assertions':[{'id':'Registered','title':'Registered','description':'Source fixture only','afterStep':1,'subject':'registration','expected':'Accepted','required':True}]}
        identitySeed=secrets.token_hex(32);identityFP=hashlib.sha256(identitySeed.encode()).hexdigest()
        seal={'format':'local-device201-source@1','context':c,'profile':PROFILE,'baseline':BASELINE,'receiptSha256':RECEIPT,'seed':7,'identitySeedFingerprint':identityFP,'modelRevisionId':'model@1','targetRevisionId':'ocpp201-internal@1','extensionRevisionId':'extension@1','sourceSuiteRevisionId':'suite@1','sourceSuiteFingerprint':sha(suite),'sourceSuiteUse':'FixtureOnlyNotAuthoredSteps','sourceFixture':fixture,'stationRevision':1,'modelFingerprint':sha(model),'targetFingerprint':sha(target),'extensionFingerprint':sha(extension),'validator':{'buildId':self.manifest['buildId'],'manifestSha256':filehash(self.manifestPath),'schemas':self.schemas},'chargingStation':{'model':model['wireModel'],'vendorName':model['vendorName']},'identityAliases':['driver']}
        bindings={k:seal[k] for k in ['modelRevisionId','targetRevisionId','extensionRevisionId','sourceSuiteRevisionId','sourceSuiteFingerprint','stationRevision','seed','identitySeedFingerprint']};fp=sha(seal)
        snapshot={'protocol':'OCPP 2.0.1','profile':PROFILE,'baseline':BASELINE,'seed':7,'device':dict(bindings,sourceFingerprint=fp,receiptSha256=RECEIPT)}
        sql=f"""BEGIN;INSERT INTO evlab.workspaces VALUES({text(w)},'Original owned durable fixture');INSERT INTO evlab.projects(workspace_id,id,name) VALUES({text(w)},'engineering','Engineering');INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES({text(w)},'local','engineering','Local');INSERT INTO evlab.members(workspace_id,identity,role) VALUES({text(w)},'engineer','Operator');SELECT evlab.ensure_internal_201_target({text(w)},'local');
        INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind,schema_revision) VALUES({text(w)},'local','model@1','Original fixture model','OCPP 2.0.1',{js(model)},'model','AC','local-ocpp201-model@1');
        INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id,revision) VALUES({text(w)},'local','suite@1','Fixture source only',{js(suite)},'engineer','fixture-source',1);
        INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES({text(w)},'local',{text(c['stationId'])},{text('STATION-'+token)},'model@1','ocpp201-internal@1');
        INSERT INTO evlab.device201_extension_payloads(workspace_id,environment_id,revision_id,fingerprint,payload) VALUES({text(w)},'local','extension@1',{text(sha(extension))},{js(extension)});
        INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot) VALUES({text(w)},'local',{text(c['runId'])},{text(c['stationId'])},'suite@1','engineer',{js(snapshot)});
        INSERT INTO evlab.device201_run_metadata(workspace_id,environment_id,run_id,source_fingerprint,receipt_sha256,station_revision,model_revision_id,target_revision_id,extension_revision_id,source_suite_revision_id,source_suite_fingerprint,seed,identity_seed_fingerprint) VALUES({text(w)},'local',{text(c['runId'])},{text(fp)},{text(RECEIPT)},1,'model@1','ocpp201-internal@1','extension@1','suite@1',{text(sha(suite))},7,{text(identityFP)});
        INSERT INTO evlab.device201_run_payloads(workspace_id,environment_id,run_id,fingerprint,payload) VALUES({text(w)},'local',{text(c['runId'])},{text(fp)},{js(seal)});
        INSERT INTO evlab.device201_run_secrets(workspace_id,environment_id,run_id,identity_seed) VALUES({text(w)},'local',{text(c['runId'])},{text(identitySeed)});COMMIT;"""
        self.lab.sql(sql);x={'context':c,'fence':fence,'seal':seal,'fingerprint':fp};self.fixtures.append(x)
        self.__class__.root_resources={'workspaceId':w,'environmentId':'local','operator':'engineer','modelRevisionId':'model@1','targetRevisionId':'ocpp201-internal@1','sourceSuiteRevisionId':'suite@1','extensionRevisionId':'extension@1'}
        if start:
            self.claim(x);self.ok(x,[{'kind':'beginFirstExecution'}])
        return x
    def scope(self,x):
        c=x['context'];return '(workspace_id,environment_id,run_id)=('+','.join(text(c[k]) for k in ['workspaceId','environmentId','runId'])+')'
    def runscope(self,x):return self.scope(x).replace('run_id','id')
    def claim(self,x):self.lab.sql(f"UPDATE evlab.runs SET state='Running',fence={text(x['fence'])},lease_until=clock_timestamp()+INTERVAL '3 minutes',started_at=date_trunc('milliseconds',clock_timestamp()),execution_phase='Executing' WHERE {self.runscope(x)};")
    def input(self,x,ops):
        p=HERE/('input-'+uuid.uuid4().hex+'.json');private_json(p,{'context':x['context'],'fence':x['fence'],'expectedPgdata':str(self.lab.db.DATA.resolve()),'operations':ops});return p
    def launch(self,x,ops):
        floor()
        p=self.input(x,ops);return subprocess.Popen([str(HERE/'source-probe'),self.lab.db.PORT,str(p),str(ROOT/'.local/ocpp201-runtime/artifacts'),str(ROOT)],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
    def collect(self,p,expect=True):
        out,err=p.communicate(timeout=20)
        log=HERE/('native-invocation-'+str(len(self.invocations)+1)+'.json');log.write_text(out);log.chmod(0o600)
        if err:
            q=log.with_suffix('.stderr');q.write_text(err[-8192:]);q.chmod(0o600)
        value=json.loads(out.strip().splitlines()[-1]);self.invocations.append({'exit':p.returncode,'ok':value.get('ok'),'code':value.get('code'),'operations':len(value.get('results',[])),'log':str(log.relative_to(ROOT))})
        self.assertEqual(value.get('ok'),expect,value);self.assertEqual(p.returncode,0 if expect else 2,value)
        return value
    def ok(self,x,ops):return self.collect(self.launch(x,ops))['results']
    def deny(self,x,ops,codes=None):
        v=self.collect(self.launch(x,ops),False)
        if codes:self.assertIn(v['code'],codes)
        return v['code']
    def command(self,x,alias='control-1'):
        c=x['context'];cmd={'kind':'ReadSettings','items':[{'setting':'OutputLimit'}]};cid=str(uuid.uuid4())
        self.lab.sql(f"INSERT INTO evlab.device201_command_metadata(workspace_id,environment_id,run_id,id,operation,owner_principal,source_fingerprint,command_fingerprint) VALUES({text(c['workspaceId'])},'local',{text(c['runId'])},{text(cid)},'deviceControls201.getVariables','engineer',{text(x['fingerprint'])},{text(sha(cmd))});INSERT INTO evlab.device201_command_payloads(workspace_id,environment_id,run_id,id,command,authority_reference) VALUES({text(c['workspaceId'])},'local',{text(c['runId'])},{text(cid)},{js(cmd)},'fixture-account-engineer');INSERT INTO evlab.device201_command_aliases(workspace_id,environment_id,run_id,command_id,control_alias,origin_epoch) VALUES({text(c['workspaceId'])},'local',{text(c['runId'])},{text(cid)},{text(alias)},1);")
        return {'profile':PROFILE,'context':c,'action':'GetVariables','command':cmd,'epoch':1,'logicalTimestamp':'2026-12-26T00:00:01.000Z'}
    def appendcore(self,x):
        p=self.command(x);return p,self.ok(x,[{'kind':'append','name':'ControlCore','id':'control-1','payload':p}])[0]['value']
    def observation(self,x,action,raw,payload,role='Station',direction='Outbound',typ=2,epoch=1):return {'context':x['context'],'role':role,'direction':direction,'stage':'Written' if direction=='Outbound' else 'Received','epoch':epoch,'action':action,'wallTimestamp':'2026-12-26T00:00:01.000Z','logicalTimestamp':'2026-12-26T00:00:01.000Z','frame':[2,raw,action,payload] if typ==2 else [3,raw,payload]}
    def count(self,x,table='device201_entry_metadata'):return int(self.lab.sql(f'SELECT count(*) FROM evlab.{table} WHERE {self.scope(x)};'))
    def test01_admission_first_execution_is_original_once(self):
        x=self.seed(False);self.assertEqual(self.count(x,'device201_execution_metadata'),0);self.claim(x)
        a=self.ok(x,[{'kind':'beginFirstExecution'}])[0]['value'];self.assertEqual(a['fence'],x['fence'])
        self.deny(x,[{'kind':'beginFirstExecution'}],['EXECUTION_ALREADY_SEALED']);self.assertEqual(self.count(x,'device201_execution_metadata'),1)
        old=x['fence'];x['fence']=str(uuid.uuid4());self.lab.sql(f"UPDATE evlab.runs SET fence={text(x['fence'])} WHERE {self.runscope(x)};")
        self.deny(x,[{'kind':'beginFirstExecution'}],['EXECUTION_ALREADY_SEALED']);self.assertEqual(self.lab.sql(f'SELECT execution_fence FROM evlab.device201_execution_metadata WHERE {self.scope(x)};'),old)
    def test02_exact_replay_restart_and_immutable_pair(self):
        x=self.seed();p,ref=self.appendcore(x);other=self.ok(x,[{'kind':'append','name':'ControlCore','id':'control-1','payload':p}])[0]['value'];self.assertEqual(ref,other)
        loaded=self.ok(x,[{'kind':'requireEntry','name':'ControlCore','id':'control-1'}])[0]['value'];self.assertEqual(loaded['payload'],p);self.assertEqual(loaded['source'],ref);self.assertEqual(self.count(x),1);self.assertEqual(self.count(x,'device201_entry_payloads'),1)
        result=self.lab.psql(f"UPDATE evlab.device201_entry_metadata SET fingerprint=repeat('0',64) WHERE {self.scope(x)};");self.assertNotEqual(result.returncode,0)
    def test03_changed_body_and_missing_payload_fail_closed(self):
        x=self.seed();p,_=self.appendcore(x);p['logicalTimestamp']='2026-12-26T00:00:02.000Z';self.deny(x,[{'kind':'append','name':'ControlCore','id':'control-1','payload':p}],['IMMUTABLE_SOURCE_CONFLICT']);self.assertEqual(self.count(x),1)
        y=self.seed();self.appendcore(y);self.lab.sql(f'DELETE FROM evlab.device201_entry_payloads WHERE {self.scope(y)};');self.deny(y,[{'kind':'requireEntry','name':'ControlCore','id':'control-1'}],['ORIGINAL_PAYLOAD_MISSING']);self.assertEqual(self.count(y,'device201_entry_payloads'),0);self.assertEqual(self.count(y,'device201_source_faults'),1)
    def test04_scope_revision_expiry_cancel_authority_fence(self):
        for mutation in ['revision','profile','foreign','expired','cancel','viewer','fence']:
            x=self.seed();p=self.command(x);before=int(self.lab.sql('SELECT count(*) FROM evlab.device201_entry_metadata;'))
            if mutation=='revision':self.lab.sql(f"UPDATE evlab.stations SET revision=revision+1 WHERE workspace_id={text(x['context']['workspaceId'])};")
            elif mutation=='profile':self.lab.sql(f"UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{{profile}}','\"local-ocpp201-internal@1\"') WHERE {self.runscope(x)};")
            elif mutation=='foreign':x['context']=dict(x['context'],environmentId='foreign')
            elif mutation=='expired':self.lab.sql(f'UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE {self.runscope(x)};')
            elif mutation=='cancel':self.lab.sql(f'UPDATE evlab.runs SET cancel_requested=true WHERE {self.runscope(x)};')
            elif mutation=='viewer':self.lab.sql(f"UPDATE evlab.members SET role='Viewer' WHERE workspace_id={text(x['context']['workspaceId'])};")
            else:x['fence']=str(uuid.uuid4())
            self.deny(x,[{'kind':'append','name':'ControlCore','id':'control-1','payload':p}]);self.assertEqual(int(self.lab.sql('SELECT count(*) FROM evlab.device201_entry_metadata;')),before)
    def test05_runtime_cursor_revision_cleanup_and_no_resurrection(self):
        x=self.seed();before=self.lab.sql(f'SELECT source_fingerprint FROM evlab.device201_run_metadata WHERE {self.scope(x)};')
        ready=self.ok(x,[{'kind':'transitionRuntime','phase':'Ready','expectedRevision':1}])[0]['value'];self.assertEqual(ready['revision'],2)
        self.deny(x,[{'kind':'transitionRuntime','phase':'Connecting','expectedRevision':1}],['RUNTIME_REVISION_CONFLICT']);self.deny(x,[{'kind':'transitionRuntime','phase':'Cleaning','expectedRevision':2}],['PERSISTED_CLEANUP_REQUIRED'])
        self.lab.sql(f"UPDATE evlab.runs SET execution_phase='Cleanup',cleanup_started_at=date_trunc('milliseconds',clock_timestamp()),cleanup_deadline=date_trunc('milliseconds',clock_timestamp())+INTERVAL '30 seconds' WHERE {self.runscope(x)};")
        clean=self.ok(x,[{'kind':'transitionRuntime','phase':'Cleaning','expectedRevision':2}])[0]['value'];terminal=self.ok(x,[{'kind':'transitionRuntime','phase':'Terminal','expectedRevision':3}])[0]['value'];self.assertEqual((clean['revision'],terminal['revision']),(3,4));self.deny(x,[{'kind':'transitionRuntime','phase':'Ready','expectedRevision':4}]);self.assertEqual(self.lab.sql(f'SELECT source_fingerprint FROM evlab.device201_run_metadata WHERE {self.scope(x)};'),before)
    def test06_actual_current_member_wait_crosses_lease(self):
        x=self.seed();p=self.command(x);w=text(x['context']['workspaceId']);lock=self.lab.output/'member-lock-ready';release=self.lab.output/'member-lock-release'
        sql=f"BEGIN;SELECT identity FROM evlab.members WHERE workspace_id={w} FOR UPDATE;\\! touch {lock}\n\\! while [ ! -e {release} ]; do sleep 0.02; done\nCOMMIT;\n"
        args=[self.lab.db.tool('psql'),'-q','-X','-w','-h','127.0.0.1','-p',self.lab.db.PORT,'-U','lab','-d',workspace_lab.DATABASE,'-v','ON_ERROR_STOP=1']
        locker=subprocess.Popen(args,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);locker.stdin.write(sql);locker.stdin.close()
        try:
            deadline=time.monotonic()+3
            while not lock.exists() and time.monotonic()<deadline:time.sleep(.02)
            self.assertTrue(lock.exists());self.lab.sql(f"UPDATE evlab.runs SET lease_until=clock_timestamp()+INTERVAL '2200 milliseconds' WHERE {self.runscope(x)};")
            child=self.launch(x,[{'kind':'append','name':'ControlCore','id':'control-1','payload':p}]);waited=False;deadline=time.monotonic()+2
            while time.monotonic()<deadline:
                waited=self.lab.sql("SELECT count(*) FROM pg_stat_activity WHERE datname='ev_charging_lab_test' AND wait_event_type='Lock' AND query LIKE 'SELECT role FROM evlab.members%';")!='0'
                if waited:break
                time.sleep(.02)
            self.assertTrue(waited,'ACTUAL_MEMBERSHIP_LOCK_WAIT_REQUIRED')
            while self.lab.sql(f'SELECT (clock_timestamp()>lease_until)::int FROM evlab.runs WHERE {self.runscope(x)};')!='1':time.sleep(.02)
            release.touch();locker.wait(timeout=3);self.collect(child,False);self.assertEqual(self.count(x),0)
        finally:
            release.touch()
            try:locker.wait(timeout=4)
            except subprocess.TimeoutExpired:locker.terminate();locker.wait(timeout=3)
    def test07_precommit_role_revoke_rolls_back_both_rows(self):
        x=self.seed();p=self.command(x);w=text(x['context']['workspaceId']);run=text(x['context']['runId'])
        self.lab.sql(f"CREATE FUNCTION evlab.dev046_revoke_guard() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN IF NEW.workspace_id={w} AND NEW.run_id={run} AND NEW.kind='ControlCore' THEN UPDATE evlab.members SET role='Viewer' WHERE workspace_id={w} AND identity='engineer';END IF;RETURN NEW;END$$;CREATE TRIGGER dev046_revoke_guard AFTER INSERT ON evlab.device201_entry_metadata FOR EACH ROW EXECUTE FUNCTION evlab.dev046_revoke_guard();")
        try:
            self.deny(x,[{'kind':'append','name':'ControlCore','id':'control-1','payload':p}],['CURRENT_AUTHORITY_UNAVAILABLE']);self.assertEqual(self.count(x),0);self.assertEqual(self.count(x,'device201_entry_payloads'),0);self.assertEqual(self.lab.sql(f'SELECT role FROM evlab.members WHERE workspace_id={w};'),'Operator');self.assertEqual(self.count(x,'device201_source_faults'),1)
        finally:self.lab.sql('DROP TRIGGER dev046_revoke_guard ON evlab.device201_entry_metadata;DROP FUNCTION evlab.dev046_revoke_guard();')
    def test08_base_identity_mapping_and_unknown_source_denial(self):
        x=self.seed();raw='synthetic-heartbeat-'+uuid.uuid4().hex[:8]
        a=self.ok(x,[{'kind':'allocate','action':'Heartbeat','rawId':raw,'epoch':1,'sender':'Station','payload':{}}])[0]['value'];self.assertEqual(a,'rpc-1')
        for role,direction,typ,payload in [('Station','Outbound',2,{}),('CSMS','Inbound',2,{}),('CSMS','Outbound',3,{'currentTime':'2026-12-26T00:00:01.000Z'}),('Station','Inbound',3,{'currentTime':'2026-12-26T00:00:01.000Z'})]:
            ref=self.ok(x,[{'kind':'capture','payload':self.observation(x,'Heartbeat',raw,payload,role,direction,typ)}])[0]['value']['source'];proof=self.ok(x,[{'kind':'requireFrame','ref':ref,'match':{'role':role,'direction':direction,'stage':'Written' if direction=='Outbound' else 'Received','epoch':1,'action':'Heartbeat','type':typ,'schemaValid':True}}])[0]['value'];self.assertEqual(proof['frame']['projection'],'Supported');self.assertNotIn(raw,encoded(proof))
        self.assertEqual(self.lab.sql(f'SELECT count(*) FROM evlab.device201_wire_metadata WHERE {self.scope(x)} AND control_alias IS NULL;'),'1')
        self.deny(x,[{'kind':'capture','payload':self.observation(x,'Heartbeat','unknown-rpc',{})}],['ORIGINAL_RPC_MAPPING_MISSING']);self.assertEqual(self.count(x,'device201_wire_metadata'),1)
    def test09_actual_retained_control_binding_request_reply_proofs(self):
        x=self.seed();_,core=self.appendcore(x);request={'getVariableData':[{'component':{'name':'EvLabCtrlr'},'variable':{'name':'OutputLimit'}}]};raw='synthetic-control-'+uuid.uuid4().hex[:8]
        self.ok(x,[{'kind':'allocate','action':'GetVariables','rawId':raw,'epoch':1,'sender':'CSMS','payload':request,'origin':{'coreId':'control-1','epoch':1}}]);binding=self.ok(x,[{'kind':'bind','ref':core,'rawId':raw,'action':'GetVariables','payload':request}])[0]['value']
        sent=self.ok(x,[{'kind':'capture','payload':self.observation(x,'GetVariables',raw,request,'CSMS')}])[0]['value']['source'];self.ok(x,[{'kind':'written','ref':binding,'source':sent}])
        received=self.ok(x,[{'kind':'capture','payload':self.observation(x,'GetVariables',raw,request,'Station','Inbound')}])[0]['value']['source'];self.assertEqual(self.ok(x,[{'kind':'receivedControl','ref':received}])[0]['value']['coreId'],'control-1')
        response={'getVariableResult':[{'component':{'name':'EvLabCtrlr'},'variable':{'name':'OutputLimit'},'attributeType':'Actual','attributeStatus':'Accepted','attributeValue':'25'}]};self.ok(x,[{'kind':'replyPlan','ref':binding,'payload':response}])
        reply=self.ok(x,[{'kind':'capture','payload':self.observation(x,'GetVariables',raw,response,'Station','Outbound',3)}])[0]['value']['source'];self.ok(x,[{'kind':'replyWritten','ref':binding,'source':reply}])
        ack=self.ok(x,[{'kind':'capture','payload':self.observation(x,'GetVariables',raw,response,'CSMS','Inbound',3)}])[0]['value']['source'];self.ok(x,[{'kind':'response','ref':binding,'source':ack,'payload':response}]);self.assertEqual(self.count(x,'device201_wire_metadata'),1)
        retained=self.lab.sql(f'SELECT jsonb_agg(payload)::text FROM evlab.device201_entry_payloads WHERE {self.scope(x)};');self.assertNotIn(raw,retained);self.assertNotIn('identity_seed',retained)
    def test10_private_payload_purge_never_regenerates(self):
        for source in ['run','seed','wire']:
            x=self.seed()
            if source=='wire':
                raw='private-missing-'+uuid.uuid4().hex[:8];self.ok(x,[{'kind':'allocate','action':'Heartbeat','rawId':raw,'epoch':1,'sender':'Station','payload':{}}]);self.lab.sql(f'DELETE FROM evlab.device201_wire_private WHERE {self.scope(x)};');self.deny(x,[{'kind':'capture','payload':self.observation(x,'Heartbeat',raw,{})}],['PRIVATE_RPC_PAYLOAD_MISSING']);self.assertEqual(self.count(x,'device201_wire_private'),0)
            else:
                table='device201_run_payloads' if source=='run' else 'device201_run_secrets';self.lab.sql(f'DELETE FROM evlab.{table} WHERE {self.scope(x)};');self.deny(x,[{'kind':'allocate','action':'Heartbeat','rawId':'new-private-rpc','epoch':1,'sender':'Station','payload':{}}]);self.assertEqual(self.count(x,table),0)
            self.assertEqual(self.count(x,'device201_source_faults'),1)

    def admitted(self,evse_ids=(1,),cache_expiry=None):
        resource=self.seed(False,evse_ids,cache_expiry);c=dict(resource['context']);c['stationId']='actual-station-'+uuid.uuid4().hex[:12];c['runId']='pending-server-admission'
        self.lab.sql(f"INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES({text(c['workspaceId'])},'local',{text(c['stationId'])},{text(c['stationId'])},'model@1','ocpp201-internal@1');")
        x={'context':c,'fence':str(uuid.uuid4())};session={'format':'local-device201-session-input@1','profile':PROFILE,'stationId':c['stationId'],'sourceSuiteRevisionId':'suite@1','extensionRevisionId':'local-device201-extension@1','seed':17}
        admitted=self.ok(x,[{'kind':'admitOnly','payload':session}])[0]['value'];self.assertEqual(admitted['admissionState'],'Queued');self.assertFalse(admitted['ready']);c['runId']=admitted['id'];self.fixtures.append(x)
        self.assertEqual(self.count(x,'device201_execution_metadata'),0);self.claim(x);self.ok(x,[{'kind':'beginFirstExecution'}]);return x
    def identity_case(self,x,action='Authorize',variant='Selected'):
        v=self.ok(x,[{'kind':'identityContext','action':action,'variant':variant}])[0]['value'];self.assertEqual(v['classification'],'ActualOriginalPrivateSeedMembershipOnly');self.assertEqual(v['protocolActionsDispatched'],0)
        # Check secret values only in memory with static failure text, never an
        # assertion that would reproduce the private seed in a failed report.
        seed=self.lab.sql(f'SELECT identity_seed FROM evlab.device201_run_secrets WHERE {self.scope(x)};')
        if seed and seed in encoded(v):self.fail('PRIVATE_SEED_EXPOSED')
        self.assertEqual(v['requestPayload']['idToken'],{'idToken':'identity-1','type':'Local'});self.assertEqual(v['requestSource']['classification'],'RetainedPort');return v
    def test11_actual_canonical_admission_original_sixteen_checks(self):
        resource=self.seed(False);old=text(resource['context']['workspaceId']);w='admission-'+uuid.uuid4().hex[:12];station='admission-station-'+uuid.uuid4().hex[:12]
        self.lab.sql(f"""BEGIN;INSERT INTO evlab.workspaces VALUES({text(w)},'Actual canonical admission fixture');INSERT INTO evlab.projects(workspace_id,id,name) VALUES({text(w)},'engineering','Engineering');INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES({text(w)},'local','engineering','Local');INSERT INTO evlab.members(workspace_id,identity,role) VALUES({text(w)},'engineer','Operator');SELECT evlab.ensure_internal_201_target({text(w)},'local');
        INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,revision,kind,schema_revision) SELECT {text(w)},'local','model@1',configuration->>'name',protocol,configuration,'admission-model',1,configuration->>'kind',schema_revision FROM evlab.models WHERE workspace_id={old} AND environment_id='local' AND revision_id='model@1';
        INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id,revision) SELECT {text(w)},'local','suite@1',definition->>'name',definition,'engineer','admission-suite',1 FROM evlab.suites WHERE workspace_id={old} AND environment_id='local' AND revision_id='suite@1';
        INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES({text(w)},'local',{text(station)},{text(station)},'model@1','ocpp201-internal@1');COMMIT;""")
        p=HERE/('admission-input-'+uuid.uuid4().hex+'.json');private_json(p,{'expectedPgdata':str(self.lab.db.DATA.resolve()),'scope':{'workspaceId':w,'environmentId':'local','principal':'engineer','role':'Operator'},'session':{'format':'local-device201-session-input@1','profile':PROFILE,'stationId':station,'sourceSuiteRevisionId':'suite@1','extensionRevisionId':'local-device201-extension@1','seed':17}})
        child=subprocess.Popen([str(HERE/'admission-probe'),self.lab.db.PORT,str(p),str(ROOT/'.local/ocpp201-runtime/artifacts'),str(ROOT)],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True);v=self.collect(child);self.assertEqual(v['checksPassed'],16);self.assertFalse(v['publicHttpQualified']);self.assertFalse(v['realCredentialGrantQualified'])
    def test12_actual_admitted_authorize_evse_cache_source(self):
        expiry='2026-12-27T00:00:00.000Z';x=self.admitted(cache_expiry=expiry);v=self.identity_case(x)
        self.assertTrue(v['proofAccepted']);self.assertTrue(v['schemaValid']);self.assertEqual(v['projection'],'Supported');self.assertEqual(v['responsePayload'],{'idTokenInfo':{'status':'Accepted','evseId':[1],'cacheExpiryDateTime':expiry}});self.assertEqual(self.count(x,'device201_wire_metadata'),1);self.assertEqual(self.count(x,'device201_entry_metadata'),5)
    def test13_actual_admitted_transaction_private_alias_and_selected_reply(self):
        expiry='2026-12-27T00:00:00.000Z';x=self.admitted(cache_expiry=expiry);v=self.identity_case(x,'TransactionEvent')
        self.assertTrue(v['proofAccepted']);self.assertTrue(v['schemaValid']);self.assertEqual(v['projection'],'Supported');self.assertEqual(v['requestPayload']['transactionInfo']['transactionId'],'tx-1');self.assertEqual(v['responsePayload']['idTokenInfo']['evseId'],[1]);self.assertEqual(v['responsePayload']['idTokenInfo']['cacheExpiryDateTime'],expiry)
        self.assertEqual(self.lab.sql(f"SELECT count(*) FROM evlab.device201_entry_metadata WHERE {self.scope(x)} AND kind='TransactionCore' AND semantics='Intent';"),'1')
    def test14_actual_admitted_absence_and_unsupported_context_remain_distinct(self):
        x=self.admitted(evse_ids=None);v=self.identity_case(x);self.assertEqual(v['responsePayload'],{'idTokenInfo':{'status':'Accepted'}});self.assertTrue(v['proofAccepted'])
        for variant in ['EmptyEvse','DuplicateEvse','ForeignEvse','InvalidCache','PersonalExtra']:
            y=self.admitted(cache_expiry='2026-12-27T00:00:00.000Z');v=self.identity_case(y,variant=variant);self.assertFalse(v['proofAccepted']);self.assertEqual(v['projection'],'Unproven');self.assertEqual(v['proofCode'],'FRAME_SOURCE_MISMATCH');self.assertTrue(v['omissions']);self.assertNotIn('OMIT_PRIVATE_GROUP',encoded(v));self.assertEqual(self.count(y,'device201_source_faults'),1)
    def test15_actual_admitted_original_seed_purge_replacement_foreign_denied(self):
        x=self.admitted();self.lab.sql(f'DELETE FROM evlab.device201_run_secrets WHERE {self.scope(x)};');self.deny(x,[{'kind':'identityContext','action':'Authorize','variant':'Selected'}],['ORIGINAL_IDENTITY_OR_SEED_MISMATCH']);self.assertEqual(self.count(x,'device201_wire_metadata'),0)
        c=x['context'];attempt=self.lab.psql(f"INSERT INTO evlab.device201_run_secrets(workspace_id,environment_id,run_id,identity_seed) VALUES({text(c['workspaceId'])},'local',{text(c['runId'])},repeat('c',64));");self.assertNotEqual(attempt.returncode,0);self.assertEqual(self.count(x,'device201_run_secrets'),0)
        y=self.admitted();actual=dict(y['context']);y['context']=dict(y['context'],environmentId='foreign');self.deny(y,[{'kind':'identityContext','action':'Authorize','variant':'Selected'}]);y['context']=actual;self.assertEqual(self.count(y,'device201_wire_metadata'),0);self.assertEqual(self.count(y),0)

if __name__=='__main__':
    suite=unittest.defaultTestLoader.loadTestsFromTestCase(NativeDurableTests)
    # Keep ownership if and only if all methods actually passed. unittest calls
    # tearDownClass before returning its result; set success after last success.
    class Result(unittest.TextTestResult):
        def addSuccess(self,test):
            super().addSuccess(test)
            if self.testsRun==15 and not self.failures and not self.errors:NativeDurableTests.success=True
    result=unittest.TextTestRunner(verbosity=2,resultclass=Result).run(suite)
    private_json(HERE/'pg-unittest.json',{'testsRun':result.testsRun,'skipped':len(result.skipped),'methodsPassed':result.testsRun-len(result.skipped)-len(result.failures)-len(result.errors),'failures':len(result.failures),'errors':len(result.errors),'successful':result.wasSuccessful(),'fixture':'NativeSourceMembershipOnly;first10SyntheticAdmission,last5ActualCanonicalAdmissionSyntheticQueueClaim','protocolActionsDispatched':0})
    sys.exit(0 if result.wasSuccessful() else 1)
