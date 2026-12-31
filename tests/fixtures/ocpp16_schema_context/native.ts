/** Bounded native compatibility only. No actor/socket/service construction. */
import {Schemas} from '../../../apps/api/ocpp16';
function need(value:unknown):void{if(!value)throw new Error('OCPP16_CONTEXT_NATIVE_CHECK_FAILED');}
if(process.env.EVLAB_OCPP16_CONTEXT_NATIVE!=='root-slot-approved'||process.argv.length!==3||process.argv[2]!=='--run'){
 console.log(JSON.stringify({format:'ocpp16-context-native@1',status:'Refused',code:'EXPLICIT_CONTEXT_NATIVE_REQUIRED'}));process.exit(2);
}
try{
 const schemas=new Schemas();need(schemas.failureCode('Heartbeat',{currentTime:'2026-12-28T00:00:00.000Z'},true)===null);
 need(schemas.failureCode('Heartbeat',{},true)==='ProtocolError');need(schemas.failureCode('Heartbeat',{currentTime:3},true)==='TypeConstraintViolation');need(schemas.failureCode('Heartbeat',{currentTime:'not-a-date'},true)==='PropertyConstraintViolation');need(schemas.failureCode('Heartbeat',{currentTime:'2026-12-28T00:00:00.000Z',extra:true},true)==='FormationViolation');
 const names=schemas.names();need(names.length===56);let references=0,traversed=0;
 for(const name of names){const response=name.endsWith('Response'),action=response?name.slice(0,-8):name,reference=schemas.reference(action,response?3:2);need(reference.kind==='payload-schema'&&typeof reference.schemaId==='string'&&reference.schemaId.startsWith('urn:')&&typeof reference.schemaSha256==='string'&&reference.schemaSha256.length===64);references++;schemas.failureCode(action,{},response);traversed++;}
 console.log(JSON.stringify({format:'ocpp16-context-native@1',status:'Passed',validHeartbeatResponse:true,negativeRules:4,schemaNames:56,originalReferences:references,traversed,servicesStarted:false}));
}catch{
 console.log(JSON.stringify({format:'ocpp16-context-native@1',status:'Failed',code:'OCPP16_CONTEXT_NATIVE_CHECK_FAILED'}));process.exit(2);
}
