/** Build-only controlled host boundary. No entry execution or service launch. */
import fs from 'node:fs';import path from 'node:path';import {createRequire}from'node:module';import{createHash}from'node:crypto';
const [graph,out]=process.argv.slice(2),project=process.cwd(),root=path.resolve(graph??''),req=createRequire(project+'/package.json'),fixture=root+'/tests/fixtures/device201_original_host';
if(process.env.EVLAB_ORIGINAL_HOST_PURE_BUILD!=='root-slot-approved'||!graph||!out||process.argv.length!==4)throw Error('EXPLICIT_HOST_PURE_BUILD_REQUIRED');
for(const key of ['NODE_OPTIONS','NODE_PATH','DYLD_INSERT_LIBRARIES','DYLD_LIBRARY_PATH'])if(process.env[key])throw Error('AMBIENT_NODE_OVERRIDE_REFUSED');
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const auth=new Map([['apps/api/device201/results/resource-access.ts','../../auth'],['apps/api/device201/authority/capture.ts','../../auth'],['apps/api/device201/authority/established_ports.ts','../../auth'],['apps/api/run_store.ts','./auth'],['apps/api/operation_authority.ts','./auth']]);
const policies=new Map([['apps/api/run_store.ts','./run_termination']]);const ws=new Set(['apps/api/device201/owned-pair.ts','apps/api/device201/transport.ts','apps/api/ocpp201_transport.ts','apps/api/reference_csms201.ts','apps/api/ocpp16.ts']);const seen={auth:[],policy:[],ws:[]};
const aliases={'@evlab/ocpp201-private-validator':project+'/.local/ocpp201-runtime/runtime/private-validations.js','@evlab/ocpp201-private-build':project+'/.local/ocpp201-runtime/runtime/pinned_build.js'};
const result=await req('esbuild').build({entryPoints:[fixture+'/tests.ts'],outfile:out,bundle:true,platform:'node',format:'cjs',metafile:true,alias:aliases,plugins:[{name:'ExactControlledHostBoundaries',setup(b){
 b.onResolve({filter:/(^|\/)auth$/},a=>{const n=path.relative(root,a.importer);if(auth.get(n)!==a.path)throw Error('UNREVIEWED_AUTH_EDGE');seen.auth.push(n);return{path:fixture+'/registry.ts'};});
 b.onResolve({filter:/(^|\/)run_termination$/},a=>{const n=path.relative(root,a.importer);if(policies.get(n)!==a.path)throw Error('UNREVIEWED_GLOBAL_CLEANUP_EDGE');seen.policy.push(n);return{path:fixture+'/policy-only.ts'};});
 b.onResolve({filter:/^ws$/},a=>{const n=path.relative(root,a.importer);if(!ws.has(n))throw Error('UNREVIEWED_WS_EDGE');seen.ws.push(n);return{path:fixture+'/deny-ws.ts'};});
}}]});
fs.writeFileSync(out+'.meta.json',JSON.stringify(result.metafile,null,2)+'\n');
for(const [family,want]of [['auth',auth],['policy',policies],['ws',ws]])if(seen[family].length!==want.size||[...want.keys()].some(n=>seen[family].filter(x=>x===n).length!==1))throw Error('EXACT_CONTROLLED_EDGE_SET_REQUIRED');
const inputs=Object.keys(result.metafile.inputs).map(p=>path.resolve(project,p)),pins={};
for(const p of inputs){if(p===root+'/apps/api/auth.ts'||p===root+'/apps/api/run_termination.ts')throw Error('REAL_AUTH_OR_GLOBAL_CLEANUP_REFUSED');if(!p.startsWith(root+'/')&&!p.startsWith(project+'/node_modules/')&&!Object.values(aliases).includes(p))throw Error('INPUT_ROOT_FALLBACK_REFUSED');if(path.relative(root,p).startsWith('.local/')&&!Object.values(aliases).includes(p))throw Error('IGNORED_IMPLEMENTATION_INPUT_REFUSED');pins[path.relative(project,p)]=sha(p);}
for(const n of ['apps/api/device201/command-http.ts','apps/api/device201/worker/ownership.ts','apps/api/device201/results/assessed-factory.ts','apps/api/device201/runtime.ts','apps/api/device201/profile.ts','apps/api/ocpp201_validation.ts'])if(inputs.filter(p=>p===root+'/'+n).length!==1)throw Error('ACTUAL_SINGLE_HOST_FACTORY_CLASS_REQUIRED');
const actual=Object.fromEntries(['apps/api/device201/command-http.ts','apps/api/device201/worker/ownership.ts','apps/api/device201/results/assessed-factory.ts'].map(n=>[n,sha(root+'/'+n)]));
fs.writeFileSync(out+'.boundary.json',JSON.stringify({classification:'ControlledSQLRegistry;ActualHostFactoryClassImports;NoActorStartupOrNetwork',edges:seen,actual,inputs:pins,bundleSha256:sha(out),metadataSha256:sha(out+'.meta.json')},null,2)+'\n');
