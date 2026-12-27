"""Finite visual/file workflow equivalence and stale-parent admission against native services."""
import base64,copy,json,subprocess,sys,time,unittest,uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
class WorkflowAuthoring(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer',key=None):
  actual,_,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def body(self):
  steps=[{'kind':'connect'},{'kind':'heartbeat'},{'kind':'assert','assertion':{'type':'schema','step':2,'equals':True}},{'kind':'authorize'},{'kind':'local-start'},{'kind':'meter','value':123},{'kind':'local-stop'}]
  types=['call','call','expect','call','call','call','call'];nodes=[{'id':'begin','type':'start'}]+[{'id':'s'+str(i+1),'type':kind,'step':i+1} for i,kind in enumerate(types)]+[{'id':'finish','type':'end'}]
  return {'name':'Owned graph workflow','formatRevision':'local-suite@3','steps':steps,'tags':['regression','local'],'templateId':'charging@1','workflow':{'revision':'local-workflow@1','nodes':nodes,'edges':[{'from':a['id'],'to':b['id']} for a,b in zip(nodes,nodes[1:])]}}
 def save(self,body=None):return self.call('POST',self.base+'/suites',body or self.body(),201)
 def count(self,table):return int(self.lab.sql('SELECT count(*) FROM evlab.'+table+';'))
 def finish(self,run):
  end=time.monotonic()+12
  while time.monotonic()<end:
   value=self.call('GET',self.base+'/runs/'+run['id'])
   if value['state'] not in ('Queued','Running'):return value
   time.sleep(.03)
  self.fail('Owned workflow run did not terminate.')
 def run_suite(self,suite):
  station=self.call('POST',self.base+'/stations',{'identity':'GRAPH-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
  run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':42},202);return self.finish(run)
 def test_01_reordered_graph_arrays_normalize_to_one_semantic_file_and_replay(self):
  body=self.body();key=uuid.uuid4().hex;first=self.call('POST',self.base+'/suites',body,201,key=key)
  body['workflow']['nodes'].reverse();body['workflow']['edges'].reverse();body['tags'].reverse();second=self.call('POST',self.base+'/suites',body,201,key=key)
  self.assertEqual(first,second);self.assertEqual(first['definition']['tags'],['local','regression']);self.assertEqual(self.call('GET',self.base+'/suites/'+first['revisionId'])['definition'],first['definition'])
 def test_02_graph_file_and_plain_typed_suite_execute_same_immutable_semantics(self):
  graph=self.save();typed=self.body()
  for key in ['workflow','tags','templateId']:typed.pop(key)
  typed['formatRevision']='local-suite@2';plain=self.save(typed);one=self.run_suite(graph);two=self.run_suite(plain)
  self.assertEqual((one['state'],one['cleanup'],one['gate']),('Passed','Complete','Passed'));self.assertEqual((two['state'],two['gate']),('Passed','Passed'))
  self.assertEqual(one['snapshot']['suiteExecution']['definition'],two['snapshot']['suiteExecution']['definition']);self.assertEqual([(c['title'],c['passed']) for c in one['checks']],[(c['title'],c['passed']) for c in two['checks']]);self.assertEqual(one['snapshot']['suite']['definition']['workflow'],graph['definition']['workflow'])
  report=self.call('GET',self.base+'/runs/'+one['id']+'/report?format=json',identity='admin');self.assertEqual(report['run']['snapshot']['suite']['definition']['workflow'],graph['definition']['workflow'])
 def test_03_malformed_disconnected_cyclic_branching_and_ambiguous_graphs_have_no_effect(self):
  mutations=[lambda g:g['nodes'].append({'id':'orphan','type':'call','step':1}),lambda g:g['edges'].pop(),lambda g:g['edges'].__setitem__(1,{'from':'s1','to':'begin'}),lambda g:g['edges'].__setitem__(1,{'from':'begin','to':'s2'}),lambda g:g['edges'].__setitem__(1,{'from':'s1','to':'unknown'}),lambda g:g['nodes'][1].update(type='delay'),lambda g:g['nodes'][1].update(step=2),lambda g:g['nodes'][1].update(id='begin'),lambda g:g.update(revision='unreleased@9'),lambda g:g.update(script='unsafe')]
  before={t:self.count(t) for t in ['suites','runs','audit','frames']}
  for mutate in mutations:
   body=self.body();mutate(body['workflow']);error=self.call('POST',self.base+'/suites',body,400)['error'];self.assertTrue(any(field=='workflow' or field.startswith('workflow.') for field in error['fieldErrors']))
  self.assertEqual(before,{t:self.count(t) for t in before})
 def test_04_format_tags_templates_and_unknown_fields_are_bounded(self):
  invalid=[]
  for tags in [['same','same'],['x'*33],['white space'],['t'+str(i) for i in range(9)]]:
   body=self.body();body['tags']=tags;invalid.append(body)
  for change in [{'formatRevision':'local-suite@2'},{'templateId':'foreign@1'},{'script':'eval'},{'workflow':None}]:invalid.append({**self.body(),**change})
  for body in invalid:self.call('POST',self.base+'/suites/validate',body,400)
  before=self.count('suites');self.call('POST',self.base+'/suites/validate',self.body(),identity='viewer');self.assertEqual(self.count('suites'),before)
 def test_05_stale_parent_does_not_publish_and_original_key_replays_after_later_save(self):
  first=self.save();key=uuid.uuid4().hex;path=self.base+'/suites/'+first['revisionId']+'/revisions';body={**self.body(),'name':'Owned second'};second=self.call('POST',path,body,201,key=key)
  third=self.call('POST',self.base+'/suites/'+second['revisionId']+'/revisions',{**body,'name':'Owned third'},201);before=self.count('suites');audit=self.count('audit');error=self.call('POST',path,{**body,'name':'Owned stale draft'},409)['error'];self.assertEqual(error['code'],'REVISION_CONFLICT');self.assertIn(third['revisionId'],error['fieldErrors']['parentRevisionId']);self.assertEqual(self.count('suites'),before);self.assertEqual(self.count('audit'),audit)
  self.assertEqual(self.call('POST',path,body,201,key=key),second);self.assertEqual(self.call('GET',self.base+'/suites/'+first['revisionId'])['definition'],first['definition'])
 def test_06_two_editors_race_exactly_one_new_parent_revision(self):
  suite=self.save();path=self.base+'/suites/'+suite['revisionId']+'/revisions';before=self.count('suites')
  def save(index):return self.lab.request('POST',path,{**self.body(),'name':'Owned editor '+str(index)},key=uuid.uuid4().hex)
  with ThreadPoolExecutor(max_workers=2) as pool:replies=list(pool.map(save,[1,2]))
  self.assertEqual(sorted(status for status,_,_ in replies),[201,409]);self.assertEqual(self.count('suites'),before+1);self.assertEqual(next(value['error']['code'] for status,_,value in replies if status==409),'REVISION_CONFLICT')
 def test_07_scope_role_and_unpublished_graph_run_are_denied(self):
  self.call('POST',self.base+'/suites',self.body(),403,identity='viewer');self.call('POST','/v1/workspaces/foreign/environments/local/suites',self.body(),404)
  station=self.call('POST',self.base+'/stations',{'identity':'DRAFT-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201);before=self.count('runs')
  self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':'unpublished@1','seed':1},404);self.assertEqual(self.count('runs'),before)
 def test_08_cli_validates_same_graph_without_publishing(self):
  path=self.lab.output/'owned-graph.json';path.write_text(json.dumps({"body":self.body()}));before=self.count('suites');expected=self.call('POST',self.base+'/suites/validate',self.body())
  r=subprocess.run([str(ROOT/'.local/native/lab'),'call','--port',str(self.lab.port),'--workspace','pilot','--environment','local','--as','viewer','--operation','suites.validate','--file',str(path)],cwd=ROOT,capture_output=True,text=True,timeout=15);self.assertEqual(r.returncode,0,r.stderr);self.assertEqual(json.loads(r.stdout),expected);self.assertEqual(self.count('suites'),before)
 def test_09_each_original_shared_template_executes_a_complete_passing_gate(self):
  url='data:text/javascript;base64,'+base64.b64encode((ROOT/'.local/browser/packages/contracts/workflow.js').read_bytes()).decode();script='import * as w from '+json.dumps(url)+';console.log(JSON.stringify(w.WORKFLOW_TEMPLATES.map(t=>w.workflowTemplate(t.id))));'
  result=subprocess.run(['node','--input-type=module','-e',script],capture_output=True,text=True,timeout=10,cwd=ROOT);self.assertEqual(result.returncode,0,'Shared original template extraction failed.');templates=json.loads(result.stdout);self.assertEqual(len(templates),3)
  for body in templates:
   with self.subTest(template=body['templateId']):
    saved=self.save(body);run=self.run_suite(saved);self.assertEqual((run['state'],run['cleanup'],run['gate']),('Passed','Complete','Passed'));self.assertEqual(run['snapshot']['suite']['definition']['templateId'],body['templateId'])
 def test_10_tampered_queued_graph_is_rejected_before_any_protocol_frame(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api()
  try:
   suite=self.save();station=self.call('POST',self.base+'/stations',{'identity':'SEAL-'+uuid.uuid4().hex[:12],'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201);run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':42},202)
   self.lab.sql("UPDATE evlab.runs SET snapshot=jsonb_set(snapshot,'{suite,definition,workflow,nodes,1,step}','2') WHERE id='"+run['id']+"';")
   self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api();result=self.finish(run);self.assertEqual((result['state'],result['gate']),('InfrastructureError','Blocked'));self.assertEqual(self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items'],[])
  finally:self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
if __name__=='__main__':unittest.main(verbosity=2)
