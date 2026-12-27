// Original bounded authoring inputs. No scripts or arbitrary payload evaluation.
import {ControlError,requireObject} from './local';
import type {Step,ResolvedSuite,SuiteInput} from './runs';
import {workflowInput,WORKFLOW_FORMAT,WORKFLOW_TEMPLATES,WorkflowError} from './workflow';
export const SUITE_FORMAT='local-suite@2';
export type ParameterRef={parameter:string};
export type Operand=number|ParameterRef;
export type Parameter={unit:'Wh'|'ms';minimum:number;maximum:number;default:number};
export type Parameters=Record<string,Parameter>;
export type SuiteCase={id:string;inputs:Record<string,number>};
export type TypedAssertion={type:'payload';step:number;field:string;equals:string|number|boolean|null}|{type:'state';field:string;equals:string|number|boolean|null}|{type:'latency';step:number;maxMs:number}|{type:'envelope';step:number;equals:'CALLRESULT'|'CALLERROR'}|{type:'schema';step:number;equals:true};
export const PRIMARY_ACTION:Record<string,string>={connect:'BootNotification',reconnect:'BootNotification',plug:'StatusNotification',unplug:'StatusNotification',heartbeat:'Heartbeat',authorize:'Authorize','local-start':'StartTransaction',meter:'MeterValues','local-stop':'StopTransaction'};
const FIELDS:Record<string,string[]>={BootNotification:['status','interval','currentTime'],Heartbeat:['currentTime'],Authorize:['idTagInfo.status'],StartTransaction:['idTagInfo.status','transactionId'],StatusNotification:[],MeterValues:[],StopTransaction:['idTagInfo.status']};
export const STATE_FIELDS=['registered','connectorStatus','transactionActive','meterWh','phase'];
const STATES=['Available','Preparing','Charging','Finishing','SuspendedEV','SuspendedEVSE','Faulted','Unavailable','Reserved'];
const identifier=(v:unknown)=>typeof v==='string' && /^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(v) && !['constructor','prototype','__proto__'].includes(v);
export function suiteError(path:string,message:string):never{throw new ControlError(400,'VALIDATION_FAILED',message,{[path]:message});}
const integer=(v:unknown,max=1000000)=>typeof v==='number' && Number.isInteger(v) && v>=0 && v<=max;
export function assertionInput(raw:unknown,previous:Step[],path:string):TypedAssertion{
 const a=requireObject(raw),type=a.type;
 const fields=type==='state'?['type','field','equals']:type==='payload'?['type','step','field','equals']:type==='latency'?['type','step','maxMs']:['type','step','equals'];
 if(!['payload','state','latency','envelope','schema'].includes(String(type)) || Object.keys(a).some(k=>!fields.includes(k)))suiteError(path,'Use a supported typed assertion and its declared fields.');
 if(type!=='state'){
  if(!Number.isInteger(a.step) || Number(a.step)<1 || Number(a.step)>previous.length || !PRIMARY_ACTION[previous[Number(a.step)-1]?.kind])suiteError(path+'.step','Reference one preceding protocol action step, using its one-based position.');
 }
 const equals=a.equals;
 if(type==='payload'){
  const action=PRIMARY_ACTION[previous[Number(a.step)-1].kind];
  if(typeof a.field!=='string' || !FIELDS[action]?.includes(a.field))suiteError(path+'.field','Use a selected safe response field for the referenced local action.');
  if(!(equals===null || typeof equals==='boolean' || typeof equals==='string' && equals.length<=64 || typeof equals==='number' && Number.isSafeInteger(equals)))suiteError(path+'.equals','Use a bounded primitive expected value.');
 }else if(type==='state'){
  if(typeof a.field!=='string' || !STATE_FIELDS.includes(a.field))suiteError(path+'.field','Use registered, connectorStatus, transactionActive, meterWh or phase.');
  if(a.field==='registered' || a.field==='transactionActive'){if(typeof equals!=='boolean')suiteError(path+'.equals','This state field requires a boolean.');}
  else if(a.field==='meterWh'){if(!integer(equals))suiteError(path+'.equals','Use an integer absolute Wh register inside the local range.');}
  else if(a.field==='connectorStatus'){if(!STATES.includes(String(equals)))suiteError(path+'.equals','Use a declared connector state.');}
  else if(!['Active','Closing','Closed'].includes(String(equals)))suiteError(path+'.equals','Use an observed counterpart phase.');
 }else if(type==='latency'){if(!integer(a.maxMs,30000))suiteError(path+'.maxMs','Use a bounded 0–30000 ms original capture interval.');}
 else if(type==='envelope'){if(!['CALLRESULT','CALLERROR'].includes(String(equals)))suiteError(path+'.equals','Use CALLRESULT or CALLERROR.');}
 else if(equals!==true)suiteError(path+'.equals','Only a valid original schema verdict is a supported positive assertion.');
 if(type==='state')return {type,field:String(a.field),equals:equals as any};
 if(type==='latency')return {type,step:Number(a.step),maxMs:Number(a.maxMs)};
 if(type==='payload')return {type,step:Number(a.step),field:String(a.field),equals:equals as any};
 return {type:type as 'schema'|'envelope',step:Number(a.step),equals:equals as any} as TypedAssertion;
}
export function inputBindings(raw:unknown,parameters:Parameters,path='inputs'):Record<string,number>{
 const value=raw===undefined?{}:requireObject(raw),result:Record<string,number>={};
 for(const key of Object.keys(value))if(!identifier(key) || !Object.hasOwn(parameters,key))suiteError(path,'Inputs must name declared suite parameters.');
 for(const key of Object.keys(parameters).sort()){
  const p=parameters[key],actual=Object.hasOwn(value,key)?value[key]:p.default;
  if(!integer(actual) || Number(actual)<p.minimum || Number(actual)>p.maximum)suiteError(path+'.'+key,'Use an integer inside this parameter’s declared bounds.');
  result[key]=Number(actual);
 }
 return result;
}
function operand(value:unknown,unit:'Wh'|'ms',parameters:Parameters,inputs:Record<string,number>,path:string):any{
 if(value===undefined || typeof value!=='object' || value===null)return value;
 const ref=requireObject(value);
 if(Object.keys(ref).length!==1 || !identifier(ref.parameter) || !Object.hasOwn(parameters,String(ref.parameter)))suiteError(path,'Use one declared parameter reference.');
 const name=String(ref.parameter);if(parameters[name].unit!==unit)suiteError(path,'Parameter unit does not match this numeric field.');return inputs[name];
}
function instantiate(steps:any[],parameters:Parameters,inputs:Record<string,number>):any[]{
 return steps.map((raw,index)=>{
  const s=requireObject(raw),path='steps['+index+']',step:any={...s};
  if(Object.hasOwn(s,'value'))step.value=operand(s.value,s.kind==='wait'?'ms':'Wh',parameters,inputs,path+'.value');
  if(s.assertion!==undefined){const a=requireObject(s.assertion);step.assertion={...a};
   if(a.type==='latency')step.assertion.maxMs=operand(a.maxMs,'ms',parameters,inputs,path+'.assertion.maxMs');
   else if(a.type==='payload' && ['transactionId','interval'].includes(String(a.field))){
    if(a.equals && typeof a.equals==='object')suiteError(path+'.assertion.equals','Parameter references are limited to unit-annotated energy or latency operands.');
   }
   if(a.type==='state' && a.field==='meterWh')step.assertion.equals=operand(a.equals,'Wh',parameters,inputs,path+'.assertion.equals');
  }
  return step;
 });
}
type Validator=(input:unknown)=>ResolvedSuite;
export function normalizeSuite(raw:unknown,validate:Validator):SuiteInput{
 const v=requireObject(raw);
 if(Object.keys(v).some(k=>!['name','steps','reference','formatRevision','parameters','cases','workflow','tags','templateId'].includes(k)))suiteError('suite','Unknown suite fields. Use the selected local declarative format.');
 const v4=v.formatRevision==='local-suite@4',visual=v.formatRevision===WORKFLOW_FORMAT || v4;
 if(!visual && ['workflow','tags','templateId'].some(k=>Object.hasOwn(v,k)))suiteError('formatRevision','Use local-suite@3 for the finite workflow graph and tags.');
 const extended=v.formatRevision!==undefined || v.parameters!==undefined || v.cases!==undefined || Array.isArray(v.steps) && v.steps.some((s:any)=>s?.kind==='assert' || s?.expectError!==undefined);
 if(extended && v.formatRevision!==SUITE_FORMAT && !visual)suiteError('formatRevision','Use local-suite@2 for typed inputs/cases or local-suite@3 with its workflow graph.');
 if(!Array.isArray(v.steps) || v.steps.length<1 || v.steps.length>32)suiteError('steps','Use 1–32 bounded typed steps.');
 const parameters:Parameters={},p=v.parameters===undefined?{}:requireObject(v.parameters);
 if(Object.keys(p).length>8)suiteError('parameters','Use at most eight typed parameters.');
 for(const key of Object.keys(p).sort()){
  const spec=requireObject(p[key]);
  if(!identifier(key) || Object.keys(spec).some(k=>!['unit','minimum','maximum','default'].includes(k)) || !['Wh','ms'].includes(String(spec.unit)) || !integer(spec.minimum) || !integer(spec.maximum,spec.unit==='ms'?30000:1000000) || !integer(spec.default) || Number(spec.minimum)>Number(spec.maximum) || Number(spec.default)<Number(spec.minimum) || Number(spec.default)>Number(spec.maximum))suiteError('parameters','Use bounded named integer parameters with Wh/ms units, minimum, maximum and default.');
  parameters[key]={unit:spec.unit as 'Wh'|'ms',minimum:Number(spec.minimum),maximum:Number(spec.maximum),default:Number(spec.default)};
 }
 const defaults=inputBindings(undefined,parameters),base={name:v.name,steps:instantiate(v.steps,parameters,defaults),...(v.reference===undefined?{}:{reference:v.reference}),...(v4?{formatRevision:'local-suite@4'}:{})};
 const resolved=validate(base),cases:SuiteCase[]=[];
 if(v.cases!==undefined && (!Array.isArray(v.cases) || v.cases.length<1 || v.cases.length>16))suiteError('cases','Use one to sixteen explicitly enumerated cases; no implicit cross-product.');
 for(const rawCase of (v.cases || []) as any[]){
  const c=requireObject(rawCase);if(Object.keys(c).some(k=>!['id','inputs'].includes(k)) || !identifier(c.id) || cases.some(x=>x.id===c.id))suiteError('cases','Use unique bounded case IDs and declared input objects.');
  const inputs=inputBindings(c.inputs,parameters,'cases.inputs');validate({...base,steps:instantiate(v.steps,parameters,inputs)});cases.push({id:String(c.id),inputs});
 }
 // Worst-case waits must stay bounded for every legal input, not just defaults.
 const maxInputs=Object.fromEntries(Object.entries(parameters).map(([k,p])=>[k,p.maximum]));
 const maxSteps=instantiate(v.steps,parameters,maxInputs);
 const waits=maxSteps.filter(s=>s.kind==='wait').reduce((sum,s)=>sum+Number(s.value || 0),0);
 if(waits+(resolved.reference.rules || []).reduce((sum,r)=>sum+(r.delayMs || 0),0)>240000)suiteError('steps','Maximum parameterized waits exceed the existing local run budget.');
 // Keep original parameter references, but normalize ordinary steps via validator.
 const steps=v.steps.map((raw:any,i:number)=>{
  const step:any={...resolved.steps[i]};
  if(raw.value && typeof raw.value==='object')step.value={parameter:raw.value.parameter};
  if(raw.assertion?.type==='latency' && raw.assertion.maxMs && typeof raw.assertion.maxMs==='object')step.assertion={...step.assertion,maxMs:{parameter:raw.assertion.maxMs.parameter}};
  if(raw.assertion?.type==='state' && raw.assertion.field==='meterWh' && raw.assertion.equals && typeof raw.assertion.equals==='object')step.assertion={...step.assertion,equals:{parameter:raw.assertion.equals.parameter}};
  return step;
 });
 let workflow:SuiteInput['workflow'],tags:string[]|undefined;
 if(visual){
  try{workflow=workflowInput(v.workflow,steps);}catch(error){if(error instanceof WorkflowError)suiteError(error.field,error.message);throw error;}
  if(v.tags!==undefined && (!Array.isArray(v.tags) || v.tags.length>8 || v.tags.some(t=>typeof t!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(t)) || new Set(v.tags).size!==v.tags.length))suiteError('tags','Use at most eight unique bounded ASCII tags.');
  tags=((v.tags || []) as string[]).slice().sort();
  if(v.templateId!==undefined && !WORKFLOW_TEMPLATES.some(t=>t.id===v.templateId))suiteError('templateId','Use a declared original template ID, or omit it.');
 }
 return {...resolved,steps,...(extended?{formatRevision:v4?'local-suite@4':visual?WORKFLOW_FORMAT:SUITE_FORMAT,parameters,...(v.cases===undefined?{}:{cases})}:{}),...(visual?{workflow,tags,...(v.templateId===undefined?{}:{templateId:String(v.templateId)})}:{})};
}
export function resolveSuiteTemplate(suite:SuiteInput,rawInputs:unknown,caseId:unknown,validate:Validator):{definition:ResolvedSuite;inputs:Record<string,number>;caseId:string|null;expandedCases:SuiteCase[]}{
 const parameters=suite.parameters || {},expandedCases=suite.cases || [];
 if(caseId!==undefined && rawInputs!==undefined)suiteError('inputs','Choose one declared case or explicit inputs, without combining them.');
 const selected=caseId===undefined?undefined:expandedCases.find(c=>c.id===caseId);
 if(caseId!==undefined && !selected)suiteError('caseId','Select a case declared by this saved suite revision.');
 const inputs=inputBindings(selected?.inputs ?? rawInputs,parameters);
 const definition=validate({name:suite.name,steps:instantiate(suite.steps,parameters,inputs),reference:suite.reference,...(suite.formatRevision==='local-suite@4'?{formatRevision:'local-suite@4'}:{})});
 return {definition,inputs,caseId:selected?.id || null,expandedCases};
}
