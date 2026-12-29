import {ControlError} from '../../../packages/contracts/local';

const scope={workspaceId:'owned',environmentId:'local',principal:'operator',role:'Operator',membershipRevision:7,authority:'origin',acr:'2'};
const plan={siteId:'site-one',siteRevision:3,modelRevisionId:'model@1',targetRevisionId:'target@1',prefix:'Fleet',count:3};
const id='fleet-one';
type Item={ordinal:number;identity:string;state:string;station_id:string|null;error_code:string|null};
type RecordSet={
 job:{id:string;plan:typeof plan;created_by:string;revision:number;authority:string;membership_revision:number;acr:string;state:string;fingerprint:string};
 items:Item[];
 stations:Map<string,string>;
 audit:string[];
};

export class Store{
 scope={...scope};
 siteRevision=3;
 model='model-fingerprint';
 target='target-fingerprint';
 denied=false;
 denyTail=false;
 failure='';
 reserved=new Set<string>();
 current?:RecordSet;
 committed:RecordSet={
  job:{id,plan:{...plan},created_by:scope.principal,revision:1,authority:scope.authority,membership_revision:scope.membershipRevision,acr:'2',state:'Queued',fingerprint:''},
  items:Array.from({length:3},(_,index)=>({ordinal:index+1,identity:'Fleet-0'+(index+1),state:'Queued',station_id:null,error_code:null})),
  stations:new Map(),audit:[]
 };
 statements:string[]=[];
 restart(){
  if(this.current)throw Error('TRANSACTION_NOT_FINISHED');
  const copy=new Store();
  Object.assign(copy,this,{committed:structuredClone(this.committed),statements:[]});
  return copy;
 }
 async query(sql:string,params:any[]=[]){
  const command=sql.replace(/\s+/g,' ').trim();
  this.statements.push(command);
  const result=(rows:any[]=[])=>({rows});
  if(command==='BEGIN'){if(this.current)throw Error('OVERLAPPING_TRANSACTION');this.current=structuredClone(this.committed);return result();}
  if(command==='ROLLBACK'){this.current=undefined;return result();}
  if(command==='COMMIT'){
   if(!this.current)throw Error('NO_TRANSACTION');
   if(this.failure==='before-commit')throw Error('INTERRUPTED');
   this.committed=this.current;
   this.current=undefined;
   if(this.failure==='after-commit')throw Error('RESPONSE_LOST');
   return result();
  }
  const data=this.current||this.committed;
  const {job,items,stations}=data;
  if(command.startsWith('SELECT id FROM evlab.workspaces')){
   if(!this.current || params[0]!==scope.workspaceId || !command.endsWith('FOR UPDATE'))throw Error('WORKSPACE_LOCK_REQUIRED');
   return result([{id:scope.workspaceId}]);
  }
  if(command.startsWith('SELECT count(*)::int AS count FROM evlab.run_reservations')){
   if(params.length!==1 || params[0]!==scope.workspaceId)throw Error('WORKSPACE_CAPACITY_REQUIRED');
   return result([{count:0}]);
  }
  if(params[0]!==scope.workspaceId || params[1]!==scope.environmentId)throw Error('UNSCOPED_READ');
  if(command.startsWith('SELECT revision FROM evlab.sites'))return result([{revision:this.siteRevision}]);
  if(command.startsWith('SELECT identity FROM evlab.stations')){
   const taken=new Set([...stations.keys(),...items.filter(i=>i.state==='Queued').map(i=>i.identity),...this.reserved]);
   return result(params[2].filter((key:string)=>taken.has(key)).map((identity:string)=>({identity})));
  }
  if(command.startsWith('INSERT INTO evlab.stations')){
   if(this.failure==='station')throw Error('INTERRUPTED');
   if(stations.has(params[3]) || items.some(i=>i.identity===params[3] && i.state==='Queued'))throw Error('DUPLICATE_IDENTITY');
   stations.set(params[3],params[2]);
   return result();
  }
  if(command.startsWith('INSERT INTO evlab.audit')){
   if(this.failure==='audit')throw Error('INTERRUPTED');
   data.audit.push(params[3]);
   return result();
  }
  if(params[2]!==job.id)return result();
  if(command.startsWith('SELECT d.id, d.state'))return result(items.map(item=>({...job,ordinal:item.ordinal,identity:item.identity,itemState:item.state,stationId:item.station_id,errorCode:item.error_code})));
  if(command.startsWith('SELECT state, revision, created_by'))return result([{...job}]);
  if(command.startsWith('SELECT * FROM evlab.fleet_deployments'))return result(['Queued','Running'].includes(job.state)?[{...job}]:[]);
  if(command.startsWith('SELECT ordinal, identity'))return result(items.filter(i=>i.state==='Queued').slice(0,1));
  if(command.startsWith('SELECT identity FROM evlab.fleet_deployment_items'))return result(items.filter(i=>i.state==='Failed').map(i=>({identity:i.identity})));
  if(command.startsWith('SELECT count(*)::int AS count FROM evlab.fleet_deployment_items'))return result([{count:items.filter(i=>i.state==='Queued').length}]);
  if(command.startsWith("UPDATE evlab.fleet_deployment_items SET state='Created'")){
   const item=items[params[3]-1];
   item.state='Created';item.station_id=params[4];
   return result();
  }
  if(command.startsWith("UPDATE evlab.fleet_deployment_items SET state='Failed'")){
   for(const item of items)if(item.state==='Queued'){item.state='Failed';item.error_code=params[3];}
   return result();
  }
  if(command.startsWith("UPDATE evlab.fleet_deployment_items SET state='Queued'")){
   if(!command.endsWith("AND state='Failed'"))throw Error('FAILED_ONLY_REQUIRED');
   for(const item of items)if(item.state==='Failed'){item.state='Queued';item.error_code=null;}
   return result();
  }
  if(command.startsWith('UPDATE evlab.fleet_deployments SET state=')){
   job.state=command.includes("state='Partial'")?'Partial':params[3];
   job.revision++;
   return result();
  }
  throw Error('UNEXPECTED_QUERY '+command);
 }
}
let active:Store;
export function use(store:Store){active=store;return store as any;}
export function verifyScope(client:Store,principal:string,workspaceId:string,environmentId:string,_acr:string,authority:string){
 if(client!==active || client.denied || workspaceId!==scope.workspaceId || environmentId!==scope.environmentId || principal!==client.scope.principal || authority!==client.scope.authority)
  throw new ControlError(403,'ACCESS_DENIED','Controlled denial');
 return {...client.scope};
}
export function checkAuthority(authority:string,principal:string,_admin:boolean,current:typeof scope){
 if(active.denied || current.authority!==authority || current.principal!==principal || (active.denyTail && active.current?.stations.size!==active.committed.stations.size))
  throw new ControlError(403,'ACCESS_DENIED','Controlled authority changed');
}
export const savedModel=async()=>({fingerprint:active.model});
export const savedTarget=async()=>({fingerprint:active.target});
export const withDatabase=async()=>{throw Error('NO_SERVICE_ALLOWED');};
