import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const root=process.cwd(),output=path.resolve(process.argv[2]||'');
if(!output.startsWith(root+'/.local/'))throw Error('OWNED_RETENTION_OUTPUT_REQUIRED');
const edges=[];
const result=await esbuild.build({
 entryPoints:[root+'/tests/fixtures/retention_recovery/tests.ts'],outfile:output,bundle:true,platform:'node',format:'cjs',metafile:true,logLevel:'silent',
 plugins:[{name:'retention-scoped-ports',setup(build){
  build.onResolve({filter:/^\.\/(auth|context)\.js$/},args=>{
   const source=path.relative(root,args.importer);
   if(!['apps/console/operations.ts','apps/console/trace_view.ts','apps/console/health_view.ts'].includes(source))throw Error('UNEXPECTED_PORT');
   edges.push(source+':'+args.path);
   return{path:root+'/tests/fixtures/fleet_recovery/ports.ts'};
  });
  build.onLoad({filter:/\/apps\/website\/src\/bridge\.ts$/},args=>{
   const text=fs.readFileSync(args.path,'utf8'),start=text.indexOf('export function escapeHtml'),end=text.indexOf('const root = document');
   if(start<0||end<=start)throw Error('EXPECTED_ESCAPING_HELPERS');
   return{contents:text.slice(start,end),loader:'ts'};
  });
 }}]
});
const expected=['apps/console/operations.ts','apps/console/trace_view.ts','apps/console/health_view.ts','apps/console/evidence_view.ts',
 'apps/website/src/bridge.ts','tests/fixtures/retention_recovery/tests.ts','tests/fixtures/fleet_recovery/dom.ts','tests/fixtures/fleet_recovery/ports.ts'].sort();
if(JSON.stringify(Object.keys(result.metafile.inputs).sort())!==JSON.stringify(expected))throw Error('RETENTION_SOURCE_GRAPH_CHANGED');
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
fs.writeFileSync(output+'.meta.json',JSON.stringify(result.metafile,null,2)+'\n');
fs.writeFileSync(output+'.review.json',JSON.stringify({scope:'ActualSettingsHandlersControlledAuthHTTPDOMNoServices',edges,
 sourcePins:Object.fromEntries(expected.map(p=>[p,sha(root+'/'+p)])),bundleSha256:sha(output)},null,2)+'\n');
