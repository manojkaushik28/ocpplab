"""Original synthetic SQL constructors for accounting tests; no actor/current IAM qualification."""
from pathlib import Path
import hashlib,json,secrets,shutil,uuid
ROOT=Path(__file__).resolve().parents[3]
PROFILE='local-ocpp201-device-controls@1'
BASELINE='ocpp201-ed4-errata-2026-11-app15'
RECEIPT='f5741287efb9a833710740b9c6f28fea863b4599c964d97d6137f7605d78a978'
def encoded(v):return json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False)

def sha(v):return hashlib.sha256(encoded(v).encode()).hexdigest()

def filehash(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()

def text(v):return "'"+str(v).replace("'","''")+"'"

def js(v):return text(encoded(v))+'::jsonb'

def floor():
    available=shutil.disk_usage(ROOT).free
    if available<1073741824:raise RuntimeError('OWNED_PG_DISK_FLOOR_REQUIRED')
    return available

def authority_value(c,kind,rid,operation,request,source,principal='engineer'):
    reference={'engineer':'a','operator2':'b'}[principal]*64
    return {'format':'local-device201-original-authority@1','kind':kind,'context':c,'resourceId':rid,'principal':principal,'membershipRevision':1,'acr':'1','authorityRef':reference,'authorityKind':'HumanSession','referenceFingerprint':hashlib.sha256(reference.encode()).hexdigest(),'accountSecurityRevision':1,'operation':operation,'capability':'write','sourceFingerprint':source,'requestFingerprint':sha(request)}

def authority_insert(a,request):
    c=a['context'];key=','.join(text(v) for v in [c['workspaceId'],c['environmentId'],c['runId'],a['kind'],a['resourceId']])
    values=','.join([key,text(a['principal']),str(a['membershipRevision']),text(a['authorityKind']),text(a['referenceFingerprint']),str(a['accountSecurityRevision']),text(a['operation']),text(a['sourceFingerprint']),text(a['requestFingerprint']),text(sha(a))])
    return f"INSERT INTO evlab.device201_authority_metadata(workspace_id,environment_id,run_id,kind,resource_id,principal,membership_revision,authority_kind,reference_fingerprint,account_security_revision,operation,source_fingerprint,request_fingerprint,authority_fingerprint) VALUES({values});INSERT INTO evlab.device201_authority_payloads(workspace_id,environment_id,run_id,kind,resource_id,payload) VALUES({key},{js(a)});INSERT INTO evlab.device201_resource_request_payloads(workspace_id,environment_id,run_id,kind,resource_id,payload) VALUES({key},{js(request)});"

def resource_fp(c,kind,rid,request,source,authority,ordinal=None):return sha({'format':'local-device201-original-resource@1','kind':kind,'context':c,'id':rid,'requestFingerprint':sha(request),'sourceFingerprint':source,'authorityFingerprint':sha(authority),'admissionOrdinal':ordinal})

class VolumeFixture:
    def __init__(self,lab):
      self.lab=lab;self.fixtures=[];self.manifestPath=ROOT/'.local/ocpp201-runtime/artifacts/build-manifest.json';self.manifest=json.loads(self.manifestPath.read_text());self.schemas={r['name']:{'schemaId':r['id'],'schemaPath':'schemas/'+r['name'],'schemaSha256':r['sha256']} for r in self.manifest['schemaInventory'] if any(r['name']==a+d+'.json' for a in ['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent','Reset','ChangeAvailability','GetVariables','SetVariables'] for d in ['Request','Response'])}

    def seed(self,start=True,evse_ids=(1,),cache_expiry=None,authority_rows=True):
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
                    request={'format':'local-device201-session-input@1','profile':PROFILE,'stationId':c['stationId'],'sourceSuiteRevisionId':'suite@1','extensionRevisionId':'extension@1','seed':7}
                    authority=authority_value(c,'Session',c['runId'],'deviceRuns201.create',request,fp)
                    snapshot={'authority':authority['authorityRef'],'admittedAcr':'1','membershipRevision':1,'protocol':'OCPP 2.0.1','profile':PROFILE,'baseline':BASELINE,'seed':7,'device':dict(bindings,sourceFingerprint=fp,receiptSha256=RECEIPT)}
                    sql=f"""BEGIN;INSERT INTO evlab.workspaces VALUES({text(w)},'Original owned durable fixture');INSERT INTO evlab.projects(workspace_id,id,name) VALUES({text(w)},'engineering','Engineering');INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES({text(w)},'local','engineering','Local');INSERT INTO evlab.members(workspace_id,identity,role) VALUES({text(w)},'engineer','Operator');SELECT evlab.ensure_internal_201_target({text(w)},'local');
                    INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind,schema_revision) VALUES({text(w)},'local','model@1','Original fixture model','OCPP 2.0.1',{js(model)},'model','AC','local-ocpp201-model@1');
                    INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id,revision) VALUES({text(w)},'local','suite@1','Fixture source only',{js(suite)},'engineer','fixture-source',1);
                    INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES({text(w)},'local',{text(c['stationId'])},{text('STATION-'+token)},'model@1','ocpp201-internal@1');
                    INSERT INTO evlab.device201_extension_payloads(workspace_id,environment_id,revision_id,fingerprint,payload) VALUES({text(w)},'local','extension@1',{text(sha(extension))},{js(extension)});
                    INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot) VALUES({text(w)},'local',{text(c['runId'])},{text(c['stationId'])},'suite@1','engineer',{js(snapshot)});
                    INSERT INTO evlab.device201_run_metadata(workspace_id,environment_id,run_id,source_fingerprint,receipt_sha256,station_revision,model_revision_id,target_revision_id,extension_revision_id,source_suite_revision_id,source_suite_fingerprint,seed,identity_seed_fingerprint) VALUES({text(w)},'local',{text(c['runId'])},{text(fp)},{text(RECEIPT)},1,'model@1','ocpp201-internal@1','extension@1','suite@1',{text(sha(suite))},7,{text(identityFP)});
                    INSERT INTO evlab.device201_run_payloads(workspace_id,environment_id,run_id,fingerprint,payload) VALUES({text(w)},'local',{text(c['runId'])},{text(fp)},{js(seal)});
                    INSERT INTO evlab.device201_run_secrets(workspace_id,environment_id,run_id,identity_seed) VALUES({text(w)},'local',{text(c['runId'])},{text(identitySeed)});COMMIT;"""
                    sql=sql.replace('COMMIT;',(authority_insert(authority,request) if authority_rows else '')+'COMMIT;')
                    sql=sql.replace('BEGIN;',"BEGIN;INSERT INTO evlab.users(id,issuer,subject,email,display_name) VALUES('engineer','synthetic-reader','engineer','synthetic@example.invalid','Synthetic reader') ON CONFLICT(id) DO NOTHING;",1)
                    self.lab.sql(sql);x={'context':c,'fence':fence,'seal':seal,'fingerprint':fp,'authority':authority,'authorityFingerprint':sha(authority),'request':request};self.fixtures.append(x)
                    self.__class__.root_resources={'workspaceId':w,'environmentId':'local','operator':'engineer','modelRevisionId':'model@1','targetRevisionId':'ocpp201-internal@1','sourceSuiteRevisionId':'suite@1','extensionRevisionId':'extension@1'}
                    if start:
                        self.start_sql(x)
                    return x

    def scope(self,x):return '(workspace_id,environment_id,run_id)=('+','.join(text(x['context'][k]) for k in ['workspaceId','environmentId','runId'])+')'

    def runscope(self,x):return self.scope(x).replace('run_id','id')

    def start_sql(self,x):
            c=x['context'];key=','.join(text(c[k]) for k in ['workspaceId','environmentId','runId']);self.lab.sql(f"BEGIN;UPDATE evlab.runs SET state='Running',execution_phase='Executing',started_at=date_trunc('milliseconds',clock_timestamp()),fence={text(x['fence'])},lease_until=clock_timestamp()+INTERVAL '3 minutes' WHERE {self.runscope(x)};INSERT INTO evlab.device201_execution_metadata(workspace_id,environment_id,run_id,execution_fence,started_at,source_fingerprint) SELECT workspace_id,environment_id,id,fence,started_at,{text(x['fingerprint'])} FROM evlab.runs WHERE {self.runscope(x)};INSERT INTO evlab.device201_runtime_state(workspace_id,environment_id,run_id,execution_fence,phase,revision) VALUES({key},{text(x['fence'])},'Connecting',1);UPDATE evlab.run_reservations SET online_reserved_at=clock_timestamp() WHERE {self.scope(x)};COMMIT;")

    def origin(self,x,kind='ManualStep',name='BeginCharging'):
            c=x['context'];key=','.join(text(c[k]) for k in ['workspaceId','environmentId','runId']);rid=str(uuid.uuid4());counter='steps' if kind=='ManualStep' else 'controls';x[counter]=x.get(counter,0)+1;n=x[counter];alias='step-'+str(n) if kind=='ManualStep' else 'control-'+str(n)
            step={'kind':name,'alias':'driver'} if name in ['Authorize','Stop'] else {'kind':name,'energyWh':10} if name=='Meter' else {'kind':name};command={'kind':'Reset','mode':'Immediate','target':{'kind':'Station'}} if name=='Reset' else {'kind':'ReadSettings','items':[{'setting':'OutputLimit'}]};request={'title':'Original structural origin','description':'Synthetic SQL fixture; not current IAM',**({'step':step} if kind=='ManualStep' else {'command':command})};operation='deviceRuns201.step' if kind=='ManualStep' else 'deviceControls201.reset' if name=='Reset' else 'deviceControls201.getVariables';a=authority_value(c,kind,rid,operation,request,x['fingerprint']);rf=resource_fp(c,kind,rid,request,x['fingerprint'],a,n if kind=='ManualStep' else None);sql='BEGIN;'
            if kind=='Command':sql+=f"INSERT INTO evlab.device201_command_metadata(workspace_id,environment_id,run_id,id,operation,owner_principal,source_fingerprint,command_fingerprint) VALUES({key},{text(rid)},{text(operation)},'engineer',{text(x['fingerprint'])},{text(sha(command))});INSERT INTO evlab.device201_command_payloads(workspace_id,environment_id,run_id,id,command,authority_reference) VALUES({key},{text(rid)},{js(command)},{text(a['authorityRef'])});"
            sql+=authority_insert(a,request)
            if kind=='Command':sql+=f"INSERT INTO evlab.device201_command_aliases(workspace_id,environment_id,run_id,command_id,control_alias,origin_epoch) VALUES({key},{text(rid)},{text(alias)},1);"
            else:sql+=f"INSERT INTO evlab.device201_step_metadata(workspace_id,environment_id,run_id,id,admission_ordinal,step_kind,source_fingerprint,request_fingerprint,authority_fingerprint,resource_fingerprint) VALUES({key},{text(rid)},{n},{text(name)},{text(x['fingerprint'])},{text(sha(request))},{text(sha(a))},{text(rf)});INSERT INTO evlab.device201_step_claims(workspace_id,environment_id,run_id,step_id,execution_fence,origin_epoch,resource_fingerprint,authority_fingerprint) VALUES({key},{text(rid)},{text(x['fence'])},1,{text(rf)},{text(sha(a))});"
            self.lab.sql(sql+'COMMIT;');table='device201_command_aliases' if kind=='Command' else 'device201_step_claims';col='command_id' if kind=='Command' else 'step_id';recorded=self.lab.sql(f"SELECT to_char(recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"') FROM evlab.{table} WHERE {self.scope(x)} AND {col}={text(rid)};")
            claim={'kind':kind,'context':c,'resourceId':rid,'resourceFingerprint':rf,'authorityFingerprint':sha(a),'executionFence':x['fence'],'originEpoch':1,'alias':alias,'recordedAt':recorded};body={'kind':kind,'resourceId':rid,'resourceFingerprint':rf,'authorityFingerprint':sha(a),'requestFingerprint':sha(request),'operation':operation,'resourceKind':name,'resetMode':'Immediate' if name=='Reset' else None,'claimAlias':alias,'claimFingerprint':sha(claim),'originEpoch':1};return dict(body,fingerprint=sha(body))

    def entry(self,x,kind='TransactionCore',epoch=1,action=None,event_type='Started'):
            c=x['context'];key=','.join(text(c[k]) for k in ['workspaceId','environmentId','runId']);counter='cores' if kind=='TransactionCore' else 'wires';x[counter]=x.get(counter,0)+1;n=x[counter];sid=('device-event-' if kind=='TransactionCore' else 'rpc-')+str(n)
            if kind=='TransactionCore':payload={'format':'local-device201-transaction-core@1','id':sid,'transactionAlias':'tx-1','eventType':event_type,'seqNo':0 if event_type=='Started' else 2,'timestamp':'2026-12-26T00:00:01.000Z','energyWh':0,'triggerReason':'ResetCommand' if event_type=='Ended' else 'MeterValuePeriodic' if event_type=='Updated' else 'Authorized','stoppedReason':'ImmediateReset' if event_type=='Ended' else None,'begin':{'timestamp':'2026-12-26T00:00:00.000Z','energyWh':0}};wire='';metadata_epoch='NULL'
            else:
                action=action or 'TransactionEvent';payload={'format':'structural-wire-identity@1','rpcAlias':sid,'action':action,'epoch':epoch,'sender':'Station','requestFingerprint':sha({'fixture':sid}),'controlAlias':None};wire=f"INSERT INTO evlab.device201_wire_metadata(workspace_id,environment_id,run_id,wire_hash,rpc_alias,action,epoch,sender,request_fingerprint,control_alias) VALUES({key},{text(sha({'privateSyntheticWire':sid}))},{text(sid)},{text(action)},{epoch},'Station',{text(payload['requestFingerprint'])},NULL);";metadata_epoch=str(epoch)
            fp=sha(payload);sql=wire+f"INSERT INTO evlab.device201_entry_metadata(workspace_id,environment_id,run_id,kind,id,epoch,fingerprint,semantics,byte_length) VALUES({key},{text(kind)},{text(sid)},{metadata_epoch},{text(fp)},{text('Intent' if kind=='TransactionCore' else 'PrivateBinding')},{len(encoded(payload).encode())});INSERT INTO evlab.device201_entry_payloads(workspace_id,environment_id,run_id,kind,id,payload) VALUES({key},{text(kind)},{text(sid)},{js(payload)});"
            return {'kind':kind,'id':sid,'fingerprint':fp,'epoch':epoch,'action':action,'sql':sql}

    def binding(self,x,subject,origins,producer=None,coordinator=None,automatic=None,event=None,ordinal=None,offline=None,overrides=None):
            b={'workspace_id':x['context']['workspaceId'],'environment_id':x['context']['environmentId'],'run_id':x['context']['runId'],'subject_kind':subject['kind'],'subject_id':subject['id'],'subject_fingerprint':subject['fingerprint'],'subject_epoch':subject['epoch'],'source_fingerprint':x['fingerprint'],'execution_fence':x['fence'],'birth_fingerprint':sha({'syntheticBirthOnly':subject['id'],'epoch':subject['epoch']}),'session_authority_fingerprint':x['authorityFingerprint'],'binding_fingerprint':sha({'syntheticBinding':subject['id'],'origins':[o['fingerprint'] for o in origins]}),'origin_count':len(origins),'producer_fingerprint':producer if producer is not None else origins[0]['fingerprint'] if origins else None,'coordinator_fingerprint':coordinator,'automatic_reason':automatic,'event_core_id':event['id'] if event else None,'event_core_fingerprint':event['fingerprint'] if event else None,'event_creation_epoch':event['epoch'] if event else None,'attempt_ordinal':ordinal,'offline':offline};b.update(overrides or {})
            def literal(v):return 'NULL' if v is None else 'true' if v is True else 'false' if v is False else str(v) if isinstance(v,int) else text(v)
            sql='INSERT INTO evlab.device201_producer_bindings('+','.join(b)+') VALUES('+','.join(literal(v) for v in b.values())+');';origin_sql=[]
            for n,o in enumerate(origins,1):
                row={'workspace_id':x['context']['workspaceId'],'environment_id':x['context']['environmentId'],'run_id':x['context']['runId'],'subject_kind':subject['kind'],'subject_id':subject['id'],'ordinal':n,'origin_kind':o['kind'],'resource_id':o['resourceId'],'resource_fingerprint':o['resourceFingerprint'],'authority_fingerprint':o['authorityFingerprint'],'request_fingerprint':o['requestFingerprint'],'claim_fingerprint':o['claimFingerprint'],'origin_fingerprint':o['fingerprint'],'origin_epoch':o['originEpoch'],'step_id':o['resourceId'] if o['kind']=='ManualStep' else None,'control_alias':o['claimAlias'] if o['kind']=='Command' else None};origin_sql.append('INSERT INTO evlab.device201_producer_origins('+','.join(row)+') VALUES('+','.join(literal(v) for v in row.values())+');')
            return {'binding':sql,'origins':origin_sql,'body':b}
