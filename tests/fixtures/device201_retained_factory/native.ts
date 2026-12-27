/** Native construction/denial probe only. No PostgreSQL, IAM, socket or activation. */
import {realpathSync} from 'node:fs';
import {createRetainedDeviceRuntime} from '../../../apps/api/device201/retained-runtime';
import {Ocpp201Validation} from '../../../apps/api/ocpp201_validation';
import {Device201Validation} from '../../../apps/api/device201/profile';
import {LiveClock} from '../../../apps/api/device201/runtime-primitives';
import {DeviceFault} from '../../../apps/api/device201/types';
function need(value:unknown){if(!value)throw new DeviceFault('NATIVE_FACTORY_PROBE_FAILED');}
async function main(){
 const args=process.argv.slice(2);if(args.length!==2||args[0]!=='--owned-construction-probe')throw new DeviceFault('OWNED_FIXTURE_REQUIRED');
 const root=realpathSync(args[1]);if(root!==realpathSync(process.cwd()))throw new DeviceFault('OWNED_ROOT_REQUIRED');
 const selected=new Device201Validation(new Ocpp201Validation(root+'/.local/ocpp201-runtime/artifacts'),root,root+'/docs/standards/ocpp201-device-action-selection.json');let calls=0;
 const database=async<T>(_body:unknown):Promise<T>=>{calls++;throw new DeviceFault('PROBE_DATABASE_FORBIDDEN');};
 const options={database,input:{context:{workspaceId:'native-factory',environmentId:'local',runId:'not-admitted',stationId:'not-enrolled'},executionFence:'not-admitted',sourceFingerprint:'0'.repeat(64)},validation:selected,clock:new LiveClock('2026-12-26T00:00:00.000Z')};
 const actor=createRetainedDeviceRuntime(options);need(actor.snapshot().status.state==='NotStarted'&&actor.snapshot().status.wireEpoch===0&&actor.snapshot().captures===0&&calls===0);
 let denied:string|null=null;try{await actor.start();}catch(error){denied=(error as any)?.code??'UNKNOWN';}
 need(denied==='DEVICE_OPERATION_NOT_RELEASED'&&calls===0&&actor.snapshot().status.state==='Blocked'&&actor.snapshot().captures===0&&actor.snapshot().status.wireEpoch===0);
 let retryDenied=false;try{await actor.start();}catch{retryDenied=true;}need(retryDenied&&calls===0);await actor.close();
 let clockDenied=false;try{createRetainedDeviceRuntime({...options,clock:{start(){}} as any});}catch(error){clockDenied=(error as any)?.code==='MANDATORY_RETAINED_RUNTIME_COMPOSITION';}need(clockDenied&&calls===0);
 console.log(JSON.stringify({format:'local-device201-native-factory-construction@1',ok:true,checks:4,databaseCalls:calls,socketEpoch:0,captures:0,denial:denied,selectedPrivateValidator:true,normalActivated:false,scope:'Native construction and compiled-catalog denial only; no retained protocol execution'}));
}
void main().catch(error=>{console.log(JSON.stringify({ok:false,code:(error as any)?.code??'NATIVE_FACTORY_UNAVAILABLE',databaseActivated:false}));process.exitCode=2;});
