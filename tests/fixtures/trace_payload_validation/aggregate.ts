/** Actual private 201 schema aggregate checks; no authorization/HTTP/storage claim. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ControlError} from '../../../packages/contracts/local';
import {prepareValidatedTraceImport,TRACE_LOCAL_PROCESSING_CONSENT} from '../../../apps/api/offline_trace/validated_product';
import {decodeTraceEnvelopes} from '../../../packages/contracts/imported_trace';
import {decodeTracePayloadProjection} from '../../../packages/contracts/trace_payload_projection';
const secret='PRIVATE_AGGREGATE_SENTINEL_72db',baseline='ocpp201-ed4-errata-2026-11-app15',time='2026-12-30T00:00:00Z';
let checks=0;function check(body:()=>void){try{body();checks++;}catch{console.log(JSON.stringify({status:'Failed',stage:'ControlledCase',failedCheck:checks+1,completedChecks:checks,code:'CONTROLLED_ASSERTION_FAILED'}));process.exit(2);}}
const raw=(frames:unknown[][],newline=true)=>[{format:'evlab-ocpp-trace@1',protocol:'OCPP2.0.1',clock:'DeclaredUnverifiedUTC'},...frames.map((frame,i)=>({connection:secret,direction:i%2===0?'StationToCSMS':'CSMSToStation',observedAt:null,frame}))].map(v=>JSON.stringify(v)).join('\n')+(newline?'\n':'');
const input=(text=raw([[2,'private','Heartbeat',{}],[3,'private',{currentTime:time}]]))=>({rawNDJSON:text,consent:TRACE_LOCAL_PROCESSING_CONSENT,baselineId:baseline});
function rejected(value:unknown,code:string,local=true){let error:unknown;try{prepareValidatedTraceImport(value,local);}catch(e){error=e;}assert(error instanceof ControlError);assert.equal(error.code,code);assert(!JSON.stringify(error).includes(secret));}
check(()=>{let calls=0;rejected({get rawNDJSON(){calls++;throw secret;}},'TRACE_LOCAL_ONLY',false);assert.equal(calls,0);});
check(()=>{for(const field of ['rawNDJSON','consent','baselineId']){let calls=0;const v:any=input();Object.defineProperty(v,field,{enumerable:true,get(){calls++;throw secret;}});rejected(v,'VALIDATION_FAILED');assert.equal(calls,0);}});
check(()=>{for(const v of [null,[],3,'x',Object.assign(Object.create({}),input()),{...input(),extra:secret},{...input(),[Symbol('secret')]:secret}])rejected(v,'VALIDATION_FAILED');});
check(()=>{const v=input();Object.defineProperty(v,'rawNDJSON',{enumerable:false,value:v.rawNDJSON});rejected(v,'VALIDATION_FAILED');});
check(()=>{rejected({...input(),consent:secret},'TRACE_LOCAL_CONSENT_REQUIRED');rejected({...input(),consent:false},'TRACE_LOCAL_CONSENT_REQUIRED');});
check(()=>{for(const field of ['rawNDJSON','baselineId'])rejected({...input(),[field]:{}},'VALIDATION_FAILED');});
check(()=>{rejected({...input(),baselineId:'ocpp16-ed2-errata-2025-04'},'TRACE_BASELINE_MISMATCH');});
const prepared=prepareValidatedTraceImport(input(),true);
check(()=>{assert.deepEqual(prepared.verdicts.map(v=>v.status),['Valid','Valid']);assert.equal(prepared.provenance.baselineId,baseline);assert(Object.isFrozen(prepared)&&Object.isFrozen(prepared.verdicts));});
check(()=>{const v=prepareValidatedTraceImport(input('\ufeff'+input().rawNDJSON),true);assert.equal(v.digest,prepared.digest);assert.equal(v.report,prepared.report);});
check(()=>{const v=prepareValidatedTraceImport(input(input().rawNDJSON.trimEnd()),true);assert.equal(v.digest,prepared.digest);});
check(()=>{const v=prepareValidatedTraceImport(input(raw([[2,'a','Heartbeat',{}],[3,'a',{currentTime:3}]])),true);assert.equal(v.verdicts[1].status,'Invalid');assert.deepEqual(v.verdicts[1].issues,['TypeConstraintViolation']);});
check(()=>{const v=prepareValidatedTraceImport(input(raw([[3,'orphan',{currentTime:time}]])),true);assert.equal(v.verdicts[0].status,'UnresolvedOriginalAction');assert.equal(v.verdicts[0].schemaId,null);});
check(()=>{const v=prepareValidatedTraceImport(input(raw([[2,'e','Heartbeat',{}],[4,'e','GenericError',secret,{value:secret}]])),true);assert.equal(v.verdicts[1].status,'NotApplicableErrorPayload');assert.equal(v.verdicts[1].schemaId,null);assert.deepEqual(v.verdicts[1].issues,[]);});
check(()=>{const first=prepareValidatedTraceImport(input(raw([[2,'one','Heartbeat',{password:secret}]])),true),second=prepareValidatedTraceImport(input(raw([[2,'two','Heartbeat',{password:'DIFFERENT_SECRET'}]]).replaceAll(secret,'DIFFERENT_CONNECTION')),true);assert.equal(first.digest,second.digest);assert.equal(first.verdicts[0].status,'Invalid');for(const product of [first,second])for(const text of [product.envelope,product.projection,product.report,JSON.stringify(product)]){assert(!text.includes(secret));assert(!text.includes('DIFFERENT_SECRET'));assert(!text.includes('DIFFERENT_CONNECTION'));assert(!text.includes('password'));}});
check(()=>{const e=decodeTraceEnvelopes(prepared.envelope),p=decodeTracePayloadProjection(prepared.projection,e),r=JSON.parse(prepared.report);assert.equal(p.validation,'WireSchemaNotValidated');assert.equal(r.sourceAuthenticity,'NotProven');assert.equal(r.deviceEffect,'NotEvaluated');assert.equal(r.testAcceptance,'NotEvaluated');assert.equal(r.coverage,'LocalSelectedPayloadSchemaOnly');assert.deepEqual(r.events.map((v:any)=>[v.ordinal,v.action,v.kind]),e.events.map(v=>[v.ordinal,v.action,v.kind]));});
check(()=>{const text=JSON.stringify({envelope:prepared.envelope,projection:prepared.projection,report:prepared.report});assert.equal(prepared.byteLength,Buffer.byteLength(text,'utf8'));assert.equal(prepared.digest,createHash('sha256').update(text).digest('hex'));});
check(()=>{rejected(input(secret),'TRACE_INPUT_REJECTED');rejected(input('\ufeff\ufeff'+input().rawNDJSON),'TRACE_INPUT_REJECTED');});
check(()=>{let nested:any={};for(let i=0;i<18;i++)nested={nested};const v=prepareValidatedTraceImport(input(raw([[2,'limited','Heartbeat',nested]])),true);assert.equal(v.verdicts[0].status,'UncheckedLocalLimits');assert(v.verdicts[0].schemaId);assert.equal(v.verdicts[0].issues.length,0);});
check(()=>{const v=Object.assign(Object.create(null),input());assert.equal(prepareValidatedTraceImport(v,true).digest,prepared.digest);});
check(()=>{let calls=0;const v=new Proxy(input(),{getOwnPropertyDescriptor(){calls++;throw secret;}});rejected(v,'VALIDATION_FAILED');assert.equal(calls,1);});
assert.equal(checks,20);console.log(JSON.stringify({status:'Passed',checks,actualPrivateValidators:true,protocol:'OCPP2.0.1',transport:false,storage:false,authorization:false,native:false}));
