/** Local bounded qualification entrypoint; opens no transport or protocol session. */
import {readFileSync,lstatSync} from 'node:fs';
import {Ocpp201Validation,Ocpp201ValidationFault,OCPP201_PROTOCOL,OCPP201_BASELINE} from './ocpp201_validation';
const object=(value:unknown):value is Record<string,any>=>value!==null && typeof value==='object' && !Array.isArray(value);
function fail():never{throw new Ocpp201ValidationFault('QUALIFICATION_INPUT_INVALID');}
let validator:Ocpp201Validation|undefined;
try{
 validator=new Ocpp201Validation(process.argv[2]);
 const path=process.argv[3];if(typeof path!=='string')fail();
 const stat=lstatSync(path);if(stat.isSymbolicLink() || !stat.isFile() || stat.size>8000000)fail();
 let input:any;try{input=JSON.parse(readFileSync(path,'utf8'));}catch{fail();}
 if(!object(input) || Object.keys(input).length!==1 || !Array.isArray(input.cases) || input.cases.length>4096)fail();
 const results=[];
 for(const item of input.cases){
  if(!object(item) || Object.keys(item).some(key=>!['id','schemaName','instance','context','mode'].includes(key)) || !Object.prototype.hasOwnProperty.call(item,'instance') || typeof item.id!=='string' || !/^[A-Za-z0-9_.:-]{1,128}$/.test(item.id) || typeof item.schemaName!=='string' || item.schemaName.length>128 || item.mode!==undefined && !['schema','approvedAction'].includes(item.mode))fail();
  const context=item.context===undefined?{}:item.context;
  if(!object(context) || Object.keys(context).some(key=>!['protocol','baselineId'].includes(key)))fail();
  const protocol=context.protocol===undefined?OCPP201_PROTOCOL:context.protocol,baselineId=context.baselineId===undefined?OCPP201_BASELINE:context.baselineId;
  let result;
  if(item.mode==='approvedAction'){
   const match=/^([A-Za-z][A-Za-z0-9]*)(Request|Response)\.json$/.exec(item.schemaName);if(!match)fail();
   result=validator.validateApprovedAction({protocol,baselineId,action:match[1],direction:match[2] as 'Request'|'Response'},item.instance);
  }else result=validator.validateSchema({protocol,baselineId,schemaName:item.schemaName},item.instance);
  results.push({id:item.id,...result});
 }
 console.log(JSON.stringify({ok:true,baseline:OCPP201_BASELINE,buildId:validator.provenance.buildId,protocolActionsEnabled:false,validationInvoked:validator.validationCalls>0,validationCount:validator.validationCalls,results}));
}catch(error){
 const code=error instanceof Ocpp201ValidationFault?error.code:'PRIVATE_ARTIFACT_UNAVAILABLE';
 console.log(JSON.stringify({ok:false,code,protocolActionsEnabled:false,validationInvoked:!!validator && validator.validationCalls>0,validationCount:validator?.validationCalls || 0}));process.exit(2);
}
