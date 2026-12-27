"""Shared visual-edit reference identity, original templates and safe graph exchange."""
import base64,json,subprocess,sys,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class WorkflowContract(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.cache=ROOT/'.local/dev042/workflow-contract';cls.cache.mkdir(parents=True,exist_ok=True)
  subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'--target','ES2022','--module','ES2022','--moduleResolution','Bundler','--strict','--skipLibCheck','--outDir',str(cls.cache),str(ROOT/'packages/contracts/workflow.ts')],cwd=ROOT,check=True,capture_output=True)
  cls.url='data:text/javascript;base64,'+base64.b64encode((cls.cache/'workflow.js').read_bytes()).decode()
 def evaluate(self,code):
  r=subprocess.run(['node','--input-type=module','-e','import * as w from '+json.dumps(self.url)+';\n'+code],capture_output=True,text=True,cwd=ROOT,timeout=15);self.assertEqual(r.returncode,0,r.stderr);return json.loads(r.stdout)
 def test_move_references_original_action_and_preserves_node_ids(self):
  result=self.evaluate("const d=w.workflowDefinition({name:'Owned',steps:[{kind:'connect'},{kind:'heartbeat'},{kind:'wait',value:0},{kind:'assert',assertion:{type:'schema',step:2,equals:true}}]});const m=w.editWorkflowSteps(d,[0,2,1,3]);console.log(JSON.stringify({step:m.steps[3].assertion.step,ids:m.workflow.nodes.map(n=>n.id),source:d.steps[3].assertion.step}));")
  self.assertEqual(result,{'step':3,'ids':['workflow_start','node_1','node_3','node_2','node_4','workflow_end'],'source':2})
 def test_remove_reference_or_move_before_original_action_is_blocked(self):
  result=self.evaluate("const d=w.workflowDefinition({name:'Owned',steps:[{kind:'connect'},{kind:'heartbeat'},{kind:'assert',assertion:{type:'schema',step:2,equals:true}}]});const results=[];for(const order of [[0,2],[0,2,1]]){try{w.editWorkflowSteps(d,order);results.push(false);}catch(e){results.push(e instanceof w.WorkflowError);}}console.log(JSON.stringify(results));")
  self.assertEqual(result,[True,True])
 def test_custom_start_end_ids_survive_reorder_and_array_roundtrip(self):
  result=self.evaluate("const d=w.workflowDefinition({name:'Owned',steps:[{kind:'connect'},{kind:'heartbeat'},{kind:'wait',value:1}]});for(const n of d.workflow.nodes){if(n.id==='workflow_start')n.id='customStart';if(n.id==='workflow_end')n.id='customEnd';}for(const e of d.workflow.edges){if(e.from==='workflow_start')e.from='customStart';if(e.to==='workflow_end')e.to='customEnd';}d.workflow.nodes.reverse();d.workflow.edges.reverse();const m=w.editWorkflowSteps(d,[0,2,1]);console.log(JSON.stringify([m.workflow.nodes[0].id,m.workflow.nodes.at(-1).id,m.workflow.nodes[2].id]));")
  self.assertEqual(result,['customStart','customEnd','node_3'])
 def test_all_templates_are_original_bounded_roundtrip_and_unknown_fails(self):
  result=self.evaluate("const values=w.WORKFLOW_TEMPLATES.map(t=>{const d=w.workflowTemplate(t.id),copy=JSON.parse(JSON.stringify(d));return {id:t.id,count:d.steps.length,graph:JSON.stringify(w.workflowInput(copy.workflow,copy.steps))===JSON.stringify(d.workflow),format:d.formatRevision,tags:d.tags};});let blocked=false;try{w.workflowTemplate('foreign@1');}catch{blocked=true;}console.log(JSON.stringify({values,blocked}));")
  self.assertTrue(result['blocked']);self.assertEqual(len(result['values']),3)
  for row in result['values']:self.assertTrue(row['graph']);self.assertLessEqual(row['count'],32);self.assertEqual(row['format'],'local-suite@3');self.assertEqual(row['tags'],['original','local'])
 def test_json_parse_location_is_bounded_and_unknown_graph_fields_refused(self):
  result=self.evaluate("const text='{\\n  \"name\": bad}';let message='';try{JSON.parse(text);}catch(e){message=w.workflowJsonDiagnostic(text,e);}const d=w.workflowTemplate('registration@1');d.workflow.code='external';let blocked=false;try{w.workflowInput(d.workflow,d.steps);}catch{blocked=true;}console.log(JSON.stringify({message,blocked}));")
  self.assertTrue(result['blocked']);self.assertIn('line 2',result['message']);self.assertIn('column',result['message'])
if __name__=='__main__':unittest.main()
