import {readFileSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateWithIssues} from '@evlab/ocpp201-private-validator';
import {EXPECTED_MANIFEST_SHA256,EXPECTED_BUILD_ID,EXPECTED_MANIFEST_BYTES} from '@evlab/ocpp201-private-build';

export const OCPP201_BASELINE='ocpp201-ed4-errata-2026-11-app15';
export const OCPP201_PROTOCOL='OCPP 2.0.1';
export const OCPP201_APPROVED_ACTIONS=['BootNotification','Heartbeat','Authorize','StatusNotification','TransactionEvent'] as const;
export type Ocpp201SchemaCode='ProtocolError'|'TypeConstraintViolation'|'OccurrenceConstraintViolation'|'PropertyConstraintViolation';
export type Ocpp201SchemaContext={protocol:string;baselineId:string;schemaName:string};
export type Ocpp201ActionContext={protocol:string;baselineId:string;action:string;direction:'Request'|'Response'};
export type Ocpp201Issue={keyword:string;path:string;pathAvailable:boolean;code:Ocpp201SchemaCode;message:string};
export type Ocpp201ValidationResult={valid:boolean;code:Ocpp201SchemaCode|null;message:string;issues:Ocpp201Issue[];baselineId:string;buildId:string;schemaId:string;schemaSha256:string;phase:'validator-only';protocolActionsEnabled:false};
type SchemaIdentity={name:string;id:string;sha256:string;bytes:number};
const SCHEMA_TEXT='Payload does not match the selected schema.';
const BASELINE_RECEIPT='e43d44cd564500c2725073318a499183ccd3dfea04d9a31358a3fb923b4f4d6d';
const ACTION_RECEIPT='53bcf00416dddc47675c1351929503cec36731645471c66a3bd975eee0d85311';
const CANDIDATE='d990a144dfc340b3cea0426b9a71d416afd2aa39d0e1abe585286fbf0afd9c94';
const HEX=/^[a-f0-9]{64}$/;
const codes:Record<string,Ocpp201SchemaCode>={required:'ProtocolError',additionalProperties:'ProtocolError',type:'TypeConstraintViolation',minItems:'OccurrenceConstraintViolation',maxItems:'OccurrenceConstraintViolation',enum:'PropertyConstraintViolation',maxLength:'PropertyConstraintViolation',format:'PropertyConstraintViolation',minimum:'PropertyConstraintViolation',maximum:'PropertyConstraintViolation'};
export class Ocpp201ValidationFault extends Error {
 constructor(public readonly code:string){super('Private OCPP 2.0.1 validation is unavailable.');}
}
function fail(code:string):never{throw new Ocpp201ValidationFault(code);}
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const object=(value:unknown):value is Record<string,any>=>value!==null && typeof value==='object' && !Array.isArray(value);
function closed(value:unknown,keys:string[]):value is Record<string,any>{return object(value) && Object.keys(value).length===keys.length && Object.keys(value).every(key=>keys.includes(key));}
function readRegular(root:string,relative:string,maximum:number):Buffer {
 if(typeof relative!=='string' || relative.length>256 || !/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+){0,2}$/.test(relative))fail('ARTIFACT_PATH_INVALID');
 const parts=relative.split('/');if(parts.some(part=>!part || part==='.' || part==='..' || part.includes('..')))fail('ARTIFACT_PATH_INVALID');
 for(let i=1;i<parts.length;i++){
  const parent=lstatSync(root+'/'+parts.slice(0,i).join('/'));if(parent.isSymbolicLink() || !parent.isDirectory())fail('ARTIFACT_DIRECTORY_INVALID');
 }
 const path=root+'/'+relative,stat=lstatSync(path);
 if(stat.isSymbolicLink() || !stat.isFile())fail('ARTIFACT_FILE_INVALID');
 if(stat.size>maximum)fail('ARTIFACT_SIZE_LIMIT');return readFileSync(path);
}
function boundedJson(value:unknown,depth=0):number {
 if(depth>16)fail('PAYLOAD_STRUCTURE_LIMIT');
 if(value===null)return 1;
 if(typeof value==='number'){if(!Number.isFinite(value))fail('PAYLOAD_NOT_JSON');return 1;}
 if(typeof value==='string' || typeof value==='boolean')return 1;
 if(typeof value!=='object')fail('PAYLOAD_NOT_JSON');
 const prototype=Object.getPrototypeOf(value);
 if(!Array.isArray(value) && prototype!==Object.prototype && prototype!==null)fail('PAYLOAD_NOT_JSON');
 let count=1;for(const child of Object.values(value)){count+=boundedJson(child,depth+1);if(count>4096)fail('PAYLOAD_STRUCTURE_LIMIT');}return count;
}

