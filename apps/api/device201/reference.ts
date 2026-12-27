import {RuntimeNewWorkSeal,requireRuntimeNewWorkSeal} from './runtime-new-work';
import {DeviceFault,LIMITS,PROFILE,OPERATIONS,closed,contextCopy,sameContext,freeze,epoch,commandAuthorityBinding,type Command,type Action,type Context,type AuthorityPort,type SchemaPort,type JournalPort,type ClockPort,type ControlPeer,type JsonObject,type SourceRef,type CallMeta} from './types';
import {selection} from './model';
export type ControlOutcome={id:string;action:Action;transport:'Queued'|'Written'|'ReplyReceived'|'TimedOut'|'NotSent'|'Unconfirmed';response:'Unavailable'|'Accepted'|'Rejected'|'Scheduled'|'PerItem';effect:'Pending'|'NotRequired';payload:JsonObject|null;source:SourceRef|null};
function attribute(value:unknown){if(value!==undefined&&!['Actual','Target','MinSet','MaxSet'].includes(String(value)))throw new DeviceFault('ATTRIBUTE_INVALID');}
export function wireCommand(raw:Command):{action:Action;payload:JsonObject}{
 const command:any=raw;closed(command,['kind',...(command?.kind==='Reset'?['mode','target']:command?.kind==='Availability'?['state','target']:['items'])]);
 if(command.kind==='Reset'){closed(command.target,['kind']);if(command.target.kind!=='Station'||!['Immediate','OnIdle'].includes(command.mode))throw new DeviceFault('RESET_UNSUPPORTED');return {action:'Reset',payload:{type:command.mode}};}
 if(command.kind==='Availability'){
  closed(command.target,['kind','evse','connector']);if(!['Operative','Inoperative'].includes(command.state)||!['Station','Evse','Connector'].includes(command.target.kind)||command.target.kind!=='Station'&&command.target.evse!==1||command.target.kind==='Connector'&&command.target.connector!==1)throw new DeviceFault('TARGET_UNSUPPORTED');
  if(command.target.kind==='Station'&&(command.target.evse!==undefined||command.target.connector!==undefined)||command.target.kind==='Evse'&&command.target.connector!==undefined)throw new DeviceFault('TARGET_UNSUPPORTED');
  return {action:'ChangeAvailability',payload:{operationalStatus:command.state,...(command.target.kind==='Station'?{}:{evse:{id:1,...(command.target.kind==='Connector'?{connectorId:1}:{})}})}};
 }
 if(!['ReadSettings','WriteSettings'].includes(command.kind)||!Array.isArray(command.items)||!command.items.length||command.items.length>LIMITS.batch)throw new DeviceFault('COMMAND_INVALID');const write=command.kind==='WriteSettings',seen=new Set<string>();
 const values=command.items.map((item:any)=>{closed(item,['setting','attribute',...(write?['value']:[])]);attribute(item.attribute);const value=selection(item.setting,item.attribute),key=JSON.stringify([item.setting,item.attribute??'Actual']);if(seen.has(key))throw new DeviceFault('DUPLICATE_SELECTION');seen.add(key);
  if(write){if(item.setting==='IndicatorEnabled'&&typeof item.value!=='boolean'||item.setting==='OutputLimit'&&(!Number.isSafeInteger(item.value)||item.value<0||item.value>100)||item.setting==='StartupMode'&&!['Eco','Normal'].includes(item.value)||!['IndicatorEnabled','OutputLimit','StartupMode'].includes(item.setting))throw new DeviceFault('SETTING_VALUE_UNSUPPORTED');value.attributeValue=String(item.value);}
  return value;});return {action:write?'SetVariables':'GetVariables',payload:{[write?'setVariableData':'getVariableData']:values}};
}
function itemKey(item:any):string{return JSON.stringify([item?.component?.name,item?.component?.instance??'',item?.component?.evse??null,item?.variable?.name,item?.variable?.instance??'',item?.attributeType??'Actual']);}
function safeResponse(action:Action,payload:any,request:JsonObject):JsonObject{
 if(action==='Reset'||action==='ChangeAvailability'){closed(payload,['status','statusInfo']);if(!['Accepted','Rejected','Scheduled'].includes(payload.status))throw new DeviceFault('RESPONSE_INVALID');return {status:payload.status};}
 const write=action==='SetVariables',name=write?'setVariableResult':'getVariableResult',requestItems=request[write?'setVariableData':'getVariableData'];closed(payload,[name]);const results=payload[name];if(!Array.isArray(results)||results.length!==requestItems.length)throw new DeviceFault('RESULT_CARDINALITY');const seen=new Set<string>();
 const values=results.map((item:any)=>{closed(item,['component','variable','attributeType','attributeStatus',...(write?['attributeStatusInfo']:['attributeStatusInfo','attributeValue'])]);const key=itemKey(item),matched=requestItems.find((v:any)=>itemKey(v)===key);if(!matched||seen.has(key)||item.attributeType!==(matched.attributeType??'Actual')||!['Accepted','Rejected','UnknownComponent','UnknownVariable','NotSupportedAttributeType',...(write?['RebootRequired']:[])].includes(item.attributeStatus))throw new DeviceFault('RESULT_CORRELATION');seen.add(key);
  const value={component:{...matched.component},variable:{...matched.variable},attributeType:item.attributeType,attributeStatus:item.attributeStatus} as JsonObject;
  if(!write&&item.attributeStatus==='Accepted'){
   if(typeof item.attributeValue!=='string'||Array.from(item.attributeValue).length>2500)throw new DeviceFault('VARIABLE_VALUE_UNSUPPORTED');
   // Only admitted nonsecret model domains can enter a public logical result.
   const n=matched.variable.name,v=item.attributeValue;
   if(n==='IndicatorEnabled'&&!['true','false'].includes(v)||n==='OutputLimit'&&(!/^(0|[1-9][0-9]{0,2})$/.test(v)||Number(v)>100)||n==='StartupMode'&&!['Eco','Normal'].includes(v)||n==='ImmutableLabel'&&v!=='EV Charging Lab virtual station'||['ItemsPerMessage','BytesPerMessage'].includes(n)&&!['16','16384'].includes(v))throw new DeviceFault('VARIABLE_VALUE_UNSUPPORTED');value.attributeValue=v;
  }return value;
 });return {[name]:values};
}
export class CommandReference{
 readonly context:Context;private next=1;private inFlight=false;private sourceFault:string|null=null;private outcomes:ControlOutcome[]=[];
 constructor(context:Context,private clock:ClockPort,private journal:JournalPort,private authority:AuthorityPort,private schema:SchemaPort,private peer:ControlPeer,private runDeadline:number,private newWork=new RuntimeNewWorkSeal()){requireRuntimeNewWorkSeal(newWork);this.context=contextCopy(context);if(!journal?.append||!authority?.assert||!schema?.assert||!peer?.call)throw new DeviceFault('MANDATORY_PORT_MISSING');if(peer.profile!==PROFILE||!sameContext(peer.context,this.context))throw new DeviceFault('PROFILE_UNSUPPORTED');}
 snapshot(){return freeze(this.outcomes.map(value=>({...value})));}
 sourceIntegrity(){return freeze({state:this.sourceFault===null?'Available' as const:'Uncertain' as const,firstFault:this.sourceFault});}
 private async record(kind:string,id:string,payload:unknown):Promise<SourceRef>{try{return await this.journal.append(kind,id,payload);}catch(error){if(this.sourceFault===null)this.sourceFault=error instanceof DeviceFault&&/^[A-Z][A-Z0-9_]{0,63}$/.test(error.code)?error.code:'JOURNAL_UNAVAILABLE';throw error;}}
 async submit(command:Command):Promise<ControlOutcome>{this.newWork.assertOpen();
  if(this.sourceFault!==null)throw new DeviceFault('COMMAND_SOURCE_UNCERTAIN');if(this.inFlight)throw new DeviceFault('CONTROL_BUSY');this.inFlight=true;
  try{return await this.submitOwned(command);}finally{this.inFlight=false;}
 }
 private async submitOwned(command:Command):Promise<ControlOutcome>{this.newWork.assertOpen();
  if(this.next>LIMITS.controls)throw new DeviceFault('CONTROL_LIMIT');const {action,payload}=wireCommand(command);this.schema.assert(action,'Request',payload);if(Buffer.byteLength(JSON.stringify(payload),'utf8')>LIMITS.requestBytes)throw new DeviceFault('REQUEST_LIMIT');
  if(this.clock.monotonicMs()>=this.runDeadline||!this.peer.isOpen)throw new DeviceFault('RUN_UNAVAILABLE');epoch(this.peer.epoch);
  const id='control-'+this.next,expectedEpoch=this.peer.epoch,binding=commandAuthorityBinding({coreId:id,epoch:expectedEpoch});await this.authority.assert(OPERATIONS[action],'write','Admit',this.context,binding);this.newWork.assertOpen();
  if(this.clock.monotonicMs()>=this.runDeadline||!this.peer.isOpen||this.peer.epoch!==expectedEpoch||this.peer.profile!==PROFILE||!sameContext(this.peer.context,this.context))throw new DeviceFault('RUN_UNAVAILABLE');
  const deadline=Math.min(this.runDeadline,this.clock.monotonicMs()+LIMITS.rpcMs),meta:CallMeta=freeze({context:this.context,profile:PROFILE,epoch:expectedEpoch,coreId:id});let written=false,wireReported=false;
  const outcome:ControlOutcome={id,action,transport:'Queued',response:'Unavailable',effect:'Pending',payload:null,source:null};
  try{
   await this.record('ControlCore',id,{profile:PROFILE,context:this.context,action,command:JSON.parse(JSON.stringify(command)),epoch:expectedEpoch,logicalTimestamp:this.clock.logicalIso()});this.newWork.assertOpen();this.next++;
   const result=await this.peer.call(action,payload,meta,{deadline,beforeWrite:async()=>{this.newWork.assertOpen();if(this.clock.monotonicMs()>=deadline||this.peer.epoch!==expectedEpoch||!sameContext(this.peer.context,this.context)||this.peer.profile!==PROFILE||!this.peer.isOpen)throw new DeviceFault('PREWRITE_UNAVAILABLE');await this.authority.assert(OPERATIONS[action],'write','Prewrite',this.context,binding);this.newWork.assertOpen();},onWritten:async proof=>{wireReported=true;if(proof.coreId!==id||proof.epoch!==expectedEpoch||!sameContext(proof.context,this.context))throw new DeviceFault('WRITE_CONTEXT_CHANGED');written=true;await this.record('ControlWritten',id+':written',{epoch:expectedEpoch,source:proof.source});}});
   if(!written||result.epoch!==expectedEpoch||result.coreId!==id||!sameContext(result.context,this.context))throw new DeviceFault('RESPONSE_CONTEXT_CHANGED');if(this.clock.monotonicMs()>=deadline)throw new DeviceFault('TIMEOUT');this.schema.assert(action,'Response',result.payload);const safe=safeResponse(action,result.payload,payload);
   await this.record('ControlResponse',id+':response',{source:result.source,payload:safe});outcome.transport='ReplyReceived';outcome.response=action==='GetVariables'||action==='SetVariables'?'PerItem':safe.status;outcome.effect=outcome.response==='Rejected'?'NotRequired':'Pending';outcome.payload=freeze(safe);outcome.source=result.source;
  }catch(error){if(!(error instanceof DeviceFault))throw error;wireReported=wireReported||error.written===true;outcome.transport=error.code==='TIMEOUT'&&written?'TimedOut':written||wireReported?'Unconfirmed':'NotSent';await this.record('ControlUncertain',id+':uncertain',{code:error.code,written,wireReported});}
  const value=freeze(outcome);this.outcomes.push(value);return value;
 }
}
