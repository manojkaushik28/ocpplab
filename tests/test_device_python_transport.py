"""Mocked-opener exact UTF8 boundary, no API/credentials/current grant proof."""
import copy,importlib.util,json,subprocess,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def encoded(value):return json.dumps(value,ensure_ascii=False,separators=(',',':')).encode('utf8')
def plan_at_limit():
 cases=[]
 for ordinal in range(32):
  key='Case'+str(ordinal);cases.append({'key':key,'action':{'kind':'Command','request':{'title':'Set indicator','description':'','command':{'kind':'WriteSettings','items':[{'setting':'IndicatorEnabled','value':True}]}}},'comparisons':[{'key':'Configured','title':'Configured value','description':'','at':{'kind':'AfterCase','caseKey':key},'predicate':{'kind':'ConfiguredSetting','setting':'IndicatorEnabled','expected':True}},{'key':'Delivery','title':'Delivery','description':'','at':{'kind':'AfterCase','caseKey':key},'predicate':{'kind':'Delivery','expected':'Acknowledged'}}]})
 plan={'format':'local-device201-comparison-plan@1','profile':'local-ocpp201-device-controls@1','title':'UTF8 boundary input','description':'','cases':cases}
 for case in cases:
  for comparison in case['comparisons']:
   remaining=65536-len(encoded(plan));comparison['description']='é'*min(500,remaining//2)
   if len(encoded(plan))==65535:comparison['description']+='x'
   if len(encoded(plan))==65536:return plan,comparison
 raise AssertionError('Independent plan construction did not reach exact boundary')
class Response:
 status=200
 def read(self,count):return b'{}'
 def __enter__(self):return self
 def __exit__(self,*args):pass
class DevicePythonTransport(unittest.TestCase):
 def test_actual_valid_plan_and_compact_utf8_wire_ceiling(self):
  spec=importlib.util.spec_from_file_location('controlled_device_sdk',ROOT/'packages/clients/python/evcharginglab/__init__.py',submodule_search_locations=[str(ROOT/'packages/clients/python/evcharginglab')]);sdk=importlib.util.module_from_spec(spec);sys.modules[spec.name]=sdk;spec.loader.exec_module(sdk)
  plan,last=plan_at_limit();self.assertEqual(len(encoded(plan)),65536)
  with tempfile.TemporaryDirectory(prefix='evlab-python-plan-')as own:
   directory=Path(own);entry=directory/'check.ts';entry.write_text("import {readFileSync} from 'node:fs';import {parsePlan} from "+json.dumps(str(ROOT/'apps/api/device201/results/plan'))+";parsePlan(JSON.parse(readFileSync(process.argv[2],'utf8')));process.stdout.write('VALID_PLAN');")
   file=directory/'plan.json';file.write_bytes(encoded(plan));bundle=directory/'check.cjs';build=subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(entry),'--bundle','--platform=node','--format=cjs','--outfile='+str(bundle),'--log-level=silent'],cwd=ROOT,capture_output=True,text=True,timeout=20);self.assertEqual(build.returncode,0,build.stderr);run=subprocess.run(['node',str(bundle),str(file)],capture_output=True,text=True,timeout=10);self.assertEqual((run.returncode,run.stdout,run.stderr),(0,'VALID_PLAN',''))
  observed=[]
  class Opener:
   def open(self,request,timeout):observed.append((request.data,timeout,request.get_method()));return Response()
  client=sdk.Client(base_url='http://127.0.0.1:61234',token='controlled-fixture-token',workspace_id='w',environment_id='e');client.opener=Opener();client.call('devicePlans201.create',body=plan,idempotency_key='same-original');self.assertEqual(observed,[(encoded(plan),10,'POST')]);self.assertEqual(len(observed[0][0]),65536);self.assertIn('é'.encode(),observed[0][0]);self.assertNotIn(b'\\u00e9',observed[0][0]);last['description']+='x'
  with self.assertRaises(sdk.LabError)as failed:client.call('devicePlans201.create',body=plan,idempotency_key='same-original')
  self.assertEqual(failed.exception.code,'VALIDATION_FAILED');self.assertEqual(len(observed),1)
if __name__=='__main__':unittest.main(verbosity=2)
