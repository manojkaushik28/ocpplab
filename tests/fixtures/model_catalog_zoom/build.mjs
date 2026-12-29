import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import esbuild from 'esbuild';

const root=process.cwd(),out=path.resolve(process.argv[2]||'');
if(!out.startsWith(root+'/.local/qualification/dev050-zoom-'))throw Error('OWNED_PREVIEW_REQUIRED');
const names=['apps/console/client','apps/console/loading_watchdog','apps/website/src/bridge'];
const built=await esbuild.build({
 entryPoints:names.map(name=>name+'.ts'),outdir:out+'/site/assets',outbase:root,
 format:'esm',bundle:true,platform:'browser',target:'es2022',metafile:true,logLevel:'silent'
});
await esbuild.build({entryPoints:['packages/contracts/model_catalog.ts'],outfile:out+'/templates.cjs',
 bundle:true,format:'cjs',platform:'node',target:'node22',logLevel:'silent'});
const inputs=Object.keys(built.metafile.inputs).sort();
for(const name of ['apps/console/model_catalog.ts','packages/contracts/model_catalog.ts','apps/console/catalog.ts','apps/console/client.ts']){
 if(!inputs.includes(name))throw Error('MODEL_CATALOG_SOURCE_CLOSURE_MISSING');
}
const sha=name=>createHash('sha256').update(fs.readFileSync(name)).digest('hex');
fs.writeFileSync(out+'/sources.json',JSON.stringify(Object.fromEntries(inputs.map(name=>[name,sha(name)])),null,2)+'\n');
