/** TEST ONLY actual actor/core/model/peer classes over explicit non-network VolatileFixture ports. */
import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';import {createHash} from 'node:crypto';
import {classifyNewWorkInput,SELECTED_NEW_WORK_VALIDATORS} from './input-policy.mjs';
const [sourceArg,projectArg,entry,outArg]=process.argv.slice(2);
if(!sourceArg||!projectArg||!outArg||!['actor-tests.ts','core-tests.ts','guard-append.ts','owned-pair-tests.ts'].includes(entry))throw Error('EXPLICIT_NEW_WORK_BUILD_ARGUMENTS_REQUIRED');
const source=path.resolve(sourceArg),project=path.resolve(projectArg),out=path.resolve(outArg),fixture=source+'/tests/fixtures/device201_new_work',req=createRequire(project+'/package.json'),esbuild=req('esbuild');
if(!out.startsWith(project+'/.local/')||!out.endsWith('.cjs')||!fs.statSync(project+'/package.json').isFile())throw Error('OWNED_NEW_WORK_OUTPUT_REQUIRED');
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const selected=new Map(SELECTED_NEW_WORK_VALIDATORS.map((name,i)=>[i?'@evlab/ocpp201-private-build':'@evlab/ocpp201-private-validator',project+'/'+name]));
for(const file of selected.values())if(!fs.statSync(file).isFile()||fs.lstatSync(file).isSymbolicLink())throw Error('EXACT_SELECTED_ALIAS_BYTES_REQUIRED');
const pairEdges=[],wsEdges=[],pairMechanics=entry==='owned-pair-tests.ts';
const result=await esbuild.build({entryPoints:[fixture+'/'+entry],bundle:true,platform:'node',format:'cjs',outfile:out,metafile:true,external:pairMechanics?[]:['ws'],plugins:[{name:'CLOSED_NEW_WORK_TEST_BOUNDARIES',setup(b){
 b.onResolve({filter:/^ws$/},a=>{if(!pairMechanics)return null;const importer=path.relative(source,a.importer);if(!['apps/api/device201/owned-pair.ts','apps/api/device201/transport.ts','apps/api/ocpp201_transport.ts','apps/api/reference_csms201.ts'].includes(importer))throw Error('UNREVIEWED_ASYNC_WS_IMPORT');wsEdges.push(importer);return {path:fixture+'/async-ws.ts'};});
 b.onResolve({filter:/^@evlab\/ocpp201-private-/},a=>{const p=selected.get(a.path);if(!p)throw Error('UNKNOWN_PRIVATE_VALIDATOR_ALIAS');return {path:p};});
 b.onResolve({filter:/(^|\/)(auth|established_ports|run_termination)(\.ts)?$/},()=>{throw Error('AUTH_OR_GLOBAL_CLEANUP_IMPORT_REFUSED');});
 b.onResolve({filter:/^\.\/owned-pair$/},a=>{if(a.importer!==source+'/apps/api/device201/runtime.ts')throw Error('UNREVIEWED_REAL_PAIR_EDGE');pairEdges.push({importer:'apps/api/device201/runtime.ts',specifier:a.path,replacement:'tests/fixtures/device201_new_work/volatile-pair.ts'});return {path:fixture+'/volatile-pair.ts'};});
}}]});
const inputs=Object.keys(result.metafile.inputs).map(p=>path.resolve(project,p)),sourcePins={},projectPins={};
for(const file of inputs){const category=classifyNewWorkInput(file,source,project);if(category.kind==='Source')sourcePins[category.name]=sha(file);else projectPins[category.name]=sha(file);}
if(pairEdges.length!==1||(!pairMechanics&&inputs.some(p=>p===source+'/apps/api/device201/owned-pair.ts'))||inputs.some(p=>p===source+'/apps/api/auth.ts'))throw Error('EXACT_VOLATILE_PAIR_NO_AUTH_GRAPH_REQUIRED');
if(pairMechanics&&(wsEdges.length!==4||new Set(wsEdges).size!==4||inputs.filter(p=>p===source+'/apps/api/device201/owned-pair.ts').length!==1))throw Error('EXACT_SYNTHETIC_WS_GRAPH_REQUIRED');
for(const name of ['runtime.ts','runtime-new-work.ts','model.ts','transactions.ts','station.ts','reference.ts','profile.ts'])if(inputs.filter(p=>p===source+'/apps/api/device201/'+name).length!==1)throw Error('ACTUAL_SINGLE_CLASS_INPUT_REQUIRED');
const actualPeer=entry==='core-tests.ts'||pairMechanics;if(inputs.filter(p=>p===source+'/apps/api/device201/transport.ts').length!==(actualPeer?1:0))throw Error('EXACT_PER_ENTRY_PEER_CLASS_REQUIRED');
if(inputs.filter(p=>p===source+'/apps/api/ocpp201_validation.ts').length!==1||SELECTED_NEW_WORK_VALIDATORS.some(name=>!(name in projectPins)))throw Error('ACTUAL_SINGLE_SELECTED_VALIDATION_REQUIRED');
for(const name of ['package.json','package-lock.json','tsconfig.json'])projectPins[name]=sha(project+'/'+name);
for(const name of ['build.mjs','input-policy.mjs','network-denied.cjs'])sourcePins['tests/fixtures/device201_new_work/'+name]=sha(fixture+'/'+name);
fs.writeFileSync(out+'.metadata.json',JSON.stringify(result.metafile,null,2)+'\n');
fs.writeFileSync(out+'.boundaries.json',JSON.stringify({format:'device201-new-work-controlled-boundaries@2',classification:'ActualActorCoreModelPeerClasses;ControlledSQLAuthClockSource;VolatileInMemoryTransport;NoSocketsPGNativeIAMOrRetainedProof',entry,expectedCases:entry==='actor-tests.ts'?20:entry==='core-tests.ts'?11:entry==='guard-append.ts'?4:2,realAuthInput:false,actualOwnedPairModule:pairMechanics,realNetwork:false,socketImplementation:pairMechanics?'ControlledAsyncMemoryWs':'VolatileInMemoryPeerPort',networkPreloader:'tests/fixtures/device201_new_work/network-denied.cjs',singleNewWorkSealModule:true,singleSelectedValidatorClass:true,actualPeerModule:actualPeer,authReplacements:[],pairEdges,wsEdges,sourcePins,projectPins,bundleSha256:sha(out),metadataSha256:sha(out+'.metadata.json')},null,2)+'\n');
