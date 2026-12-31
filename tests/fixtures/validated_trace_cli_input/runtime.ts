/** Actual jsonInput/prepareCall; no HTTP, actor, schema engine or credential proof. */
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {jsonInput,requestBytes,InputError} from '../../../apps/cli/input';
import {prepareCall} from '../../../apps/cli/call';
const directory=process.argv[2];if(!directory||!path.resolve(directory).startsWith(path.resolve('.local/qualification')+path.sep))throw Error('OWNED_CLI_INPUT_DIRECTORY_REQUIRED');
let checks=0;
function file(name:string,value:Buffer|string):string {const p=path.join(directory,name);fs.writeFileSync(p,value,{flag:'wx',mode:0o600});return p;}
function denied(action:Promise<unknown>,code:string):Promise<void>{return assert.rejects(action,e=>e instanceof InputError&&e.code===code);}
async function main(){
 const body={rawNDJSON:'{"format":"evlab-ocpp-trace@1","protocol":"OCPP2.0.1","clock":"DeclaredUnverifiedUTC"}\n',consent:'TransientLocalProcessing',baselineId:'ocpp201-ed4-errata-2026-11-app15'};
 const small=file('small.json',JSON.stringify({body,idempotencyKey:'same-original'}));const prepared=await prepareCall('traceImports.validateCreate',small);assert.deepEqual(prepared.body,body);assert.equal(prepared.key,'same-original');assert.equal(prepared.maxBodyBytes,33554944);assert.equal(prepared.maxResponseBytes,33587200);checks++;
 // Transport-form schema only. Transient payload validation belongs to Main.
 const largeBody={...body,rawNDJSON:'é🔐'.repeat(20000)};assert(Buffer.byteLength(JSON.stringify(largeBody))>65536);const large=file('large-utf8.json',JSON.stringify({body:largeBody,idempotencyKey:'same-original'}));assert.deepEqual((await prepareCall('traceImports.validateCreate',large)).body,largeBody);checks++;
 await denied(jsonInput(small,33554944+2049,false,'traceImports.validateCreate'),'INPUT_CONFIG');checks++;
 const over=file('new-envelope-plus-one.json',Buffer.alloc(33554944+2049,32));await denied(prepareCall('traceImports.validateCreate',over),'INPUT_LIMIT');checks++;
 const malformed=file('malformed.json','{"body":');await denied(prepareCall('traceImports.validateCreate',malformed),'INPUT_JSON');checks++;
 const invalid=file('invalid-utf8.json',Buffer.from([0xff,0x7b,0x7d]));await denied(prepareCall('traceImports.validateCreate',invalid),'INPUT_ENCODING');checks++;
 const extra=file('extra.json',JSON.stringify({body,idempotencyKey:'same-original',token:'NEVER_ECHO_THIS'}));await denied(prepareCall('traceImports.validateCreate',extra),'INPUT_CONTRACT');checks++;
 const ordinary=file('ordinary-exact.json','"'+'x'.repeat(16382)+'"');assert.equal((await jsonInput(ordinary,16384))as string,'x'.repeat(16382));const ordinaryOver=file('ordinary-plus-one.json','"'+'x'.repeat(16383)+'"');await denied(jsonInput(ordinaryOver,16384),'INPUT_LIMIT');checks++;
 assert.equal(requestBytes('devicePlans201.create'),65536);const planFile=file('plan-transport-exact.json','"'+'x'.repeat(65534)+'"');assert.equal((await jsonInput(planFile,65536,false,'devicePlans201.create'))as string,'x'.repeat(65534));checks++;
 assert.equal(requestBytes('traceImports.create'),33554496);await denied(jsonInput(small,33554496+2049,false,'traceImports.create'),'INPUT_CONFIG');assert.deepEqual(await jsonInput(small,33554496+2048,false,'traceImports.create'),JSON.parse(fs.readFileSync(small,'utf8')));checks++;
 await denied(jsonInput(small,33554944+2048,false,'models.create'),'INPUT_CONFIG');checks++;
 console.log(JSON.stringify({status:'Passed',checks,HTTP:false,credentials:false,privatePayloadValidation:false}));
}
void main().catch(()=>{console.log(JSON.stringify({status:'Failed',code:'CLI_INPUT_CONTROL_FAILED'}));process.exitCode=1;});
