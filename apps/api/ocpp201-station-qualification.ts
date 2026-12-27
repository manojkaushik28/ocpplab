/** Original actual native/PG station-store fixture. No HTTP or socket activation. */
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {ControlError} from '../../packages/contracts/local';
import {withDatabase,type Scope} from './store';
import {write} from './run_store';
import {saveModel201,saveSuite201,type Resource201Gate} from './ocpp201_resources';
import {stations201,createStation201,rebindStation201,archiveStation201,loadStation201} from './ocpp201_stations';

const port=Number(process.env.LAB_DB_PORT),directory=process.env.LAB_QUALIFICATION_DATA_DIR??'';
if(process.env.LAB_MODE!=='local'||process.env.LAB_AUTH_MODE!=='development'||process.env.LAB_DB_NAME!=='ev_charging_lab_test'||!Number.isInteger(port)||port<1024||port>65535||port===55439||!resolve(directory).startsWith(resolve('.local/qualification')+sep)||!directory.endsWith('/workspace/.local/postgres'))throw new Error('Explicit owned station qualification database required.');
function check(value:unknown):asserts value{if(!value)throw new ControlError(400,'STATION_FIXTURE_INPUT','Use the bounded owned station fixture.');}
function object(value:any):boolean{return value!==null&&typeof value==='object'&&!Array.isArray(value);}
async function main(){
 let completed=0,gateCalls=0;
 try{
  const file=resolve(process.argv[2]);check(file.startsWith(resolve('.local/dev045-station-store')+sep));const bytes=readFileSync(file);check(bytes.length<=262144);
  const input=JSON.parse(bytes.toString('utf8'));check(object(input)&&Object.keys(input).every(k=>['workspaceId','environmentId','principal','staleRole','denyAt','operations'].includes(k))&&typeof input.workspaceId==='string'&&/^[A-Za-z0-9-]{1,64}$/.test(input.workspaceId)&&Array.isArray(input.operations)&&input.operations.length>0&&input.operations.length<=32);
  const principal=input.principal??'engineer',environment=input.environmentId??'local';check(['engineer','viewer'].includes(principal)&&typeof environment==='string'&&/^[A-Za-z0-9-]{1,64}$/.test(environment)&&(!input.staleRole||['Viewer','Operator','Administrator'].includes(input.staleRole))&&(input.denyAt===undefined||Number.isSafeInteger(input.denyAt)&&input.denyAt>=1&&input.denyAt<=200));
  const scope:Scope={workspaceId:input.workspaceId,environmentId:environment,principal,role:input.staleRole??(principal==='viewer'?'Viewer':'Operator')};
  const gate:Resource201Gate=async(client,current,operation)=>{
   gateCalls++;if(gateCalls===input.denyAt)throw new ControlError(403,'STATION_GATE_REVOKED','Current owned station operation gate denied.');
   const row=(await client.query('SELECT allowed FROM evlab.station201_fixture_gates WHERE workspace_id=$1 AND identity=$2 AND operation=$3 FOR SHARE',[current.workspaceId,current.principal,operation])).rows[0];
   if(!row||row.allowed!==true||current.workspaceId!==scope.workspaceId||current.environmentId!==scope.environmentId||current.principal!==scope.principal)throw new ControlError(403,'STATION_GATE_REVOKED','Current owned station operation gate unavailable.');
  };
  const results:unknown[]=[];
  await withDatabase(async client=>{
   check((await client.query('SHOW data_directory')).rows[0].data_directory===directory);
   for(const op of input.operations){
    check(object(op)&&Object.keys(op).every(k=>['kind','value','id','revision','key','includeArchived'].includes(k))&&typeof op.kind==='string');let result:unknown;
    if(['model-create','suite-create','create','rebind','archive'].includes(op.kind))check(typeof op.key==='string');
    if(op.kind==='model-create')result=await saveModel201(client,scope,op.value,op.key,'owned-station-request',gate);
    else if(op.kind==='suite-create')result=await saveSuite201(client,scope,op.value,op.key,'owned-station-request',gate);
    else if(op.kind==='create')result=await createStation201(client,scope,op.value,op.key,'owned-station-request',gate);
    else if(op.kind==='list')result=await stations201(client,scope,gate);
    else if(op.kind==='get'){check(typeof op.id==='string');result=await stations201(client,scope,gate,op.id);}
    else if(op.kind==='rebind')result=await rebindStation201(client,scope,op.id,op.revision,op.value,op.key,'owned-station-request',gate);
    else if(op.kind==='archive')result=await archiveStation201(client,scope,op.id,op.revision,op.key,'owned-station-request',gate);
    else if(op.kind==='neutral-load')result=await write(client,scope,async current=>{
     await gate(client,current,'stations201.get');const before=(await client.query('SELECT txid_current()::text AS id')).rows[0].id;
     const item=await loadStation201(client,current,op.id,op.includeArchived??false),after=(await client.query('SELECT txid_current()::text AS id')).rows[0].id;check(before===after);await gate(client,current,'stations201.get');return {item,sameTransaction:true};
    });
    else throw new ControlError(400,'STATION_FIXTURE_INPUT','Unknown original station fixture operation.');
    results.push(result);completed++;
   }
  });
  console.log(JSON.stringify({ok:true,completed,gateCalls,results,nativePostgres:true,apiActivated:false,protocolExecution:false}));
 }catch(error){console.log(JSON.stringify({ok:false,completed,gateCalls,code:error instanceof ControlError?error.code:'STATION_FIXTURE_FAILED',nativePostgres:true,apiActivated:false,protocolExecution:false}));process.exitCode=2;}
}
main();
