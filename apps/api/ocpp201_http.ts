/** Original version-specific HTTP composition; the caller owns request parsing. */
import type {Client} from 'pg';
import {ControlError} from '../../packages/contracts/local';
import type {Operation} from '../../packages/contracts/catalog';
import {OCPP201_INTERNAL_PROTOCOL as PROTOCOL,OCPP201_INTERNAL_BASELINE as BASELINE,OCPP201_INTERNAL_PROFILE as PROFILE} from '../../packages/contracts/ocpp201_runtime';
import type {Scope} from './store';
import {models201,suites201,targets201,saveModel201,saveSuite201} from './ocpp201_resources';
import {stations201,createStation201,rebindStation201,archiveStation201} from './ocpp201_stations';
import {createRun201} from './ocpp201_admission';
import {listRuns201,getRun201,frames201,report201,cancelRun201} from './ocpp201_runs';
import {journal201} from './ocpp201_journal_read';
import {assertCurrentOperation201 as gate} from './operation_authority201';
import {Ocpp201Validation} from './ocpp201_validation';

export async function dispatchHttp201(client:Client,scope:Scope,op:Operation,suffix:string,input:unknown,key:string,requestId:string,expectedRevision:number|undefined,validation:Ocpp201Validation):Promise<{status:number;value:any;filename?:string}>{
 if(!op.path.startsWith('ocpp201/'))throw new ControlError(404,'NOT_FOUND','Resource not found.');
 const id=suffix.split('/')[2];let value:any,filename:string|undefined;
 switch(op.id){
  case 'models201.list':case 'models201.get':value=await models201(client,scope,gate,op.id.endsWith('.get')?id:undefined);break;
  case 'models201.create':case 'models201.revise':value=await saveModel201(client,scope,input,key,requestId,gate,op.id.endsWith('.revise')?id:undefined);break;
  case 'suites201.list':case 'suites201.get':value=await suites201(client,scope,gate,op.id.endsWith('.get')?id:undefined);break;
  case 'suites201.create':case 'suites201.revise':value=await saveSuite201(client,scope,input,key,requestId,gate,op.id.endsWith('.revise')?id:undefined);break;
  case 'targets201.list':value=await targets201(client,scope,gate);break;
  case 'stations201.list':case 'stations201.get':value=await stations201(client,scope,gate,op.id.endsWith('.get')?id:undefined);break;
  case 'stations201.create':value=await createStation201(client,scope,input,key,requestId,gate);break;
  case 'stations201.rebind':value=await rebindStation201(client,scope,id,expectedRevision!,input,key,requestId,gate);break;
  case 'stations201.archive':value=await archiveStation201(client,scope,id,expectedRevision!,key,requestId,gate);break;
  case 'runs201.list':value=await listRuns201(client,scope,gate);break;
  case 'runs201.get':value=await getRun201(client,scope,id,gate);break;
  case 'runs201.create':value=await createRun201(client,scope,input,key,requestId,validation,gate);break;
  case 'runs201.cancel':value=await cancelRun201(client,scope,id,requestId,gate);break;
  case 'runs201.journal':value=await journal201(client,scope,id,gate);break;
  case 'runs201.frames':value=await frames201(client,scope,id,gate);break;
  case 'runs201.report':value=await report201(client,scope,id,gate,requestId);filename='ocpp201-run-'+id+'.json';break;
  case 'protocol201.validate':{
   const payload=input as {action:string;direction:'Request'|'Response';payload:Record<string,unknown>};
   await client.query('BEGIN');try{
    await gate(client,scope,op.id);validation.recheck();
    const verdict=validation.validateApprovedAction({protocol:PROTOCOL,baselineId:BASELINE,action:payload.action,direction:payload.direction},payload.payload);
    await gate(client,scope,op.id);validation.recheck();
    value={format:'local-ocpp201-payload-verdict@1',protocol:PROTOCOL,baselineId:BASELINE,profile:PROFILE,action:payload.action,direction:payload.direction,verdict};
    await client.query('COMMIT');
   }catch(error){await client.query('ROLLBACK');throw error;}break;
  }
  default:throw new ControlError(404,'NOT_FOUND','Resource not found.');
 }
 return {status:op.successStatus,value,...(filename?{filename}:{})};
}
