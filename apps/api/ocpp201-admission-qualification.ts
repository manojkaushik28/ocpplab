/** Original isolated admission/policy fixture; never opens a protocol socket. */
import {readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {randomUUID} from 'node:crypto';
import {ControlError} from '../../packages/contracts/local';
import {withDatabase,type Scope} from './store';
import {saveModel201,saveSuite201,type Resource201Gate} from './ocpp201_resources';
import {createRun201,ensureDispatch201,validator201Seal} from './ocpp201_admission';
import {Ocpp201Validation,Ocpp201ValidationFault} from './ocpp201_validation';
import {fencedTransaction} from './run_fence';
const port=Number(process.env.LAB_DB_PORT),directory=process.env.LAB_QUALIFICATION_DATA_DIR || '';
if(process.env.LAB_MODE!=='local' || process.env.LAB_AUTH_MODE!=='development' || process.env.LAB_DB_NAME!=='ev_charging_lab_test' || !Number.isInteger(port) || port<1024 || port>65535 || port===55439 || !resolve(directory).startsWith(resolve('.local/qualification')+sep) || !directory.endsWith('/workspace/.local/postgres'))throw new Error('Owned admission fixture required.');
function check(value:unknown):asserts value{if(!value)throw new ControlError(400,'ADMISSION_FIXTURE_INPUT','Use the bounded owned fixture.');}
async function main():Promise<void>{
 let completed=0,gateCalls=0;const results:unknown[]=[];
 try{
  const path=resolve(process.argv[2]);check(path.startsWith(resolve('.local/dev045-admission')+sep));const bytes=readFileSync(path);check(bytes.length<=262144);
  const input=JSON.parse(bytes.toString('utf8'));check(input && typeof input.workspaceId==='string' && /^[A-Za-z0-9-]{1,64}$/.test(input.workspaceId) && Array.isArray(input.operations) && input.operations.length>0 && input.operations.length<=32);
  const principal=input.principal==='viewer'?'viewer':'engineer';const scope:Scope={workspaceId:input.workspaceId,environmentId:'local',principal,role:input.staleRole || (principal==='viewer'?'Viewer':'Operator'),authority:input.authority || undefined};
  const validation=new Ocpp201Validation('.local/ocpp201-runtime/artifacts');
  const gate:Resource201Gate=async(client,current,operation)=>{
   gateCalls++;if(gateCalls===input.denyAt)throw new ControlError(403,'ADMISSION_GATE_REVOKED','Owned fixture gate revoked.');
   const row=(await client.query(`SELECT allowed FROM evlab.admission201_fixture_gates WHERE workspace_id=$1 AND identity=$2 AND operation=$3 FOR SHARE`,[current.workspaceId,current.principal,operation])).rows[0];
   if(row?.allowed!==true || current.workspaceId!==scope.workspaceId || current.environmentId!==scope.environmentId || current.principal!==scope.principal)throw new ControlError(403,'ADMISSION_GATE_REVOKED','Owned fixture gate unavailable.');
   if(current.authority?.startsWith('credential:')){
    const parts=current.authority.split(':');const grant=(await client.query(`SELECT 1 FROM evlab.developer_credentials WHERE id=$1 AND generation=$2 AND owner_id=$3 AND workspace_id=$4 AND environment_id=$5 AND revoked_at IS NULL AND expires_at>clock_timestamp() AND scopes ? 'write' AND allowed_operations ? $6 FOR SHARE`,[parts[1],Number(parts[2]),current.principal,current.workspaceId,current.environmentId,operation])).rows.length;
    if(!grant)throw new ControlError(403,'ADMISSION_GRANT_REVOKED','Current owned operation grant unavailable.');
   }
  };
  await withDatabase(async client=>{
   check((await client.query('SHOW data_directory')).rows[0].data_directory===directory);
   for(const operation of input.operations){
    let result:any;
    if(operation.kind==='prepare'){
     const model=await saveModel201(client,scope,operation.model,randomUUID(),'owned-prepare',gate),suite=await saveSuite201(client,scope,operation.suite,randomUUID(),'owned-prepare',gate);
     const stationId=randomUUID();await client.query(`INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id) VALUES($1,$2,$3,$4,$5,'ocpp201-internal@1')`,[scope.workspaceId,scope.environmentId,stationId,'ADM-'+stationId.slice(0,12),model.revisionId]);
     result={stationId,modelRevisionId:model.revisionId,suiteRevisionId:suite.revisionId};
    }else if(operation.kind==='admit')result=await createRun201(client,scope,operation.value,String(operation.key),'owned-admission',validation,gate);
    else if(operation.kind==='dispatch'){
     const args:[string,string,string,string]=[scope.workspaceId,scope.environmentId,operation.runId,operation.fence];
     await fencedTransaction(client,args,()=>ensureDispatch201(client,args,principal,gate));
     result={currentResourcePolicyPassed:true,requiresOwnedExecutionValidatorAndPrivateSource:true,protocolEffects:false};
    }else if(operation.kind==='validator-seal')result=validator201Seal(validation);
    else throw new ControlError(400,'ADMISSION_FIXTURE_INPUT','Unknown original fixture operation.');
    results.push(result);completed++;
   }
  });
  console.log(JSON.stringify({ok:true,completed,gateCalls,results,nativePostgres:true,apiActivated:false,protocolExecution:false,dispatchComponentRequiresOwnedExecution:true}));
 }catch(error){console.log(JSON.stringify({ok:false,completed,gateCalls,code:error instanceof ControlError || error instanceof Ocpp201ValidationFault?error.code:'ADMISSION_FIXTURE_FAILED',nativePostgres:true,apiActivated:false,protocolExecution:false,dispatchComponentRequiresOwnedExecution:true}));process.exitCode=2;}
}
main();
