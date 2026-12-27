/** Original native/PG resource-store fixture; no HTTP activation or sockets. */
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {ControlError} from '../../packages/contracts/local';
import {model201Input,suite201Input,fixture201Input,run201Input} from '../../packages/contracts/ocpp201_resources';
import {withDatabase,type Scope} from './store';
import {models201,suites201,targets201,loadModel201,loadSuite201,loadTarget201,saveModel201,saveSuite201,canonical201,type Resource201Gate} from './ocpp201_resources';
const directory=process.env.LAB_QUALIFICATION_DATA_DIR || '',port=Number(process.env.LAB_DB_PORT);
if(process.env.LAB_MODE!=='local' || process.env.LAB_AUTH_MODE!=='development' || process.env.LAB_DB_NAME!=='ev_charging_lab_test' ||
 !Number.isInteger(port) || port<1024 || port>65535 || port===55439 || !resolve(directory).startsWith(resolve('.local/qualification')+sep) || !directory.endsWith('/workspace/.local/postgres'))throw new Error('Owned resource fixture required.');
function check(value:unknown):asserts value{if(!value)throw new ControlError(400,'RESOURCE_FIXTURE_INPUT','Use the bounded owned fixture.');}
async function main():Promise<void>{
 let completed=0,gateCalls=0;const results:unknown[]=[];
 try{
  const file=resolve(process.argv[2]);check(file.startsWith(resolve('.local/dev045-resources201')+sep));const bytes=readFileSync(file);check(bytes.length<=262144);
  const input=JSON.parse(bytes.toString('utf8'));check(input && typeof input==='object' && Array.isArray(input.operations) && input.operations.length>0 && input.operations.length<=32 && typeof input.workspaceId==='string' && /^[A-Za-z0-9-]{1,64}$/.test(input.workspaceId));
  const principal=input.principal==='viewer'?'viewer':'engineer';
  const scope:Scope={workspaceId:input.workspaceId,environmentId:'local',principal,role:input.staleRole || (principal==='viewer'?'Viewer':'Operator')};
  const gate:Resource201Gate=async(client,current,operation)=>{
   gateCalls++;
   if(input.denyAt===gateCalls)throw new ControlError(403,'RESOURCE_GATE_REVOKED','Owned operation gate revoked.');
   const row=(await client.query(`SELECT allowed FROM evlab.resource201_fixture_gates WHERE workspace_id=$1 AND identity=$2 AND operation=$3 FOR SHARE`,[current.workspaceId,current.principal,operation])).rows[0];
   if(!row || row.allowed!==true || current.workspaceId!==scope.workspaceId || current.environmentId!==scope.environmentId || current.principal!==scope.principal)throw new ControlError(403,'RESOURCE_GATE_REVOKED','Owned operation gate unavailable.');
  };
  await withDatabase(async client=>{
   check((await client.query('SHOW data_directory')).rows[0].data_directory===directory);
   for(const operation of input.operations){
    check(operation && typeof operation==='object' && typeof operation.kind==='string');let result:unknown;
    if(operation.kind==='model-create' || operation.kind==='model-revise')result=await saveModel201(client,scope,operation.value,String(operation.key),'owned-request',gate,operation.parent);
    else if(operation.kind==='suite-create' || operation.kind==='suite-revise')result=await saveSuite201(client,scope,operation.value,String(operation.key),'owned-request',gate,operation.parent);
    else if(operation.kind==='model-list' || operation.kind==='model-get')result=await models201(client,scope,gate,operation.id);
    else if(operation.kind==='suite-list' || operation.kind==='suite-get')result=await suites201(client,scope,gate,operation.id);
    else if(operation.kind==='target-list')result=await targets201(client,scope,gate);
    else if(operation.kind==='target-load'){
     await client.query('BEGIN');try{result=await loadTarget201(client,scope,operation.id);await client.query('COMMIT');}catch(error){await client.query('ROLLBACK');throw error;}
    }else if(operation.kind==='neutral-load'){
     await client.query('BEGIN');try{
      const before=(await client.query('SELECT txid_current()::text AS id')).rows[0].id;
      const item=operation.family==='model'?await loadModel201(client,scope,operation.id):await loadSuite201(client,scope,operation.id);
      const after=(await client.query('SELECT txid_current()::text AS id')).rows[0].id;check(before===after);result={sameTransaction:true,item};await client.query('ROLLBACK');
     }catch(error){await client.query('ROLLBACK');throw error;}
    }else if(operation.kind==='model-validate')result=model201Input(operation.value);
    else if(operation.kind==='suite-validate')result=suite201Input(operation.value);
    else if(operation.kind==='fixture-validate')result=fixture201Input(operation.value);
    else if(operation.kind==='run-validate')result=run201Input(operation.value);
    else if(operation.kind==='canonical')result=canonical201(operation.value);
    else throw new ControlError(400,'RESOURCE_FIXTURE_INPUT','Unknown original fixture operation.');
    results.push(result);completed++;
   }
  });
  console.log(JSON.stringify({ok:true,completed,gateCalls,results,nativePostgres:true,apiActivated:false,protocolExecution:false}));
 }catch(error){console.log(JSON.stringify({ok:false,completed,gateCalls,code:error instanceof ControlError?error.code:'RESOURCE_FIXTURE_FAILED',nativePostgres:true,apiActivated:false,protocolExecution:false}));process.exitCode=2;}
}
main();
