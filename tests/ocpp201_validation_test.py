"""Native validator policy/context checks; no transport or protocol action."""
from pathlib import Path
from copy import deepcopy
import json,os,shutil,subprocess,tempfile,unittest

ROOT=Path(__file__).resolve().parents[1]
ARTIFACTS=ROOT/'.local/ocpp201-runtime/artifacts'
NATIVE=ROOT/'.local/ocpp201-runtime/native-validator'

def original_schema(name):return json.loads((ARTIFACTS/'schemas'/name).read_text())
def minimum(node,root):
    if '$ref' in node:
        target=root
        for part in node['$ref'][2:].split('/'):target=target[part.replace('~1','/').replace('~0','~')]
        return minimum(target,root)
    if 'enum' in node:return deepcopy(node['enum'][0])
    kind=node.get('type')
    if kind=='object':return {name:minimum(node['properties'][name],root) for name in node.get('required',[])}
    if kind=='array':return [minimum(node['items'],root) for _ in range(node.get('minItems',0))]
    if kind=='string':return '2026-12-26T00:00:00Z' if node.get('format')=='date-time' else 'L'
    if kind in ['integer','number']:return node.get('minimum',0)
    if kind=='boolean':return False
    return {}

class Ocpp201ValidationPolicy(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not NATIVE.is_file() or not (ARTIFACTS/'build-manifest.json').is_file():raise RuntimeError('Build the dedicated pinned201 validator before native policy qualification.')
        parent=ROOT/'.local/ocpp201-runtime';cls.temporary=tempfile.TemporaryDirectory(prefix='policy-input-',dir=parent);cls.addClassCleanup(cls.temporary.cleanup);cls.folder=Path(cls.temporary.name)
        cls.helper=None
    @classmethod
    def prepare_helper(cls):
        if cls.helper is not None:return
        source=cls.folder/'policy-helper.ts';copy_root=cls.folder/'copied-artifacts'
        code=r'''import {readFileSync,writeFileSync} from 'node:fs';
import {Ocpp201Validation,Ocpp201ValidationFault,OCPP201_PROTOCOL,OCPP201_BASELINE} from '../../../apps/api/ocpp201_validation';
const mode=process.argv[2],root=process.argv[3];
const context={protocol:OCPP201_PROTOCOL,baselineId:OCPP201_BASELINE,schemaName:'HeartbeatRequest.json'};
const fault=(run:()=>unknown):string=>{try{run();return 'NO_FAULT';}catch(error){return error instanceof Ocpp201ValidationFault?error.code:'UNEXPECTED_FAULT';}};
try{
 const validator=new Ocpp201Validation(root);
 if(mode==='recheck'){
  if(root!==__OWNED_COPY__)throw new Error('Owned copy required.');
  const first=validator.validateSchema(context,{}),before=validator.validationCalls;
  const path=root+'/schemas/HeartbeatResponse.json',original=readFileSync(path),text=original.toString('utf8');
  let recheckCode='',blockedCode='',afterRestoreCode='';
  try{writeFileSync(path,text.slice(0,-1)+(text.endsWith(' ')?'\n':' '));recheckCode=fault(()=>validator.recheck());blockedCode=fault(()=>validator.validateSchema(context,{}));}
  finally{writeFileSync(path,original);}
  afterRestoreCode=fault(()=>validator.validateSchema(context,{}));const blockedCalls=validator.validationCalls;
  validator.recheck();const restored=validator.validateSchema(context,{});
  console.log(JSON.stringify({ok:true,first:first.valid,recheckCode,blockedCode,afterRestoreCode,before,blockedCalls,restored:restored.valid,finalCalls:validator.validationCalls,sourceVerified:validator.provenance.sourceVerified,protocolActionsEnabled:false}));
 }else if(mode==='bounds'){
  const cycle:Record<string,unknown>={};cycle.self=cycle;
  const values:[string,unknown][]=[['undefined',undefined],['function',()=>true],['nan',NaN],['infinity',Infinity],['date',new Date('2026-12-26T00:00:00Z')],['cycle',cycle]];
  const results=[];
  for(const [id,payload] of values){const before=validator.validationCalls;const code=fault(()=>validator.validateSchema(context,payload));results.push({id,code,before,after:validator.validationCalls});}
  const exact={x:'🚀'.repeat(16382)},exactBytes=Buffer.byteLength(JSON.stringify(exact),'utf8');
  const exactResult=validator.validateSchema(context,exact),afterExact=validator.validationCalls;
  const over={x:exact.x+'L'},overBytes=Buffer.byteLength(JSON.stringify(over),'utf8'),overCode=fault(()=>validator.validateSchema(context,over));
  console.log(JSON.stringify({ok:true,results,exactBytes,exactValid:exactResult.valid,exactCode:exactResult.code,afterExact,overBytes,overCode,afterOver:validator.validationCalls,protocolActionsEnabled:false}));
 }else throw new Error('Unknown owned fixture.');
}catch(error){console.log(JSON.stringify({ok:false,code:error instanceof Ocpp201ValidationFault?error.code:'HELPER_FAILED',protocolActionsEnabled:false}));process.exit(2);}
'''
        code=code.replace('__OWNED_COPY__',json.dumps(str(copy_root)))
        source.write_text(code)
        output=cls.folder/'policy-helper'
        done=subprocess.run(['python3',str(ROOT/'scripts/build_native.py'),'--source',str(source.relative_to(ROOT)),'--output',str(output.relative_to(ROOT)),'--ocpp201-private'],cwd=ROOT,capture_output=True,text=True,timeout=180)
        (cls.folder/'helper-build-driver.log').write_text(done.stdout+done.stderr)
        if done.returncode:raise RuntimeError('Owned native policy helper did not build; inspect its isolated log.')
        cls.helper=output
    def helper_result(self,mode,root):
        self.prepare_helper()
        done=subprocess.run([str(self.helper),mode,str(root)],cwd=ROOT,capture_output=True,text=True,timeout=20)
        self.assertEqual(done.returncode,0,'Owned native policy helper returned an unexpected status.');self.assertEqual(done.stderr,'')
        result=json.loads(done.stdout);self.assertTrue(result['ok']);self.assertFalse(result['protocolActionsEnabled']);return result
    def invoke(self,cases,exit_code=0):
        path=self.folder/'input.json';path.write_text(json.dumps({'cases':cases},separators=(',',':'))+'\n')
        result=subprocess.run([str(NATIVE),str(ARTIFACTS),str(path)],cwd=ROOT,capture_output=True,text=True,timeout=20)
        self.assertEqual(result.returncode,exit_code,'The dedicated native validator returned an unexpected status.');self.assertEqual(result.stderr,'')
        body=json.loads(result.stdout);self.assertFalse(body['protocolActionsEnabled'])
        if exit_code:self.assertFalse(body['validationInvoked']);self.assertEqual(body['validationCount'],0)
        return body
    def test_01_first_keyword_uses_the_selected_local_policy_and_static_text(self):
        schema=original_schema('AuthorizeRequest.json');authorize=minimum(schema,schema);authorize['idToken']['additionalInfo']=[]
        cases=[
            {'id':'required','schemaName':'HeartbeatResponse.json','instance':{}},
            {'id':'type','schemaName':'HeartbeatResponse.json','instance':{'currentTime':3}},
            {'id':'format','schemaName':'HeartbeatResponse.json','instance':{'currentTime':'not-a-time'}},
            {'id':'additional','schemaName':'HeartbeatRequest.json','instance':{'OWNED_CANARY_NOT_RETURNED':1}},
            {'id':'occurrence','schemaName':'AuthorizeRequest.json','instance':authorize},
        ]
        body=self.invoke(cases);expected=[('required','ProtocolError'),('type','TypeConstraintViolation'),('format','PropertyConstraintViolation'),('additionalProperties','ProtocolError'),('minItems','OccurrenceConstraintViolation')]
        self.assertEqual(body['validationCount'],5)
        for row,(keyword,code) in zip(body['results'],expected):
            self.assertFalse(row['valid']);self.assertEqual(row['code'],code);self.assertEqual(row['issues'][0]['keyword'],keyword)
            self.assertEqual(row['message'],'Payload does not match the selected schema.');self.assertEqual(row['phase'],'validator-only')
            self.assertEqual(set(row['issues'][0]),{'keyword','path','pathAvailable','code','message'})
        self.assertNotIn('OWNED_CANARY_NOT_RETURNED',json.dumps(body))
    def test_02_structural_overlap_does_not_override_explicit_version_context(self):
        correct=self.invoke([{'id':'overlap','schemaName':'HeartbeatRequest.json','instance':{}}]);self.assertTrue(correct['results'][0]['valid'])
        for context in [{'protocol':'OCPP 1.6J'},{'baselineId':'foreign-baseline'}]:
            with self.subTest(context=context):
                body=self.invoke([{'id':'wrong-context','schemaName':'HeartbeatRequest.json','instance':{},'context':context}],2)
                self.assertEqual(body['code'],'VALIDATION_CONTEXT_MISMATCH')
    def test_03_schema_registry_and_approved_action_registry_remain_separate(self):
        schema=original_schema('ResetRequest.json');payload=minimum(schema,schema)
        checked=self.invoke([{'id':'schema-only','schemaName':'ResetRequest.json','instance':payload}]);self.assertTrue(checked['results'][0]['valid'])
        denied=self.invoke([{'id':'not-approved','schemaName':'ResetRequest.json','instance':payload,'mode':'approvedAction'}],2);self.assertEqual(denied['code'],'ACTION_NOT_APPROVED')
        approved=self.invoke([{'id':'approved-validation-only','schemaName':'HeartbeatRequest.json','instance':{},'mode':'approvedAction'}]);self.assertTrue(approved['results'][0]['valid'])
    def test_04_schema_validity_does_not_invent_unstated_semantic_numeric_bounds(self):
        schema=original_schema('BootNotificationResponse.json');self.assertNotIn('minimum',schema['properties']['interval']);base=minimum(schema,schema)
        rows=[]
        for value in [0,-1]:
            body=deepcopy(base);body['interval']=value;rows.append({'id':'interval-'+str(value),'schemaName':'BootNotificationResponse.json','instance':body})
        result=self.invoke(rows);self.assertTrue(all(row['valid'] for row in result['results']))
    def test_05_qualification_inputs_are_closed_and_do_not_accept_caller_schemas(self):
        for extra in [{'schema':{}},{'mode':'execute'},{'context':{'scope':'unapproved'}}]:
            with self.subTest(extra=extra):
                row={'id':'closed','schemaName':'HeartbeatRequest.json','instance':{},**extra};body=self.invoke([row],2);self.assertEqual(body['code'],'QUALIFICATION_INPUT_INVALID')
    def test_06_payload_byte_and_structure_limits_refuse_before_validation(self):
        nested={};value=nested
        for _ in range(18):value['x']={};value=value['x']
        for payload,code in [({'x':'L'*65536},'PAYLOAD_FRAME_LIMIT'),(nested,'PAYLOAD_STRUCTURE_LIMIT'),({str(i):1 for i in range(4096)},'PAYLOAD_STRUCTURE_LIMIT')]:
            with self.subTest(code=code):
                body=self.invoke([{'id':'bounded','schemaName':'HeartbeatRequest.json','instance':payload}],2);self.assertEqual(body['code'],code)
    def test_07_failed_explicit_recheck_stays_closed_until_restored_successful_recheck(self):
        copy_root=self.folder/'copied-artifacts';shutil.copytree(ARTIFACTS,copy_root)
        result=self.helper_result('recheck',copy_root)
        self.assertTrue(result['first']);self.assertEqual(result['recheckCode'],'ARTIFACT_SOURCE_MISMATCH')
        self.assertEqual(result['blockedCode'],'PRIVATE_ARTIFACT_UNAVAILABLE');self.assertEqual(result['afterRestoreCode'],'PRIVATE_ARTIFACT_UNAVAILABLE')
        self.assertEqual((result['before'],result['blockedCalls'],result['finalCalls']),(1,1,2));self.assertTrue(result['restored']);self.assertTrue(result['sourceVerified'])
    def test_08_non_json_values_and_actual_utf8_limit_have_no_denied_schema_calls(self):
        result=self.helper_result('bounds',ARTIFACTS)
        self.assertEqual(len(result['results']),6)
        for row in result['results']:
            self.assertEqual(row['code'],'PAYLOAD_STRUCTURE_LIMIT' if row['id']=='cycle' else 'PAYLOAD_NOT_JSON');self.assertEqual(row['before'],row['after'])
        independent=json.dumps({'x':'🚀'*16382},ensure_ascii=False,separators=(',',':')).encode('utf8')
        self.assertEqual(len(independent),65536);self.assertEqual((result['exactBytes'],result['overBytes']),(65536,65537))
        self.assertFalse(result['exactValid']);self.assertEqual(result['exactCode'],'ProtocolError');self.assertEqual(result['overCode'],'PAYLOAD_FRAME_LIMIT')
        self.assertEqual((result['afterExact'],result['afterOver']),(1,1))

if __name__=='__main__':unittest.main(verbosity=2)
