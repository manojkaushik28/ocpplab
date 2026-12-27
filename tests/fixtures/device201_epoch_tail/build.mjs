/** Controlled readers only; reject real authentication/config imports before execution. */
import {createRequire} from 'node:module';import path from 'node:path';import {writeFileSync} from 'node:fs';
const [root,entry,out,controlled]=process.argv.slice(2),require=createRequire(path.join(root,'package.json'));
const result=await require('esbuild').build({absWorkingDir:root,entryPoints:[path.join(root,'tests/fixtures/device201_epoch_tail',entry)],bundle:true,platform:'node',format:'cjs',outfile:out,metafile:true,external:['@evlab/ocpp201-private-validator','@evlab/ocpp201-private-build'],plugins:[{name:'CONTROLLED_READER_AUTH_BOUNDARY',setup(build){
if(controlled==='yes')build.onResolve({filter:/^\.\/established_ports$/},a=>['postgres.ts'].some(n=>a.importer.endsWith('/apps/api/device201/authority/'+n))?{path:path.join(root,'tests/fixtures/device201_session_source/auth_fixture.ts')}:null);
build.onResolve({filter:/^\.\.\/\.\.\/auth$/},a=>['/apps/api/device201/authority/established_ports.ts','/apps/api/device201/authority/capture.ts'].some(n=>a.importer.endsWith(n))?{path:path.join(root,'tests/fixtures/device201_session_source/denied_registry.ts')}:null);
}}]});
const inputs=Object.keys(result.metafile.inputs).map(p=>p.replaceAll('\\','/'));if(inputs.some(p=>p==='apps/api/auth.ts'||p.endsWith('/apps/api/auth.ts')||p.startsWith('.local/identity/')||p.includes('/.local/identity/'))){writeFileSync(out+'.rejected-meta.json',JSON.stringify(result.metafile,null,2));throw Error('REAL_AUTH_OR_CONFIG_IMPORT_REFUSED');}
writeFileSync(out+'.meta.json',JSON.stringify(result.metafile,null,2));
