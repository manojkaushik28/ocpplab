import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import esbuild from 'esbuild';

const root=process.cwd(),out=path.resolve(process.argv[2]||'');
if(!out.startsWith(root+'/.local/qualification/onboarding-zoom-'))throw Error('OWNED_PREVIEW_REQUIRED');
const names=['apps/console/onboarding','apps/website/src/bridge'];
const built=await esbuild.build({
 entryPoints:names.map(name=>name+'.ts'),outdir:out+'/site/assets',outbase:root,
 format:'esm',bundle:true,splitting:true,platform:'browser',target:'es2022',metafile:true,logLevel:'silent',
 plugins:[{name:'isolated-onboarding-auth',setup(build){
  build.onResolve({filter:/^\.\/auth\.js$/},args=>{
   if(path.relative(root,args.importer)!=='apps/console/onboarding.ts')throw Error('UNEXPECTED_AUTH_IMPORTER');
   return {path:root+'/tests/fixtures/onboarding_zoom/auth.ts'};
  });
 }}]
});
const inputs=Object.keys(built.metafile.inputs).sort();
for(const name of ['apps/console/onboarding.ts','packages/contracts/console_workflow.ts','apps/website/src/bridge.ts','tests/fixtures/onboarding_zoom/auth.ts']){
 if(!inputs.includes(name))throw Error('ONBOARDING_SOURCE_CLOSURE_MISSING');
}
if(inputs.includes('apps/console/auth.ts') || inputs.some(name=>name.startsWith('node_modules/')))throw Error('REAL_AUTH_NOT_ALLOWED');
const sha=name=>createHash('sha256').update(fs.readFileSync(name)).digest('hex');
fs.writeFileSync(out+'/sources.json',JSON.stringify(Object.fromEntries(inputs.map(name=>[name,sha(name)])),null,2)+'\n');
