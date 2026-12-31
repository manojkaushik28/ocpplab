import {build} from 'esbuild';import fs from 'node:fs';import path from 'node:path';import {builtinModules,createRequire} from 'node:module';
const root=process.cwd(),out=process.argv[2],require=createRequire(root+'/package.json');
if(process.argv.length!==3||!out||!path.isAbsolute(out)||!out.startsWith(root+'/.local/qualification/validated-trace-')||fs.realpathSync(out)!==out)throw Error('OWNED_VALIDATED_TRACE_OUTPUT_REQUIRED');
const stat=fs.lstatSync(out);if(!stat.isDirectory()||stat.isSymbolicLink()||stat.uid!==process.getuid()||(stat.mode&0o077)!==0||['probe.cjs','metadata.json'].some(p=>fs.existsSync(out+'/'+p)))throw Error('FRESH_OWNED_OUTPUTS_REQUIRED');
const privateAliases={'@evlab/ocpp201-private-validator':path.resolve('.local/ocpp201-runtime/runtime/private-validations.js'),'@evlab/ocpp201-private-build':path.resolve('.local/ocpp201-runtime/runtime/pinned_build.js')};
for(const file of Object.values(privateAliases))if(fs.realpathSync(file)!==file||!fs.lstatSync(file).isFile())throw Error('ACTUAL_PRIVATE_SOURCE_REQUIRED');
const result=await build({entryPoints:['tests/fixtures/trace_validated_service/probe.ts'],outfile:out+'/probe.cjs',bundle:true,platform:'node',format:'cjs',external:['pg'],alias:privateAliases,metafile:true,logLevel:'silent'});
const names=Object.keys(result.metafile.inputs),required=['tests/fixtures/trace_validated_service/probe.ts','apps/api/offline_trace/validated_service.ts','apps/api/offline_trace/validated_product.ts','apps/api/offline_trace/service.ts','apps/api/offline_trace/authority.ts','apps/api/auth.ts','apps/api/store.ts','apps/api/owner_status.ts','apps/api/offline_trace/payload_validation.ts','packages/contracts/trace_payload_projection.ts','packages/contracts/trace_payload_records.ts',...Object.values(privateAliases).map(p=>path.relative(root,p))];
for(const name of required)if(!names.includes(name))throw Error('ACTUAL_SERVICE_CLOSURE_REQUIRED');
for(const name of names){if(/(^|\/)(main|runner|capacity)\.ts$/.test(name)||name==='apps/api/device201/runtime.ts')throw Error('NO_ACTOR_OR_MAIN_FIXTURE_REQUIRED');if(!['apps/','packages/','node_modules/'].some(p=>name.startsWith(p))&&!required.includes(name))throw Error('UNDECLARED_BUILD_INPUT');}
const peers=['bufferutil','utf-8-validate'];for(const name of peers){try{require.resolve(name);throw Error('DECLARED_ABSENT_PEER_PRESENT');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}}
const allowed=new Set([...builtinModules,...builtinModules.map(n=>'node:'+n),'pg',...peers]);
// Esbuild retains this one erased source import as input metadata. Prove both
// names occur exclusively in their original import and type-reference sites;
// emitted outputs below must still contain zero relative imports.
const ts=require('typescript'),profile='apps/api/device201/profile.ts',source=ts.createSourceFile(profile,fs.readFileSync(root+'/'+profile,'utf8'),ts.ScriptTarget.Latest,true),uses=new Map([['Ocpp201Validation',0],['Ocpp201ValidationResult',0]]);
function visit(n){if(ts.isIdentifier(n)&&uses.has(n.text)){if(ts.isImportSpecifier(n.parent)&&n.parent.name===n){}else if(ts.isTypeReferenceNode(n.parent)&&n.parent.typeName===n)uses.set(n.text,uses.get(n.text)+1);else throw Error('PROFILE_IMPORT_RUNTIME_USE_FORBIDDEN');}ts.forEachChild(n,visit);}visit(source);
if([...uses.values()].some(n=>n!==1)||!names.includes('apps/api/ocpp201_validation.ts'))throw Error('EXACT_ORIGINAL_TYPE_AND_RUNTIME_SITES_REQUIRED');
let erased=0;for(const [name,row]of Object.entries(result.metafile.inputs))for(const edge of row.imports??[])if(edge.external&&!allowed.has(edge.path)){if(name===profile&&edge.path==='../ocpp201_validation'&&edge.kind==='import-statement')erased++;else throw Error('UNKNOWN_SERVICE_EXTERNAL');}
if(erased!==1)throw Error('EXACT_ONE_ERASED_TYPE_METADATA_EDGE_REQUIRED');
for(const row of Object.values(result.metafile.outputs))for(const edge of row.imports??[])if(!edge.external||!allowed.has(edge.path))throw Error('UNKNOWN_EMITTED_SERVICE_EDGE');
fs.writeFileSync(out+'/metadata.json',JSON.stringify(result.metafile,null,2)+'\n');
