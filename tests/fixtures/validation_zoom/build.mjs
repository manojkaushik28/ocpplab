import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import esbuild from 'esbuild';

const root=process.cwd(),out=path.resolve(process.argv[2]||'');
if(!out.startsWith(root+'/.local/qualification/dev088-zoom-'))throw Error('OWNED_PREVIEW_REQUIRED');
const names=['apps/console/client','apps/console/loading_watchdog','apps/website/src/bridge'];
const built=await esbuild.build({
 entryPoints:names.map(name=>name+'.ts'),outdir:out+'/site/assets',outbase:root,
 format:'esm',bundle:true,platform:'browser',target:'es2022',metafile:true,logLevel:'silent'
});
const fixture=await esbuild.build({
 entryPoints:['tests/fixtures/validation_zoom/records.ts'],outfile:out+'/records.mjs',
 format:'esm',bundle:true,platform:'node',target:'node22',metafile:true,logLevel:'silent'
});
const inputs=Object.keys({...built.metafile.inputs,...fixture.metafile.inputs}).sort();
for(const name of ['apps/console/offline_trace_workspace.ts','apps/console/trace_payload_create.ts',
 'apps/console/trace_payload_client.ts','apps/console/trace_payload_details.ts','packages/ui/trace_payload_validation.ts']){
 if(!inputs.includes(name))throw Error('TRACE_SOURCE_CLOSURE_MISSING');
}
const sha=name=>createHash('sha256').update(fs.readFileSync(name)).digest('hex');
fs.writeFileSync(out+'/sources.json',JSON.stringify(Object.fromEntries(inputs.map(name=>[name,sha(name)])),null,2)+'\n');
