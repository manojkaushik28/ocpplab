"""Explicit actual SDK/read-only MCP parity attached to one owned real-IAM lab.

No services, account fixtures, credential rows or source records are fabricated.
The central owner supplies a real MFA human token in a private file. This test
onboards an independent organization and issues/revokes its own exact credentials
through the frozen Main's actual HTTP routes. It never owns/stops shared services.
"""
from pathlib import Path
import hashlib,importlib,json,os,re,shutil,signal,stat,subprocess,sys,tempfile,time,types,unittest,uuid
from urllib.parse import urlsplit
from http import client as http_client
ROOT=Path(__file__).resolve().parents[1]
FULL=['traceImports.create','traceImports.list','traceImports.get','traceImports.review','traceImports.delete','traceImports.export']
READ=['traceImports.list','traceImports.get']



MCP_ACCEPT='application/json, text/event-stream'
HTTP_ERROR_CODES=frozenset({'ACCESS_DENIED','UNAUTHENTICATED','MFA_REQUIRED','REAL_ACCOUNT_REQUIRED','NOT_ACCEPTABLE','UNSUPPORTED_PROTOCOL','NOT_FOUND','VALIDATION_FAILED','DISPATCH_REVOKED','DEPENDENCY_UNAVAILABLE','INTERNAL_ERROR','TRACE_IMPORT_STORAGE_UNAVAILABLE','IDEMPOTENCY_CONFLICT','REVISION_CONFLICT','TRACE_IMPORT_DELETED','EVIDENCE_EXPIRED','RESULT_TOO_LARGE','DEVICE_JOURNAL_LIMIT'})

def safe_http_code(value):
    code=value.get('error',{}).get('code')if isinstance(value,dict)and isinstance(value.get('error'),dict)else None
    return code if isinstance(code,str)and code in HTTP_ERROR_CODES else'UNRECOGNIZED_HTTP_CODE'

class ActualHTTPStatus(AssertionError):
    def __init__(self,status,expected,value):
        super().__init__('ACTUAL_HTTP_STATUS_MISMATCH');self.status=status;self.expected=expected;self.code=safe_http_code(value)


def need(value,code):
    if not value:raise AssertionError(code)


def private_path(value):
    p=Path(value).absolute();need(p==p.resolve() and p.is_relative_to(ROOT/'.local') and p.is_file() and not p.is_symlink() and stat.S_IMODE(p.stat().st_mode)==0o600,'OWNED_PRIVATE_FIXTURE_REQUIRED');return p


def write_private(p,value):
    descriptor=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(descriptor,'w')as f:f.write(value)



