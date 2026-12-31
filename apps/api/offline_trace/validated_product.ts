/** Internal transient preparation only. Not an HTTP handler or authorization grant. */
import {createHash} from 'node:crypto';
import {ControlError} from '../../../packages/contracts/local';
import {canonicalTraceEnvelopes,TRACE_IMPORT_LIMITS,TraceImportFault} from '../../../packages/contracts/imported_trace';
import {buildTracePayloadProjection,canonicalTracePayloadProjection,TracePayloadProjectionFault} from '../../../packages/contracts/trace_payload_projection';
import {prepareLocalTracePayloadValidation,LocalTracePayloadValidationFault,type LocalTracePayloadProvenance,type LocalTracePayloadVerdict} from './payload_validation';

export const TRACE_LOCAL_PROCESSING_CONSENT='TransientLocalProcessing' as const;
export type PreparedValidatedTrace=Readonly<{
 envelope:string;projection:string;report:string;digest:string;byteLength:number;
 provenance:LocalTracePayloadProvenance;verdicts:readonly LocalTracePayloadVerdict[];
}>;
function reject(status:number,code:string,message:string):never{throw new ControlError(status,code,message);}
function ownInput(input:unknown):Record<'rawNDJSON'|'consent'|'baselineId',unknown>{
 try{
  if(!input||typeof input!=='object'||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input)))throw null;
  const keys=Reflect.ownKeys(input),allowed=['rawNDJSON','consent','baselineId'] as const;
  if(keys.length!==allowed.length||keys.some(k=>typeof k!=='string'||!(allowed as readonly string[]).includes(k)))throw null;
  const result=Object.create(null);
  for(const key of allowed){const d=Object.getOwnPropertyDescriptor(input,key);if(!d||!('value'in d)||!d.enumerable)throw null;result[key]=d.value;}
  return result;
 }catch{return reject(400,'VALIDATION_FAILED','Use the documented local trace validation fields.');}
}

/** Call only after current admission and an actual local-only deployment check.
 * The returned product has no original identities, raw bodies, raw digest or
 * request timestamp. Callers must recheck authority before atomic persistence.
 * Do not pass this function through generic request snapshot/idempotency code.
 */
export function prepareValidatedTraceImport(input:unknown,localOnly:boolean):PreparedValidatedTrace{
 if(localOnly!==true)reject(403,'TRACE_LOCAL_ONLY','Transient trace validation is available only on the local server.');
 const value=ownInput(input);
 if(value.consent!==TRACE_LOCAL_PROCESSING_CONSENT)reject(400,'TRACE_LOCAL_CONSENT_REQUIRED','Explicit transient local processing consent is required.');
 if(typeof value.rawNDJSON!=='string'||typeof value.baselineId!=='string')reject(400,'VALIDATION_FAILED','Supply trace text and the selected baseline identity.');
 try{
  const product=buildTracePayloadProjection(value.rawNDJSON),validator=prepareLocalTracePayloadValidation(product.envelope.protocol);
  if(value.baselineId!==validator.provenance.baselineId)reject(409,'TRACE_BASELINE_MISMATCH','Select the installed approved baseline for this protocol.');
  // The projection importer already checked every line, frame, record count,
  // depth and node budget. Parse only those same lines, with identical BOM and
  // final-newline handling. Original bodies never leave this synchronous scope.
  const text=value.rawNDJSON.charCodeAt(0)===0xfeff?value.rawNDJSON.slice(1):value.rawNDJSON;
  const payloads:unknown[]=[];let start=0,line=0;
  while(start<text.length){const newline=text.indexOf('\n',start),end=newline<0?text.length:newline;
   if(line++>0){const record=JSON.parse(text.slice(start,end)),frame=record.frame;payloads.push(frame[frame.length-1]);}
   start=newline<0?text.length:newline+1;
  }
  let verdicts:readonly LocalTracePayloadVerdict[];
  try{verdicts=validator.validateBatch(product.envelope,payloads);}finally{payloads.length=0;}
  const envelope=canonicalTraceEnvelopes(product.envelope),projection=canonicalTracePayloadProjection(product.projection);
  const report=JSON.stringify({format:'local-offline-trace-payload-checks@1',coverage:'LocalSelectedPayloadSchemaOnly',sourceAuthenticity:'NotProven',deviceEffect:'NotEvaluated',testAcceptance:'NotEvaluated',provenance:validator.provenance,events:verdicts});
  const combined=JSON.stringify({envelope,projection,report}),byteLength=Buffer.byteLength(combined,'utf8');
  if(byteLength>TRACE_IMPORT_LIMITS.inputBytes)reject(413,'TRACE_SIZE_LIMIT','The sanitized validation product exceeds its technical bound.');
  validator.recheck();
  return Object.freeze({envelope,projection,report,digest:createHash('sha256').update(combined,'utf8').digest('hex'),byteLength,provenance:validator.provenance,verdicts});
 }catch(error){
  if(error instanceof ControlError)throw error;
  if(error instanceof LocalTracePayloadValidationFault)reject(503,'TRACE_PRIVATE_VALIDATOR_UNAVAILABLE','The approved private validator is unavailable; no import was saved.');
  if(error instanceof TraceImportFault||error instanceof TracePayloadProjectionFault)reject(400,'TRACE_INPUT_REJECTED','Trace input did not meet the selected bounded import rules; no import was saved.');
  reject(503,'TRACE_VALIDATION_UNAVAILABLE','Local trace validation could not complete; no import was saved.');
 }
}
