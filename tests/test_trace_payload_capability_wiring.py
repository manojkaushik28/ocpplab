"""Execute the actual console state/mount expressions, without app bootstrap."""
from pathlib import Path
import json,subprocess,unittest
ROOT=Path(__file__).resolve().parents[1]
class TracePayloadCapabilityWiring(unittest.TestCase):
 def test_server_flag_survives_actual_state_and_mount_mapping(self):
  script=r'''
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const source=ts.createSourceFile('client.ts',fs.readFileSync('apps/console/client.ts','utf8'),ts.ScriptTarget.Latest,true);
const states=[],mounts=[];
function visit(node){
 if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isIdentifier(node.left)&&node.left.text==='state'&&ts.isObjectLiteralExpression(node.right)&&node.right.properties.some(p=>p.name?.getText(source)==='principal'))states.push(node.right);
 if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)&&node.expression.text==='mountTraceWorkspace')mounts.push(node);
 ts.forEachChild(node,visit);
}visit(source);assert.equal(states.length,1);assert.equal(mounts.length,1);assert.equal(mounts[0].arguments.length,5);
const evaluate=(node,context)=>vm.runInNewContext(ts.transpileModule('globalThis.result=('+node.getText(source)+');',{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,context);
let checks=0;
for(const flag of [true,false,undefined,'true',1]){
 const context={session:{identity:'synthetic-user',name:'Synthetic user'},environment:{role:'Operator',workspaceId:'pilot',environmentId:'local',supportsTracePayloadValidation:flag},page:{items:[],nextCursor:null},stationRecord:v=>v};
 evaluate(states[0],context);const expected=flag===true;assert.equal(context.result.supportsTracePayloadValidation,expected);
 const mounted={captured:context.result,api:'/v1/workspaces/pilot/environments/local',location:{origin:'http://127.0.0.1:61777'},URL};evaluate(mounts[0].arguments[4],mounted);
 assert.equal(mounted.result.localPayloadValidation,expected);assert.equal(mounted.result.destination,'http://127.0.0.1:61777/v1/workspaces/pilot/environments/local/trace-imports/validated');checks++;
}
console.log(JSON.stringify({checks,appBootstrap:false,HTTP:false,browser:false}));
'''
  result=subprocess.run(['node','-e',script],cwd=ROOT,capture_output=True,text=True,timeout=20)
  self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertEqual(result.stderr,'')
  self.assertEqual(json.loads(result.stdout),{'checks':5,'appBootstrap':False,'HTTP':False,'browser':False})
if __name__=='__main__':unittest.main()
