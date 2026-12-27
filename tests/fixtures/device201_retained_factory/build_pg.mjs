import {createRequire} from 'node:module';import path from 'node:path';import {writeFileSync} from 'node:fs';
const [root,out]=process.argv.slice(2),require=createRequire(path.join(root,'package.json')),esbuild=require('esbuild');
/** Exact consumer/import pairs only. This is controlled test identity, never real IAM. */
const registryConsumers=new Map([
 ['apps/api/device201/authority/bootstrap.ts','./established_ports'],
 ['apps/api/device201/authority/capture.ts','./established_ports'],
 ['apps/api/device201/authority/execution.ts','./established_ports'],
 ['apps/api/device201/authority/postgres.ts','./established_ports'],
 ['apps/api/device201/authority/resources.ts','./established_ports'],
 ['apps/api/device201/effects/cleanup-transactions.ts','../authority/established_ports'],
 ['apps/api/device201/steps/effects.ts','../authority/established_ports']
]),covered=new Set();
const result=await esbuild.build({entryPoints:[path.join(root,'tests/fixtures/device201_retained_factory/pg_probe.ts')],bundle:true,platform:'node',format:'cjs',outfile:out,external:['ws','pg'],metafile:true,alias:{'@evlab/ocpp201-private-validator':path.join(root,'.local/ocpp201-runtime/runtime/private-validations.js'),'@evlab/ocpp201-private-build':path.join(root,'.local/ocpp201-runtime/runtime/pinned_build.js')},plugins:[{name:'EXPLICIT_CONTROLLED_IDENTITY_REGISTRY',setup(build){build.onResolve({filter:/established_ports$/},args=>{const importer=path.relative(root,args.importer).split(path.sep).join('/'),expected=registryConsumers.get(importer);if(expected&&args.path===expected){covered.add(importer);return {path:path.join(root,'tests/fixtures/device201_session_source/auth_fixture.ts')};}return null;});}}]});
const inputs=Object.keys(result.metafile.inputs).map(p=>path.relative(root,path.resolve(p)).split(path.sep).join('/'));
const coverage=[...registryConsumers].map(([file,specifier])=>({file,specifier,present:inputs.includes(file),controlled:covered.has(file)}));
if(coverage.some(c=>!c.present||!c.controlled)||inputs.includes('apps/api/device201/authority/established_ports.ts'))throw Error('MIXED_OR_MISSING_ORIGINAL_REGISTRY_COVERAGE');
writeFileSync(out+'.meta.json',JSON.stringify(result.metafile,null,2)+'\n');writeFileSync(out+'.registry.json',JSON.stringify({classification:'ControlledFixture',consumers:coverage,realEstablishedAdapterBundled:false},null,2)+'\n');
