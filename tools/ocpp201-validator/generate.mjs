// Build-only original tooling. Normative inputs and generated code stay private.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const root=new URL('../../',import.meta.url),base=new URL('.local/ocpp201-runtime/',root);
const dependencies=new URL('.local/ocpp201-build/deps/',root);
const require=createRequire(new URL('package.json',dependencies));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const preflight=spawnSync('python3',[new URL('scripts/ocpp201_schema_guard.py',root).pathname],{cwd:root.pathname,encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
if(preflight.status!==0 || JSON.parse(preflight.stdout).ok!==true)throw new Error('PINNED_GUARD_REJECTED_BEFORE_GENERATION');
const candidateBytes=readFileSync(new URL('docs/standards/ocpp201-baseline-candidate.json',root));
if(sha(candidateBytes)!=='d990a144dfc340b3cea0426b9a71d416afd2aa39d0e1abe585286fbf0afd9c94')throw new Error('CANDIDATE_CHANGED');
const expected=new Map(JSON.parse(candidateBytes).schemas.map(row=>[row.path.split('/').at(-1),row]));
const rows=JSON.parse(readFileSync(new URL('work/generation-input.json',base),'utf8'));
if(rows.length!==128 || new Set(rows.map(row=>row.name)).size!==128)throw new Error('SCHEMA_INVENTORY_CHANGED');
const Ajv=require('ajv'),addFormats=require('ajv-formats'),standalone=require('ajv/dist/standalone').default,{build}=require('esbuild');
const versions={ajv:'8.20.0',formats:'3.0.1',esbuild:'0.28.2'};
if(require('ajv/package.json').version!==versions.ajv || require('ajv-formats/package.json').version!==versions.formats || require('esbuild/package.json').version!==versions.esbuild)throw new Error('BUILD_DEPENDENCY_VERSION_CHANGED');
const options={strict:false,allErrors:false,coerceTypes:false,useDefaults:false,removeAdditional:false,validateFormats:true,ignoreKeywordsWithRef:true,code:{source:true,esm:true,es5:true,lines:true,optimize:false}};
const ajv=new Ajv(options);
ajv.addMetaSchema(JSON.parse(readFileSync(new URL('node_modules/ajv/dist/refs/json-schema-draft-06.json',dependencies),'utf8')));
addFormats(ajv,{mode:'full'});
const mapping={},dispatch=[],fields=new Set();
function collect(node){
 if(!node || typeof node!=='object')return;
 if(node.properties)for(const [name,child] of Object.entries(node.properties)){fields.add(name);collect(child);}
 if(node.definitions)for(const child of Object.values(node.definitions))collect(child);
 if(node.items)collect(node.items);
}
for(let i=0;i<rows.length;i++){
 const row=rows[i],official=expected.get(row.name),bytes=readFileSync(new URL('artifacts/schemas/'+row.name,base));
 if(!official || sha(bytes)!==official.sha256 || bytes.length!==official.bytes || row.sha256!==official.sha256)throw new Error('SCHEMA_CHANGED_BEFORE_COMPILATION');
 const schema=JSON.parse(bytes);
 if(schema.$id!==official.id || schema.$schema!=='http://json-schema.org/draft-06/schema#')throw new Error('SCHEMA_ID_DRAFT_CHANGED');
 collect(schema);const symbol='V'+i;ajv.addSchema(schema);mapping[symbol]=schema.$id;dispatch.push(JSON.stringify(row.name)+':'+symbol);
}
mkdirSync(new URL('work/source/',base),{recursive:true,mode:0o700});
writeFileSync(new URL('work/source/standalone.mjs',base),standalone(ajv,mapping),{mode:0o600});
const entry=`import {${Object.keys(mapping).join(',')}} from './standalone.mjs';
const validators={${dispatch.join(',')}};
const schemaNames=new Set(Object.keys(validators));
const knownFields=new Set(${JSON.stringify([...fields].sort())});
const categories={type:'type',required:'required',minItems:'occurrence',maxItems:'occurrence',additionalItems:'occurrence',format:'format',additionalProperties:'property',minLength:'property',maxLength:'property',minimum:'property',maximum:'property',enum:'property'};
function path(raw){if(typeof raw!=='string'||raw.length>256)return {value:'',available:false};if(raw==='')return {value:'',available:true};if(!raw.startsWith('/'))return {value:'',available:false};const segments=raw.slice(1).split('/');if(segments.length>16 || segments.some(segment=>!knownFields.has(segment) && !/^(0|[1-9][0-9]{0,5})$/.test(segment)))return {value:'',available:false};return {value:raw,available:true};}
export function sanitizeErrors(raw){if(!Array.isArray(raw))return {metadataAvailable:false,issues:[],omitted:0};const issues=[],examined=Math.min(raw.length,32);let omitted=raw.length-examined;for(let i=0;i<examined;i++){const issue=raw[i];if(issues.length>=8 || !issue || typeof issue.keyword!=='string'||typeof categories[issue.keyword]!=='string'){omitted++;continue;}let field=path(issue.instancePath);if(issue.keyword==='required'){const missing=issue.params&&issue.params.missingProperty;if(field.available && typeof missing==='string'&&knownFields.has(missing)){field=path(field.value+'/'+missing);}else field={value:'',available:false};}issues.push({category:categories[issue.keyword],keyword:issue.keyword,path:field.value,pathAvailable:field.available});}return {metadataAvailable:issues.length>0 || raw.length===0,issues,omitted};}
export function validateWithIssues(name,payload){const fn=schemaNames.has(name)?validators[name]:null;if(typeof fn!=='function')throw new Error('EVLAB_PRIVATE_OCPP201_GENERATED_VALIDATOR_V1:SCHEMA_NOT_PINNED');const valid=fn(payload),raw=fn.errors;const metadata=sanitizeErrors(raw);if(valid)return {valid,metadataAvailable:raw===null || Array.isArray(raw),metadataConsistent:raw===null || Array.isArray(raw)&&raw.length===0,issues:[],omitted:0};return {valid,metadataAvailable:metadata.metadataAvailable,metadataConsistent:Array.isArray(raw)&&raw.length>0,issues:metadata.issues,omitted:metadata.omitted};}
export function validatePinnedSchema(name,payload){return validateWithIssues(name,payload).valid;}
`;
writeFileSync(new URL('work/source/entry.mjs',base),entry,{mode:0o600});
await build({absWorkingDir:base.pathname,entryPoints:['work/source/entry.mjs'],outfile:'runtime/private-validations.js',nodePaths:[new URL('node_modules',dependencies).pathname],bundle:true,platform:'neutral',format:'esm',target:'es2015',legalComments:'none',sourcemap:false,logLevel:'silent'});
const bundle=readFileSync(new URL('runtime/private-validations.js',base));
if(bundle.length>8000000 || /\beval\s*\(/.test(bundle.toString()) || /\bnew\s+Function\s*\(/.test(bundle.toString()) || !bundle.includes(Buffer.from('EVLAB_PRIVATE_OCPP201_GENERATED_VALIDATOR_V1')))throw new Error('PRIVATE_RUNTIME_BOUNDARY_INVALID');
writeFileSync(new URL('artifacts/private-validations.js',base),bundle,{mode:0o600});
writeFileSync(new URL('work/generation.json',base),JSON.stringify({options,versions,schemaCount:128,fieldNameCount:fields.size,bundle:{bytes:bundle.length,sha256:sha(bundle)},privateMarkerRetained:true,runtimeCompiler:false,remoteSchemaLoading:false})+'\n',{mode:0o600});
writeFileSync(new URL('work/generation-invoked',base),'private generation completed\n',{mode:0o600});
console.log(JSON.stringify({ok:true,schemas:128,bundleSha256:sha(bundle)}));