/** Validator-only registry. This class opens no connection and dispatches no action.
 * Private AOT helpers initialize before construction; validation calls are gated.
 * Source checking is a startup snapshot; call recheckArtifacts at a new lifecycle
 * boundary. Concurrent filesystem replacement and live policy revocation are not
 * established by this class's lstat/read/hash checks.
 */
export class Ocpp201Validation {
 private readonly root:string;
 private schemas=new Map<string,SchemaIdentity>();
 private fields=new Set<string>();
 private calls=0;
 private verified=false;
 constructor(artifactRoot:string){
  if(typeof artifactRoot!=='string' || !artifactRoot || artifactRoot.length>4096 || artifactRoot.includes('\0'))fail('ARTIFACT_ROOT_INVALID');
  this.root=artifactRoot.replace(/\/+$/,'');if(!this.root)fail('ARTIFACT_ROOT_INVALID');
  this.recheckArtifacts();
 }
 get validationCalls():number{return this.calls;}
 get provenance(){return {baselineId:OCPP201_BASELINE,protocol:OCPP201_PROTOCOL,buildId:EXPECTED_BUILD_ID,manifestSha256:EXPECTED_MANIFEST_SHA256,schemaCount:this.schemas.size,sourceVerified:this.verified,phase:'validator-only' as const,approvedActions:[...OCPP201_APPROVED_ACTIONS],protocolActionsEnabled:false as const};}
 /** Metadata from the compiled-authority-verified inventory; never schema content or caller authority. */
 schemaIdentity(name:string):Readonly<SchemaIdentity>{if(!this.verified)fail('PRIVATE_ARTIFACT_UNAVAILABLE');const value=this.schemas.get(name);if(!value)fail('SCHEMA_NOT_PINNED');return Object.freeze({...value});}
 recheck():void{this.recheckArtifacts();}
 private collectFields(node:any,depth=0,budget={nodes:0}):void {
  if(depth>32 || ++budget.nodes>4096)fail('SCHEMA_STRUCTURE_LIMIT');if(!object(node))return;
  if(object(node.properties))for(const [name,child] of Object.entries(node.properties)){this.fields.add(name);this.collectFields(child,depth+1,budget);}
  if(object(node.definitions))for(const child of Object.values(node.definitions))this.collectFields(child,depth+1,budget);
  if(object(node.items))this.collectFields(node.items,depth+1,budget);
 }
 recheckArtifacts():void {
  this.verified=false;
  // Never refresh expected authority from runtime configuration or manifest data.
  if(typeof EXPECTED_MANIFEST_SHA256!=='string' || !HEX.test(EXPECTED_MANIFEST_SHA256) || typeof EXPECTED_BUILD_ID!=='string' || !HEX.test(EXPECTED_BUILD_ID) || !Number.isSafeInteger(EXPECTED_MANIFEST_BYTES) || EXPECTED_MANIFEST_BYTES<1 || EXPECTED_MANIFEST_BYTES>256000)fail('COMPILED_AUTHORITY_INVALID');
  try{
   const directory=lstatSync(this.root);if(directory.isSymbolicLink() || !directory.isDirectory())fail('ARTIFACT_ROOT_INVALID');
   const bytes=readRegular(this.root,'build-manifest.json',256000);
   if(bytes.length!==EXPECTED_MANIFEST_BYTES || hash(bytes)!==EXPECTED_MANIFEST_SHA256)fail('MANIFEST_AUTHORITY_MISMATCH');
   const manifest=JSON.parse(bytes.toString('utf8'));
   if(manifest.revision!=='local-ocpp201-private-build@1' || manifest.phase!=='validator-only' || manifest.baselineId!==OCPP201_BASELINE || manifest.buildId!==EXPECTED_BUILD_ID || manifest.guardRevision!=='local-ocpp201-pinned-vocabulary@1' || manifest.schemaCount!==128 || manifest.localRefs!==667 || manifest.protocolActionsEnabled!==false || manifest.runtimeCompiler!==false || manifest.runtimeNodeService!==false || manifest.privateGeneratedCode!==true || manifest.baselineReceiptSha256!==BASELINE_RECEIPT || manifest.actionReceiptSha256!==ACTION_RECEIPT || manifest.candidateManifestSha256!==CANDIDATE)fail('MANIFEST_CONTEXT_INVALID');
   if(!Array.isArray(manifest.actions) || JSON.stringify(manifest.actions)!==JSON.stringify(OCPP201_APPROVED_ACTIONS) || !Array.isArray(manifest.files) || manifest.files.length<128 || manifest.files.length>160 || !Array.isArray(manifest.schemaInventory) || manifest.schemaInventory.length!==128 || manifest.generatorOptions?.allErrors!==false || manifest.generatorOptions?.validateFormats!==true || manifest.generatorOptions?.coerceTypes!==false || manifest.generatorOptions?.useDefaults!==false || manifest.generatorOptions?.removeAdditional!==false)fail('MANIFEST_INVENTORY_INVALID');
   const paths=new Map<string,any>(),identities=new Map<string,SchemaIdentity>(),ids=new Set<string>();let total=0;
   const parsedSchemas:any[]=[];
   for(const file of manifest.files){
    if(!closed(file,['path','bytes','sha256']) || typeof file.path!=='string' || paths.has(file.path) || typeof file.sha256!=='string' || !HEX.test(file.sha256) || !Number.isSafeInteger(file.bytes) || file.bytes<0 || file.bytes>50000000)fail('MANIFEST_FILE_INVALID');
    const data=readRegular(this.root,file.path,file.bytes);
    if(data.length!==file.bytes || hash(data)!==file.sha256)fail('ARTIFACT_SOURCE_MISMATCH');
    paths.set(file.path,file);total+=data.length;if(total>70000000)fail('ARTIFACT_TOTAL_SIZE_LIMIT');
    if(file.path.startsWith('schemas/')){if(data.length>256000)fail('SCHEMA_STRUCTURE_LIMIT');parsedSchemas.push(JSON.parse(data.toString('utf8')));}
   }
   if(parsedSchemas.length!==128 || !paths.has('private-validations.js') || !paths.has('dependency-lock.json'))fail('MANIFEST_INVENTORY_INVALID');
   for(const row of manifest.schemaInventory){
    if(!closed(row,['name','bytes','sha256','id','draft']) || typeof row.name!=='string' || !/^[A-Za-z][A-Za-z0-9]*(?:Request|Response)\.json$/.test(row.name) || identities.has(row.name) || row.id!=='urn:OCPP:Cp:2:2020:3:'+row.name.slice(0,-5) || ids.has(row.id) || row.draft!=='http://json-schema.org/draft-06/schema#' || !HEX.test(row.sha256) || !Number.isSafeInteger(row.bytes))fail('MANIFEST_SCHEMA_INVALID');
    const file=paths.get('schemas/'+row.name);if(!file || file.sha256!==row.sha256 || file.bytes!==row.bytes)fail('MANIFEST_SCHEMA_INVALID');
    identities.set(row.name,{name:row.name,id:row.id,sha256:row.sha256,bytes:row.bytes});ids.add(row.id);
   }
   this.fields=new Set<string>();for(const schema of parsedSchemas)this.collectFields(schema);
   this.schemas=identities;this.verified=true;
  }catch(error){if(error instanceof Ocpp201ValidationFault)throw error;fail('PRIVATE_ARTIFACT_UNAVAILABLE');}
 }
 private context(value:unknown,keys:string[]):asserts value is Record<string,any> {
  if(!closed(value,keys) || value.protocol!==OCPP201_PROTOCOL || value.baselineId!==OCPP201_BASELINE)fail('VALIDATION_CONTEXT_MISMATCH');
 }
 private safePath(raw:unknown,available:unknown):{path:string;pathAvailable:boolean} {
  if(typeof raw!=='string' || raw.length>256 || typeof available!=='boolean')fail('VALIDATION_METADATA_UNAVAILABLE');
  if(!available)return {path:'',pathAvailable:false};if(raw==='')return {path:'',pathAvailable:true};
  const segments=raw.startsWith('/')?raw.slice(1).split('/'):[];
  if(!segments.length || segments.length>16 || segments.some(part=>!this.fields.has(part) && !/^(0|[1-9][0-9]{0,5})$/.test(part)))return {path:'',pathAvailable:false};
  return {path:raw,pathAvailable:true};
 }
 validateSchema(context:Ocpp201SchemaContext,payload:unknown):Ocpp201ValidationResult {
  if(!this.verified)fail('PRIVATE_ARTIFACT_UNAVAILABLE');
  this.context(context,['protocol','baselineId','schemaName']);
  if(typeof context.schemaName!=='string' || !this.schemas.has(context.schemaName))fail('SCHEMA_NOT_PINNED');
  boundedJson(payload);let serialized:string|undefined;
  try{serialized=JSON.stringify(payload);}catch{fail('PAYLOAD_NOT_JSON');}
  if(serialized===undefined)fail('PAYLOAD_NOT_JSON');if(Buffer.byteLength(serialized,'utf8')>65536)fail('PAYLOAD_FRAME_LIMIT');
  let metadata:ReturnType<typeof validateWithIssues>;
  try{this.calls++;metadata=validateWithIssues(context.schemaName,payload);}catch{fail('VALIDATION_METADATA_UNAVAILABLE');}
  if(!metadata || typeof metadata.valid!=='boolean' || metadata.metadataAvailable!==true || metadata.metadataConsistent!==true || !Array.isArray(metadata.issues) || metadata.issues.length>8 || !Number.isSafeInteger(metadata.omitted) || metadata.omitted<0 || metadata.omitted>65535 || metadata.valid && (metadata.issues.length!==0 || metadata.omitted!==0) || !metadata.valid && metadata.issues.length===0)fail('VALIDATION_METADATA_UNAVAILABLE');
  const issues:Ocpp201Issue[]=[];
  for(const issue of metadata.issues){
   if(!issue || typeof issue.keyword!=='string' || !Object.prototype.hasOwnProperty.call(codes,issue.keyword))fail('VALIDATION_METADATA_UNAVAILABLE');
   const path=this.safePath(issue.path,issue.pathAvailable);issues.push({keyword:issue.keyword,...path,code:codes[issue.keyword],message:SCHEMA_TEXT});
  }
  const schema=this.schemas.get(context.schemaName)!;
  return {valid:metadata.valid,code:issues.length?issues[0].code:null,message:metadata.valid?'':SCHEMA_TEXT,issues,baselineId:OCPP201_BASELINE,buildId:EXPECTED_BUILD_ID,schemaId:schema.id,schemaSha256:schema.sha256,phase:'validator-only',protocolActionsEnabled:false};
 }
 validateApprovedAction(context:Ocpp201ActionContext,payload:unknown):Ocpp201ValidationResult {
  if(!this.verified)fail('PRIVATE_ARTIFACT_UNAVAILABLE');
  this.context(context,['protocol','baselineId','action','direction']);
  if(typeof context.action!=='string' || !(OCPP201_APPROVED_ACTIONS as readonly string[]).includes(context.action) || !['Request','Response'].includes(context.direction))fail('ACTION_NOT_APPROVED');
  return this.validateSchema({protocol:context.protocol,baselineId:context.baselineId,schemaName:context.action+context.direction+'.json'},payload);
 }
}
