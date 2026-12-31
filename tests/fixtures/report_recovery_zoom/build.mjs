import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import esbuild from 'esbuild';

const root=process.cwd(),out=path.resolve(process.argv[2]||'');
if(!out.startsWith(root+'/.local/qualification/dev026-recovery-zoom-'))throw Error('OWNED_PREVIEW_REQUIRED');
const names=['apps/console/client','apps/console/loading_watchdog','apps/website/src/bridge'];
const built=await esbuild.build({
 entryPoints:names.map(name=>name+'.ts'),outdir:out+'/site/assets',outbase:root,
 format:'esm',bundle:true,platform:'browser',target:'es2022',metafile:true,logLevel:'silent'
});
const fixture=await esbuild.build({
 entryPoints:['tests/fixtures/report_recovery_zoom/result.ts'],outfile:out+'/result.mjs',
 format:'esm',bundle:true,platform:'node',target:'node22',metafile:true,logLevel:'silent'
});
const inputs=Object.keys({...built.metafile.inputs,...fixture.metafile.inputs}).sort();
for(const name of ['apps/console/runs.ts','apps/console/report_view.ts','apps/api/artifact_manifest.ts','apps/api/assertion_results.ts','packages/contracts/assertions.ts']){
 if(!inputs.includes(name))throw Error('REPORT_SOURCE_CLOSURE_MISSING');
}
const sha=name=>createHash('sha256').update(fs.readFileSync(name)).digest('hex');
fs.writeFileSync(out+'/sources.json',JSON.stringify(Object.fromEntries(inputs.map(name=>[name,sha(name)])),null,2)+'\n');
