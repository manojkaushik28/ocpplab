/** Controlled SQL doubles only. Reject auth/actor/validator code before executing the test bundle. */
import {createRequire} from 'node:module';import path from 'node:path';import fs from 'node:fs';
const [root,out]=process.argv.slice(2),require=createRequire(path.join(root,'package.json')),esbuild=require('esbuild'),edges=[];
const blocked=new Set(['runtime.ts','owned-runtime.ts','retained-runtime.ts','profile.ts','results/assessed-factory.ts'].map(n=>path.join(root,'apps/api/device201',n)));
const result=await esbuild.build({entryPoints:[path.join(root,'tests/fixtures/device201_queue_maintenance/tests.ts')],bundle:true,platform:'node',format:'cjs',outfile:out,metafile:true,plugins:[{name:'EXACT_CONTROLLED_QUEUE_AUTH_BOUNDARY',setup(build){
 build.onResolve({filter:/^\.\/established_ports$/},args=>{if(args.importer!==path.join(root,'apps/api/device201/authority/postgres.ts'))throw Error('UNREVIEWED_QUEUE_AUTH_EDGE');edges.push({importer:'apps/api/device201/authority/postgres.ts',specifier:args.path});return{path:path.join(root,'tests/fixtures/device201_session_source/auth_fixture.ts')};});
 build.onResolve({filter:/(^|\/)auth$|^@evlab\/ocpp201-private-/},()=>{throw Error('REAL_AUTH_OR_PRIVATE_VALIDATOR_FORBIDDEN');});
 build.onResolve({filter:/^\./},args=>{if(blocked.has(path.resolve(path.dirname(args.importer),args.path)+'.ts'))throw Error('ACTOR_OR_VALIDATOR_MODULE_FORBIDDEN');return null;});
 }}]});
const inputs=Object.keys(result.metafile.inputs).map(p=>path.resolve(p));if(inputs.some(p=>p===path.join(root,'apps/api/auth.ts')||blocked.has(p)||p.includes('private-validations')))throw Error('UNQUALIFIED_QUEUE_RUNTIME_INPUT');if(edges.length!==1)throw Error('EXACT_ONE_TEST_AUTH_EDGE_REQUIRED');
fs.writeFileSync(out+'.meta.json',JSON.stringify(result.metafile,null,2)+'\n');fs.writeFileSync(out+'.boundaries.json',JSON.stringify({classification:'Controlled SQL doubles; no PG/IAM/actor/validator',authEdges:edges,realAuthInput:false,actorOrValidatorInput:false},null,2)+'\n');
