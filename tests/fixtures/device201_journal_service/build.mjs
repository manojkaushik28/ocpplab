/** Actual service/composer with explicitly controlled SQL/registry/reader. */
import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';
const args=process.argv.slice(2);if(args.length!==3)throw Error('EXPLICIT_PROJECT_TOOL_OUTPUT_REQUIRED');
const project=fs.realpathSync(args[0]),tool=fs.realpathSync(args[1]),out=fs.realpathSync(args[2]);
if(project!==tool||out===project||out.startsWith(project+'/apps/')||out.startsWith(project+'/packages/'))throw Error('DISPOSABLE_OUTPUT_REQUIRED');
const req=createRequire(tool+'/package.json'),edges=new Set(),reader=project+'/tests/fixtures/device201_plan_resources/result_reader_fixture.ts';
const auth=new Map([['apps/api/device201/results/resource-access.ts','../../auth'],['apps/api/run_store.ts','./auth'],['apps/api/operation_authority.ts','./auth']]);
const result=await req('esbuild').build({entryPoints:[project+'/tests/fixtures/device201_journal_service/tests.ts'],bundle:true,platform:'node',format:'cjs',outfile:out+'/service.cjs',metafile:true,logLevel:'silent',plugins:[{name:'EXACT_CONTROLLED_READER_AND_REGISTRY',setup(b){
 b.onResolve({filter:/^pg$/},()=>({path:tool+'/node_modules/pg/lib/index.js',external:true}));
 b.onResolve({filter:/^\.\/retained-original$/},a=>{if(a.importer!==project+'/apps/api/device201/results/service.ts')throw Error('UNREVIEWED_READER_EDGE');return{path:reader};});
 b.onResolve({filter:/(^|\/)auth$/},a=>{const rel=path.relative(project,a.importer);if(auth.get(rel)!==a.path)throw Error('UNREVIEWED_AUTH_EDGE');edges.add(rel);return{path:project+'/tests/fixtures/device201_plan_resources/registry.ts'};});
}}]});
const inputs=Object.keys(result.metafile.inputs).map(p=>path.resolve(p));
if(edges.size!==3||inputs.some(p=>!p.startsWith(project+'/')||fs.lstatSync(p).isSymbolicLink()||p.startsWith(project+'/.local/')||p===project+'/apps/api/auth.ts'||p.endsWith('/apps/api/device201/runtime.ts')||p.endsWith('/apps/api/device201/owned-pair.ts')||p.endsWith('/results/retained-original.ts')))throw Error('CLOSED_NO_ACTOR_AUTH_PRIVATE_SOURCE_REQUIRED');
const required=['apps/api/device201/results/service.ts','apps/api/device201/results/resource-access.ts','apps/api/device201/results/journal-compose.ts','apps/api/device201/results/journal-payload.ts','packages/contracts/ocpp201_device_journal_payload.ts','packages/contracts/ocpp201_device_journal.ts','packages/contracts/ocpp201_device_results.ts','tests/fixtures/device201_plan_resources/result_reader_fixture.ts'];
for(const p of required)if(inputs.filter(v=>v===project+'/'+p).length!==1)throw Error('ACTUAL_SINGLE_SERVICE_AND_SHARED_PAYLOAD_REQUIRED');
if(inputs.some(p=>p.endsWith('/baseline-payload.ts')))throw Error('BASELINE_RUNTIME_FORBIDDEN');
fs.writeFileSync(out+'/metafile.json',JSON.stringify(result.metafile,null,2)+'\n');
fs.writeFileSync(out+'/boundary.json',JSON.stringify({format:'device201-journal-service-controlled@1',cases:33,auth:false,actor:false,postgres:false,sourceProof:false,retainedReader:'ControlledFixture',projection:'ActualCanonicalComposerParserAndStablePayloadReexport',edges:[...edges]},null,2)+'\n');