def bounded(args,env,seconds):
    """Own only this child group; never signal the central fixture's group."""
    p=subprocess.Popen(list(map(str,args)),cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
    timed_out=False
    def present():
        p.poll()
        try:os.killpg(p.pid,0);return True
        except ProcessLookupError:return False
        except PermissionError:return True
    try:
        try:stdout,stderr=p.communicate(timeout=seconds)
        except subprocess.TimeoutExpired:timed_out=True;stdout=stderr=''
    finally:
        for sig in [signal.SIGTERM,signal.SIGKILL]:
            if not present():break
            try:os.killpg(p.pid,sig)
            except ProcessLookupError:pass
            end=time.monotonic()+3
            while present()and time.monotonic()<end:time.sleep(.03)
        need(not present(),'OWNED_SDK_CHILD_GROUP_UNCONFIRMED')
        p.wait(timeout=3)
        if timed_out:stdout,stderr=p.communicate(timeout=3)
    need(not timed_out,'SDK_CHILD_WATCHDOG_EXPIRED')
    return types.SimpleNamespace(returncode=p.returncode,stdout=stdout,stderr=stderr,groupGone=True)


def prepare(output):
    """Pure strict/closed build; can run before the owner starts services."""
    node=Path(shutil.which('node')).resolve();env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
    fixture=ROOT/'tests/fixtures/offline_trace_sdk_mcp'
    for args in [[node,ROOT/'node_modules/typescript/bin/tsc','--noEmit','--strict','--target','ES2022','--module','commonjs','--moduleResolution','node','--esModuleInterop','--skipLibCheck',fixture/'client.ts'],[node,fixture/'build.mjs',output]]:
        result=bounded(args,env,30);need(result.returncode==0 and not result.stderr,'SDK_PREPARATION_FAILED')
    result=bounded([node,output/'typescript-sdk.cjs','--bundle-only'],env,10);need(result.returncode==0 and not result.stderr,'ACTUAL_IMPORTER_FIXTURE_FAILED');bundle=result.stdout.strip();need('SYNTHETIC_SDK_RAW_SENTINEL'not in bundle and 'sdk-private'not in bundle,'RAW_FIXTURE_NOT_SANITIZED');value=json.loads(bundle);need(value['format']=='local-offline-trace-envelope@1'and len(value['events'])==2,'EXACT_SANITIZED_FIXTURE_REQUIRED');return node,env,bundle


def run_attached(descriptor_path):
    need(os.environ.get('EVLAB_OFFLINE_SDK_MCP')=='root-slot-approved','EXPLICIT_SDK_MCP_RELEASE_REQUIRED')
    descriptor=private_path(descriptor_path);d=json.loads(descriptor.read_text());need(d['format']=='evlab-owned-offline-sdk-mcp-http@1','OWNED_FIXTURE_FORMAT_REQUIRED')
    u=urlsplit(d['apiOrigin']);need(u.scheme=='http'and u.hostname=='127.0.0.1'and u.port not in [8787,8792,55439]and u.port and 1024<=u.port<=65535 and d['apiOrigin']==f'http://127.0.0.1:{u.port}','OWNED_DIRECT_MAIN_ORIGIN_REQUIRED')
    binary=Path(d['apiBinaryPath']).resolve();need(binary.is_relative_to(ROOT/'.local')and binary!=ROOT/'.local/native/control-api'and binary.is_file()and not binary.is_symlink()and hashlib.sha256(binary.read_bytes()).hexdigest()==d['apiBinarySha256'],'EXACT_OWNED_NATIVE_MAIN_REQUIRED')
    data=Path(d['dataDirectory']).resolve();need(data.is_relative_to(ROOT/'.local')and(data/'PG_VERSION').read_text().strip()=='18'and(data/'postmaster.pid').is_file()and int(d['databasePort'])not in [55439,8787,8792],'ACTUAL_OWNED_POSTGRES_REQUIRED')
    need(shutil.disk_usage(ROOT).free>=1024**3,'DISK_FLOOR_REQUIRED');owner_deadline=float(d['deadlineMonotonic']);need(time.monotonic()+120<owner_deadline,'ATTACHED120SECOND_WINDOW_REQUIRED')
    output=Path(tempfile.mkdtemp(prefix='offline-sdk-mcp-',dir=ROOT/'.local/qualification'));output.chmod(0o700)
    deadline=min(owner_deadline,time.monotonic()+120);human=private_path(d['humanTokenPath']).read_text().strip();need(bool(human)and'\r'not in human and'\n'not in human,'ACTUAL_HUMAN_BEARER_REQUIRED')
    stage='Preparation';checks=[];issued=[];revoked=set();sensitive=[];failure=None;cleanup_failures=[];workspace=None;ts_report=None;count=0
    source_files=[ROOT/'packages/clients/python/evcharginglab/__init__.py',ROOT/'packages/clients/python/evcharginglab/operations.py',*sorted((ROOT/'packages/clients/typescript/src').glob('*.ts')),ROOT/'packages/contracts/imported_trace.ts',ROOT/'tests/fixtures/offline_trace_sdk_mcp/client.ts',ROOT/'tests/fixtures/offline_trace_sdk_mcp/build.mjs',Path(__file__).resolve()]
    pins={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest()for p in source_files}
    def live():need(time.monotonic()+10<deadline,'ATTACHED_HTTP_DEADLINE_REQUIRED')
    def http(method,path,body=None,token=human,expected=200,headers=None):
        nonlocal count
        live();c=http_client.HTTPConnection('127.0.0.1',u.port,timeout=10);h={'Origin':d['apiOrigin'],'Authorization':'Bearer '+token,'Accept':'application/json'};h.update(headers or {});raw=None
        if body is not None:raw=json.dumps(body,separators=(',',':')).encode();h['Content-Type']='application/json'
        try:c.request(method,path,raw,h);r=c.getresponse();content=r.read(33570881);status=r.status
        finally:c.close()
        need(len(content)<=33570880,'COMPLETE_HTTP_ENTITY_CAP_REQUIRED');value=json.loads(content)
        if status!=expected:raise ActualHTTPStatus(status,expected,value)
        count+=1;return value
    def checkpoint(name):checks.append(name)
    def revoke(identifier):
        if identifier in revoked:return
        http('POST',base+'/credentials/'+identifier+'/revoke',{});revoked.add(identifier)
    def mcp(token,method,params=None,expected=200):
        nonlocal count
        message={'jsonrpc':'2.0','id':count+1,'method':method}
        if params is not None:message['params']=params
        return http('POST','/mcp',message,token,expected,{'MCP-Protocol-Version':'2025-11-25','Accept':MCP_ACCEPT})
    def sdk_error(action,status,code):
        try:action()
        except LabError as e:need(e.status==status and e.code==code,'ACTUAL_PYTHON_SDK_ERROR_MISMATCH')
        else:raise AssertionError('EXPECTED_SDK_REJECTION_REQUIRED')
    try:
        node,env,bundle=prepare(output)
        stage='RealHumanSession';session=http('GET','/api/auth/session');need(session.get('mode')=='keycloak'and session.get('acr')=='2','ACTUAL_MFA_HUMAN_SESSION_REQUIRED');checkpoint('Native Main authenticated real MFA human')
        stage='OwnOrganization';tenant=http('POST','/v1/organizations',{'organizationName':'Owned offline SDK parity','entityType':'education','country':'US','workspaceName':'Owned offline SDK workspace'},expected=201,headers={'Idempotency-Key':uuid.uuid4().hex});workspace=tenant['workspaceId'];need(workspace!=d['sourceWorkspaceId']and tenant['environmentId']=='local'and tenant['role']=='Administrator','INDEPENDENT_ONBOARDED_SCOPE_REQUIRED');base='/v1/workspaces/'+workspace+'/environments/local';checkpoint('Independent organization and seeded owner export access')
        def issue(name,scopes,operations):
            value=http('POST',base+'/credentials',{'name':name,'scopes':scopes,'operations':operations,'expiresAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime(time.time()+3600))},expected=201);need(isinstance(value.get('id'),str)and re.fullmatch('[a-f0-9-]{36}',value['id'])is not None,'ACTUAL_MANUAL_ID_REQUIRED');issued.append(value['id']);need(value['allowedOperations']==operations and value['scopes']==scopes and value['roleCeiling']==('Operator'if'write'in scopes else'Viewer')and re.fullmatch('evlab_[a-f0-9]{64}',value.get('token',''))is not None,'ACTUAL_EXACT_MANUAL_CEILING_REQUIRED');return value
        stage='ActualManualIssuance';full=issue('Owned six offline SDK operations',['read','write','export'],FULL);read=issue('Owned offline list get only',['read'],READ);limited=issue('Owned offline list only',['read'],['traceImports.list']);metadata=http('GET',base+'/credentials');need(all(any(r['id']==g['id']and r['allowedOperations']==g['allowedOperations']and r['scopes']==g['scopes']for r in metadata['items'])for g in [full,read,limited]),'ACTUAL_MANUAL_METADATA_REQUIRED');checkpoint('Actual exact manual six-op/read/list-only credentials')
        sys.path.insert(0,str(ROOT/'packages/clients/python'));from evcharginglab import Client,LabError
        need(Path(importlib.import_module('evcharginglab').__file__).resolve()==ROOT/'packages/clients/python/evcharginglab/__init__.py','ACTUAL_PYTHON_CLIENT_ORIGIN_REQUIRED')
        c=Client(base_url=d['apiOrigin'],token=full['token'],workspace_id=workspace,environment_id='local');reader=Client(base_url=d['apiOrigin'],token=read['token'],workspace_id=workspace,environment_id='local');need(c.request_timeout==10,'ORIGINAL_PYTHON10SECOND_LIMIT_REQUIRED')
        stage='PythonCreate';key=uuid.uuid4().hex;created=c.call('traceImports.create',body={'bundle':bundle},idempotency_key=key);need(created['state']=='Quarantined'and created['evidenceState']=='Available','ACTUAL_QUARANTINE_REQUIRED');identifier=created['id'];need(c.call('traceImports.create',body={'bundle':bundle},idempotency_key=key)['id']==identifier,'ORIGINAL_CREATE_KEY_REQUIRED');need(any(r['id']==identifier for r in c.call('traceImports.list')['items']),'ACTUAL_PYTHON_LIST_REQUIRED');need(c.call('traceImports.get',id=identifier)['bundle']==bundle,'ACTUAL_PYTHON_GET_REQUIRED');checkpoint('Python create same-key list get');foreign=Client(base_url=d['apiOrigin'],token=full['token'],workspace_id=d['sourceWorkspaceId'],environment_id='local');sdk_error(lambda:foreign.call('traceImports.list'),404,'NOT_FOUND');checkpoint('Manual credential denied in independent source workspace')
        stage='ReadOnlyQuarantine';need(reader.call('traceImports.list')['items']==[],'VIEWER_QUARANTINE_FILTER_REQUIRED');sdk_error(lambda:reader.call('traceImports.get',id=identifier),404,'NOT_FOUND');initialized=mcp(read['token'],'initialize',{'protocolVersion':'2025-11-25','capabilities':{},'clientInfo':{'name':'owned-offline-parity','version':'1'}})['result'];need(initialized['protocolVersion']=='2025-11-25','ACTUAL_MCP_PROTOCOL_REQUIRED');roster=mcp(read['token'],'tools/list')['result']['tools'];need(sorted(t['name']for t in roster)==['traceImports_get','traceImports_list']and all(t['annotations']['readOnlyHint']and not t['annotations']['destructiveHint']for t in roster),'EXACT_READ_ONLY_MCP_ROSTER_REQUIRED');hidden=mcp(read['token'],'tools/call',{'name':'traceImports_get','arguments':{'id':identifier}})['result'];need(hidden['isError']is True and json.loads(hidden['content'][0]['text'])['error']['code']=='NOT_FOUND'and'structuredContent'not in hidden,'MCP_QUARANTINE_BODY_WITHHELD');checkpoint('Read-only credential and MCP quarantine denial')
        stage='PythonReviewExport';sdk_error(lambda:c.call('traceImports.review',id=identifier,body={'acknowledge':'EnvelopeAndCorrelationOnly'}),0,'VALIDATION_FAILED');reviewed=c.call('traceImports.review',id=identifier,body={'acknowledge':'EnvelopeAndCorrelationOnly'},headers={'If-Match':'"1"'});need(reviewed['state']=='Reviewed'and reviewed['revision']==2,'ACTUAL_PYTHON_REVISION_REVIEW_REQUIRED');need(json.dumps(c.call('traceImports.export',id=identifier),separators=(',',':'))==bundle,'ACTUAL_PYTHON_SANITIZED_EXPORT_REQUIRED');need(reader.call('traceImports.get',id=identifier)['bundle']==bundle,'ACTUAL_REVIEWED_READ_REQUIRED');checkpoint('Python explicit revision review export and read ceiling')
        stage='MCPReviewedParity';listed=mcp(read['token'],'tools/call',{'name':'traceImports_list','arguments':{}})['result'];need(listed['isError']is False and any(r['id']==identifier for r in listed['structuredContent']['items']),'ACTUAL_MCP_LIST_REQUIRED');loaded=mcp(read['token'],'tools/call',{'name':'traceImports_get','arguments':{'id':identifier}})['result'];need(loaded['isError']is False and loaded['structuredContent']['bundle']==bundle and json.loads(loaded['content'][0]['text'])==loaded['structuredContent'],'COMPLETE_MCP_DOCUMENT_PARITY_REQUIRED');need(mcp(read['token'],'tools/call',{'name':'traceImports_export','arguments':{'id':identifier}})['error']['code']==-32602,'EXACT_MCP_EXPORT_CEILING_REQUIRED');need([t['name']for t in mcp(limited['token'],'tools/list')['result']['tools']]==['traceImports_list'],'EXACT_LIST_ONLY_ROSTER_REQUIRED');need(mcp(limited['token'],'tools/call',{'name':'traceImports_get','arguments':{'id':identifier}})['error']['code']==-32602,'EXACT_MCP_GET_CEILING_REQUIRED');checkpoint('Actual MCP list get complete parity and narrower grant')
        stage='PythonDelete';sdk_error(lambda:c.call('traceImports.delete',id=identifier,headers={'If-Match':'"1"'}),409,'REVISION_CONFLICT');deleted=c.call('traceImports.delete',id=identifier,headers={'If-Match':'"2"'});need(deleted['evidenceState']=='Deleted'and deleted['revision']==3,'ACTUAL_PYTHON_DELETE_REQUIRED');sdk_error(lambda:c.call('traceImports.get',id=identifier),410,'TRACE_IMPORT_DELETED');need(c.call('traceImports.create',body={'bundle':bundle},idempotency_key=key)['id']==identifier,'ORIGINAL_KEY_TOMBSTONE_REQUIRED');checkpoint('Python stale revision delete and same-key tombstone')
        stage='TypeScriptSDK';token_path=output/'typescript-token';sensitive.append(token_path);write_private(token_path,full['token']);input_path=output/'typescript-input.json';sensitive.append(input_path);write_private(input_path,json.dumps({'format':'offline-sdk-ts-input@1','apiOrigin':d['apiOrigin'],'workspaceId':workspace,'environmentId':'local','credentialTokenPath':str(token_path),'originalKey':uuid.uuid4().hex}))
        live();child=bounded([node,output/'typescript-sdk.cjs','--run',input_path],{**env,'EVLAB_OFFLINE_SDK_MCP':'root-slot-approved'},min(45,deadline-time.monotonic()-15))
        try:
            candidate=json.loads(child.stdout)
            if candidate.get('format')=='offline-typescript-sdk-http@1':ts_report={k:candidate[k]for k in ['format','status','checks','timeoutMs','stage','code','statusCode']if k in candidate}
        except(ValueError,TypeError):pass
        need(child.returncode==0 and not child.stderr,'ACTUAL_TYPESCRIPT_SDK_FAILED');need(ts_report and ts_report['status']=='Passed'and ts_report['checks']==11 and ts_report['timeoutMs']==5000,'EXACT_TYPESCRIPT_SDK_CHECKS_REQUIRED');checkpoint('TypeScript six operations original key and If-Match')
        stage='CurrentRevocation';revoke(read['id']);denied=mcp(read['token'],'tools/list',expected=401);need(denied['error']['code']=='UNAUTHENTICATED','CURRENT_REVOKED_MCP_DENIAL_REQUIRED');sdk_error(lambda:reader.call('traceImports.list'),401,'UNAUTHENTICATED');checkpoint('Actual revoked current read grant denied in MCP and SDK')
        stage='Complete'
    except BaseException as error:
        failure={'stage':stage,'class':type(error).__name__,'code':str(error)if isinstance(error,AssertionError)and re.fullmatch('[A-Z0-9_]+',str(error))else'ACTUAL_PARITY_FAILED'}
        if isinstance(error,ActualHTTPStatus):failure.update(status=error.status,expectedStatus=error.expected,httpCode=error.code)
    finally:
        for identifier in issued:
            if identifier not in revoked:
                try:revoke(identifier)
                except BaseException:cleanup_failures.append('MANUAL_REVOCATION_UNCONFIRMED')
        for p in sensitive:
            if p.is_file()and not p.is_symlink():p.unlink()
        unchanged=all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h for p,h in pins.items());binary_unchanged=hashlib.sha256(binary.read_bytes()).hexdigest()==d['apiBinarySha256']
        report={'format':'offline-sdk-mcp-actual-http@1','status':'Passed'if failure is None and not cleanup_failures and unchanged and binary_unchanged else'Failed','failure':failure,'stage':stage,'checks':checks,'typescript':ts_report,'fixtureHTTPCalls':count,'manualCredentialsIssued':len(issued),'manualCredentialsRevoked':len(revoked),'privateInputsRemoved':all(not p.exists()for p in sensitive),'cleanupFailures':cleanup_failures,'sourceUnchanged':unchanged,'sourcePins':pins,'nativeMainUnchanged':binary_unchanged,'scope':'Actual Python/Node TypeScript SDK and read-only MCP HTTP; attached native Main/real MFA/manual issuance fixture','notRun':['MCP writes','D05 pending paths','Native SDK client','Device command execution','FullTaskRelease']};(output/'report.json').write_text(json.dumps(report,indent=2)+'\n');print('Offline SDK/MCP receipt: '+str((output/'report.json').relative_to(ROOT)))
    need(report['status']=='Passed','SDK_MCP_PARITY_FAILED_AT_'+stage.upper());return report


@unittest.skipUnless(os.environ.get('EVLAB_OFFLINE_SDK_MCP')=='root-slot-approved','Explicit attached real-IAM SDK/MCP checkpoint required')
class OfflineSDKMCP(unittest.TestCase):
    def test_actual_scoped_clients_and_read_only_mcp(self):
        self.assertEqual(run_attached(os.environ['EVLAB_OFFLINE_SDK_MCP_FIXTURE'])['status'],'Passed')

if __name__=='__main__':unittest.main(verbosity=2)
