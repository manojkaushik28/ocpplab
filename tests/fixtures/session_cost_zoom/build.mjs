import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import esbuild from 'esbuild';

const root=process.cwd(),out=path.resolve(process.argv[2]||'');
if(!out.startsWith(root+'/.local/qualification/dev053-cost-zoom-'))throw Error('OWNED_PREVIEW_REQUIRED');
const names=['apps/console/client','apps/console/loading_watchdog','apps/website/src/bridge'];
const built=await esbuild.build({
 entryPoints:names.map(name=>name+'.ts'),outdir:out+'/site/assets',outbase:root,
 format:'esm',bundle:true,platform:'browser',target:'es2022',metafile:true,logLevel:'silent'
});
const arithmetic=await esbuild.build({
 entryPoints:['packages/contracts/test_tariffs.ts'],outfile:out+'/cost.cjs',bundle:true,
 platform:'node',format:'cjs',target:'node22',metafile:true,logLevel:'silent'
});
const inputs=[...new Set([...Object.keys(built.metafile.inputs),...Object.keys(arithmetic.metafile.inputs)])].sort();
for(const name of ['apps/console/test_tariffs.ts','packages/contracts/test_tariffs.ts','packages/contracts/test_tariff_math.ts','apps/console/client.ts','apps/console/session_history.ts']){
 if(!inputs.includes(name))throw Error('TARIFF_SOURCE_CLOSURE_MISSING');
}
const sha=name=>createHash('sha256').update(fs.readFileSync(name)).digest('hex');
fs.writeFileSync(out+'/sources.json',JSON.stringify(Object.fromEntries(inputs.map(name=>[name,sha(name)])),null,2)+'\n');
