"""Pure original schema/client boundary checks. No native service, PG or network."""
import contextlib,copy,json,subprocess,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'packages/clients/python'));sys.path.insert(0,str(ROOT/'scripts'))
import evcharginglab as sdk
import generate_clients as generator
CTX={'protocol':'OCPP 2.0.1','baselineId':'ocpp201-ed4-errata-2026-11-app15','profile':'local-ocpp201-internal@1'}
HEADERS={'type':'object','properties':{'If-Match':{'type':'string','pattern':'^"[1-9][0-9]{0,9}"$'}},'required':['If-Match'],'additionalProperties':False}
def operation(id='stations201.rebind',path='ocpp201/stations/{id}/rebind'):
 return {'id':id,'path':path,'method':'POST','capability':'write','idempotency':True,'body':{'type':'object'},'headers':copy.deepcopy(HEADERS),'query':[]}
class Response:
 status=200
 def __init__(self,raw=b'{}'):self.raw=raw
 def __enter__(self):return self
 def __exit__(self,*args):pass
 def read(self,limit):return self.raw[:limit]
class Opener:
 def __init__(self,raw=b'{}'):self.calls=[];self.raw=raw
 def open(self,request,**kwargs):self.calls.append(request);return Response(self.raw)
class Ocpp201ClientContracts(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory(prefix='evlab201-public-contract-');cls.addClassCleanup(cls.temp.cleanup);cls.path=Path(cls.temp.name)
  source=cls.path/'entry.ts'
  source.write_text(f"import {{Client}} from {json.dumps(str(ROOT/'packages/clients/typescript/src/index.ts'))};\nimport {{OPERATIONS as sdkOps}} from {json.dumps(str(ROOT/'packages/clients/typescript/src/operations.ts'))};\nimport {{OPERATIONS as cliOps}} from {json.dumps(str(ROOT/'packages/contracts/catalog.ts'))};\nimport {{prepareCall}} from {json.dumps(str(ROOT/'apps/cli/call.ts'))};\nimport {{requestBytes}} from {json.dumps(str(ROOT/'apps/cli/input.ts'))};\nimport {{Validator}} from {json.dumps(str(ROOT/'node_modules/jsonschema/lib/index.js'))};\nimport * as schemas from {json.dumps(str(ROOT/'packages/contracts/ocpp201_schemas.ts'))};\nimport {{evaluateOcpp201Terminal}} from {json.dumps(str(ROOT/'apps/api/ocpp201_result_gate.ts'))};\nexport {{Client,sdkOps,cliOps,prepareCall,requestBytes,Validator,schemas,evaluateOcpp201Terminal}};\n")
  # Package resolution uses the explicit local module root; no install/fetch.
  subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(source),'--bundle','--platform=node','--format=cjs','--outfile='+str(cls.path/'entry.cjs')],cwd=ROOT,capture_output=True,text=True,check=True)
 def js(self,source):
  program='const m=require('+json.dumps(str(self.path/'entry.cjs'))+');\n'+"(async()=>{"+source+"})().catch(e=>{console.error(e.stack);process.exitCode=1});"
  result=subprocess.run(['node','-e',program],cwd=ROOT,capture_output=True,text=True,timeout=20)
  self.assertEqual(result.returncode,0,result.stderr);return json.loads(result.stdout)
 def schema(self,name,value):
  return self.js('const r=new m.Validator().validate('+json.dumps(value)+',m.schemas['+json.dumps(name)+']);console.log(JSON.stringify({valid:r.valid,errors:r.errors.map(e=>e.stack)}));')
 @contextlib.contextmanager
 def python_client(self,op=None,raw=b'{}'):
  op=op or operation();old=sdk.OPERATIONS[:];sdk.OPERATIONS[:]=[op]
  try:
   client=sdk.Client(base_url='http://127.0.0.1:65530',token='owned-fixture',workspace_id='owned',environment_id='local');client.opener=Opener(raw);yield client
  finally:sdk.OPERATIONS[:]=old
 def test_01_python_sends_exact_declared_header_without_overriding_credentials(self):
  with self.python_client() as client:
   self.assertEqual(client.call('stations201.rebind',id='station',body={},idempotency_key='original',headers={'If-Match':'"1"'}),{})
   req=client.opener.calls[0];self.assertEqual(req.get_header('If-match'),'"1"');self.assertEqual(req.get_header('Authorization'),'Bearer owned-fixture');self.assertEqual(req.get_header('Idempotency-key'),'original')
 def test_02_python_rejects_missing_undeclared_duplicate_case_and_hostile_headers_before_dispatch(self):
  cases=[None,{},[],{'If-Match':'1'},{'If-Match':'W/"1"'},{'If-Match':'"0"'},{'If-Match':'"01"'},{'If-Match':'"2147483647"'},{'If-Match':'"1", "2"'},{'If-Match':'"1"\r\nHost: bad'},{'if-match':'"1"'},{'If-Match':'"1"','if-match':'"1"'}]
  for name in ['Authorization','Origin','Cookie','Host','Content-Type','Idempotency-Key']:cases.append({'If-Match':'"1"',name:'fixture'})
  with self.python_client() as client:
   for headers in cases:
    with self.assertRaises(sdk.LabError):client.call('stations201.rebind',id='station',body={},idempotency_key='original',headers=headers)
   self.assertEqual(client.opener.calls,[])
 def test_03_python_new_body_and_response_limits_preserve_legacy_limits(self):
  for new,limit in [(True,65536),(False,16384)]:
   op=operation();op.pop('headers');op['id']='fixture';op['path']='ocpp201/fixture' if new else 'fixture'
   with self.python_client(op) as client:
    client.call('fixture',body={'s':'x'*(limit-9)},idempotency_key='key');self.assertEqual(len(client.opener.calls[0].data),limit)
    with self.assertRaises(sdk.LabError):client.call('fixture',body={'s':'x'*(limit-8)},idempotency_key='key')
  for new,limit in [(True,16777216),(False,5242880)]:
   op=operation();op.pop('headers');op['id']='fixture';op['path']='ocpp201/fixture' if new else 'fixture'
   with self.python_client(op,b'"'+b'x'*(limit-2)+b'"') as client:self.assertEqual(len(client.call('fixture',body={},idempotency_key='key')),limit-2)
   with self.python_client(op,b'"'+b'x'*(limit-1)+b'"') as client:
    with self.assertRaises(sdk.LabError) as caught:client.call('fixture',body={},idempotency_key='key')
    self.assertEqual(caught.exception.code,'RESULT_TOO_LARGE')
 def test_04_typescript_declared_headers_and_protected_header_refusal(self):
  result=self.js('''const op='''+json.dumps(operation())+''';m.sdkOps.push(op);let calls=[];global.fetch=async(url,opts)=>{calls.push(opts);return new Response('{}')};const c=new m.Client({baseUrl:'http://127.0.0.1:65530',token:'owned',workspaceId:'owned',environmentId:'local'});let denied=0;for(const headers of [undefined,{},[],{'If-Match':'1'},{'If-Match':'"2147483647"'},{'If-Match':'"1"\\r\\nHost: bad'},{'If-Match':'"1"',Authorization:'bad'},{'If-Match':'"1"','if-match':'"2"'}]){try{await c.call(op.id,{id:'station',body:{},idempotencyKey:'key',headers})}catch(e){denied++}}await c.call(op.id,{id:'station',body:{},idempotencyKey:'key',headers:{'If-Match':'"2147483646"'}});console.log(JSON.stringify({denied,calls:calls.length,headers:calls[0].headers}));''')
  self.assertEqual(result['denied'],8);self.assertEqual(result['calls'],1);self.assertEqual(result['headers']['If-Match'],'"2147483646"');self.assertEqual(result['headers']['Authorization'],'Bearer owned')
 def test_05_typescript_new_request_and_response_limits_and_unchanged_legacy_body_shape(self):
  result=self.js('''const c=new m.Client({baseUrl:'http://127.0.0.1:65530',token:'owned',workspaceId:'owned',environmentId:'local'});const op={id:'fixture201',path:'ocpp201/fixture',method:'POST',body:{}};m.sdkOps.push(op);let calls=0;global.fetch=async()=>{calls++;return new Response('{}')};await c.call(op.id,{body:{s:'x'.repeat(65528)}});let bodyDenied=false;try{await c.call(op.id,{body:{s:'x'.repeat(65529)}})}catch{bodyDenied=true}global.fetch=async()=>new Response('"'+'x'.repeat(16777214)+'"');const valid=(await c.call(op.id,{body:{}})).length;let responseDenied=false;global.fetch=async()=>new Response('"'+'x'.repeat(16777215)+'"');try{await c.call(op.id,{body:{}})}catch(e){responseDenied=e.code==='RESULT_TOO_LARGE'}m.sdkOps.push({...op,id:'fixtureLegacy',path:'fixture'});global.fetch=async()=>new Response('{}');await c.call('fixtureLegacy',{body:{s:'x'.repeat(70000)}});console.log(JSON.stringify({calls,bodyDenied,valid,responseDenied}));''')
  self.assertEqual(result,{'calls':1,'bodyDenied':True,'valid':16777214,'responseDenied':True})
 def test_06_cli_closed_envelope_exact_headers_and_bounds(self):
  path=self.path/'call.json';path.write_text(json.dumps({'id':'station','body':{},'idempotencyKey':'key','headers':{'If-Match':'"1"'}}))
  value=self.js('const op='+json.dumps(operation())+';const old=m.cliOps.find(x=>x.id===op.id);if(old)Object.assign(old,op);else m.cliOps.push(op);const p=await m.prepareCall(op.id,'+json.dumps(str(path))+');console.log(JSON.stringify({headers:p.headers,maxBodyBytes:p.maxBodyBytes,maxResponseBytes:p.maxResponseBytes,path:p.path}));')
  self.assertEqual(value,{'headers':{'If-Match':'"1"'},'maxBodyBytes':65536,'maxResponseBytes':16777216,'path':'/ocpp201/stations/station/rebind'})
 def test_07_cli_duplicate_escaped_or_case_headers_and_undeclared_extensions_rejected(self):
  op=json.dumps(operation());cases=['{"id":"station","body":{},"idempotencyKey":"key","headers":{"If-Match":"\\"1\\"","If-Match":"\\"2\\""}}','{"id":"station","body":{},"idempotencyKey":"key","headers":{"If-Match":"\\"1\\"","If-\\u004datch":"\\"2\\""}}']
  cases += [json.dumps({'id':'station','body':{},'idempotencyKey':'key','headers':h}) for h in [{},{'If-Match':'"1"','if-match':'"1"'},{'Authorization':'bad'},{'If-Match':['"1"']},{'If-Match':'*'},{'If-Match':'"2147483647"'}]]
  paths=[]
  for index,raw in enumerate(cases):
   p=self.path/f'bad{index}.json';p.write_text(raw);paths.append(str(p))
  value=self.js('const op='+op+';const old=m.cliOps.find(x=>x.id===op.id);if(old)Object.assign(old,op);else m.cliOps.push(op);let denied=0;for(const file of '+json.dumps(paths)+'){try{await m.prepareCall(op.id,file)}catch{denied++}}console.log(JSON.stringify(denied));')
  self.assertEqual(value,len(cases))
 def test_08_cli_body_and_file_envelope_limits(self):
  paths=[]
  for index,pad in enumerate([65528,65529,67000]):
   p=self.path/f'limit{index}.json';p.write_text(json.dumps({'body':{'s':'x'*pad}},separators=(',',':')));paths.append(str(p))
  value=self.js('m.cliOps.push({id:"runs201.fixture",path:"ocpp201/fixture",method:"POST",body:{type:"object"}});let out=[];for(const file of '+json.dumps(paths)+'){try{await m.prepareCall("runs201.fixture",file);out.push("ok")}catch(e){out.push(e.code)}}console.log(JSON.stringify(out));')
  self.assertEqual(value,['ok','INPUT_LIMIT','INPUT_LIMIT'])
 def test_09_if_match_schema_enforces_exact_range_and_closed_fields(self):
  for value in ['"1"','"999999999"','"1000000000"','"2147483646"']:self.assertTrue(self.schema('ocpp201IfMatchHeaders',{'If-Match':value})['valid'],value)
  for value in ['"0"','"01"','1','W/"1"','*','"2147483647"','"9999999999"','"1", "2"']:self.assertFalse(self.schema('ocpp201IfMatchHeaders',{'If-Match':value})['valid'],value)
  self.assertFalse(self.schema('ocpp201IfMatchHeaders',{'If-Match':'"1"','Authorization':'bad'})['valid'])
 def test_10_schema_request_context_closed_objects_and_local_semantics(self):
  model={'format':'local-ocpp201-model@1',**CTX,'name':'Original model','description':'Test contract','kind':'AC','maxPowerKw':22,'connectorType':'Type2','vendorName':'EV Lab','wireModel':'Original','firmwareVersion':None}
  self.assertTrue(self.schema('ocpp201ModelBody',model)['valid'])
  for update in [{'secret':'bad'},{'protocol':'OCPP 1.6J'},{'connectorType':'CCS2'},{'maxPowerKw':0}]:self.assertFalse(self.schema('ocpp201ModelBody',{**model,**update})['valid'])
  self.assertTrue(self.schema('ocpp201RunBody',{'stationId':'station','suiteRevisionId':'suite@1','seed':0})['valid']);self.assertFalse(self.schema('ocpp201RunBody',{'stationId':'station','suiteRevisionId':'suite@1','seed':0,'inputs':{}})['valid'])
  self.assertFalse(self.schema('ocpp201ValidationBody',{**CTX,'action':'RemoteStartTransaction','direction':'Request','payload':{}})['valid'])
 def test_11_all_22_responses_closed_original_graph_and_openapi_headers(self):
  value=self.js('console.log(JSON.stringify({ids:Object.keys(m.schemas.OCPP201_RESPONSE_SCHEMAS).sort(),closed:Object.values(m.schemas.OCPP201_RESPONSE_SCHEMAS).every(s=>s.type==="object"&&s.additionalProperties===false),schema:m.schemas.ocpp201IfMatchHeaders}));')
  self.assertEqual(len(value['ids']),22);self.assertTrue(value['closed']);self.assertIn('runs201.report',value['ids'])
  params=generator.header_parameters({'headers':value['schema']});self.assertEqual([(p['in'],p['name'],p['required']) for p in params],[('header','If-Match',True)]);self.assertEqual(generator.header_parameters({}),[])
  for schema in [{'type':'object','properties':{'Authorization':{}},'required':['Authorization'],'additionalProperties':False},{'type':'object','properties':{'If-Match':{}},'required':[],'additionalProperties':False}]:
   with self.assertRaises(RuntimeError):generator.header_parameters({'headers':schema})
 def test_12_undeclared_headers_rejected_on_legacy_without_changing_ordinary_call(self):
  op=operation('fixture','fixture');op.pop('headers')
  with self.python_client(op) as client:
   client.call('fixture',body={},idempotency_key='key')
   with self.assertRaises(sdk.LabError):client.call('fixture',body={},idempotency_key='key',headers={'If-Match':'"1"'})
   with self.assertRaises(sdk.LabError):client.call('fixture',body={},idempotency_key='key',headers={})
   self.assertEqual(len(client.opener.calls),1)
  result=self.js('m.sdkOps.push({id:"fixtureLegacy",path:"fixture",method:"POST",body:{}});let calls=0;global.fetch=async()=>{calls++;return new Response("{}")};const c=new m.Client({baseUrl:"http://127.0.0.1:65530",token:"owned",workspaceId:"owned",environmentId:"local"});await c.call("fixtureLegacy",{body:{}});let denied=false;try{await c.call("fixtureLegacy",{body:{},headers:{"If-Match":"\\"1\\""}})}catch{denied=true}console.log(JSON.stringify({calls,denied}));')
  self.assertEqual(result,{'calls':1,'denied':True})
 def test_13_actual_pure_terminal_output_and_closed_run_wrappers(self):
  result=self.js('const result=m.evaluateOcpp201Terminal(null);const r=new m.Validator().validate(result,m.schemas.ocpp201TerminalResult);const extra=new m.Validator().validate({...result,authority:"forbidden"},m.schemas.ocpp201TerminalResult);console.log(JSON.stringify({valid:r.valid,errors:r.errors.map(e=>e.stack),extra:extra.valid,result}));')
  self.assertTrue(result['valid'],result['errors']);self.assertFalse(result['extra'])
  resource={'format':'local-ocpp201-run-resource@1',**CTX,'id':'run','stationId':'station','suiteRevisionId':'suite@1','createdAt':None,'startedAt':None,'finishedAt':None,'reason':None,'bindings':{'modelRevisionId':None,'targetRevisionId':None,'suiteRevisionId':'suite@1'},'result':result['result']}
  self.assertTrue(self.schema('ocpp201RunResource',resource)['valid']);self.assertFalse(self.schema('ocpp201RunResource',{**resource,'snapshot':{'authority':'forbidden'}})['valid'])
 def test_14_closed_nested_resources_and_suite_structural_contract(self):
  suite={'format':'local-ocpp201-suite@1',**CTX,'name':'Original','description':'Original fixture','fixture':{'format':'local-ocpp201-reference@1','profile':CTX['profile'],'bootResponses':[{'status':'Rejected','intervalSeconds':0}],'identities':[],'logicalEpoch':'2026-12-22T00:00:00.000Z','meterUnit':'Wh','initialEnergyWh':0},'steps':[{'id':'connect','title':'Connect','description':'Owned local connection','kind':'connect'}],'assertions':[{'id':'registration','title':'Original registration','description':'Expected no registration before boot','afterStep':0,'subject':'registration','expected':'Unknown','required':True}]}
  self.assertTrue(self.schema('ocpp201SuiteBody',suite)['valid'])
  for update in [{'value':0},{'alias':'invented'},{'rawTransactionId':'forbidden'}]:
   changed=copy.deepcopy(suite);changed['steps'][0].update(update);self.assertFalse(self.schema('ocpp201SuiteBody',changed)['valid'])
  changed=copy.deepcopy(suite);changed['fixture']['logicalEpoch']='2026-12-22T00:00:00+00:00';self.assertFalse(self.schema('ocpp201SuiteBody',changed)['valid'])
  station={'format':'local-ocpp201-station-resource@1',**CTX,'id':'station','identity':'original','revision':1,'modelRevisionId':'model@1','targetRevisionId':'target@1','createdAt':'2026-12-22T00:00:00.000Z','archivedAt':None,'source':'Simulated','physicalCapability':'Unverified','connection':{'source':'Simulated','state':'NeverConnected','observedAt':None,'qualification':'Unverified'}}
  self.assertTrue(self.schema('ocpp201StationResource',station)['valid']);station['connection']['token']='forbidden';self.assertFalse(self.schema('ocpp201StationResource',station)['valid'])
if __name__=='__main__':unittest.main()
