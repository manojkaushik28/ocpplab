import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const root=process.cwd(),output=path.resolve(process.argv[2]||'');
if(!output.startsWith(root+'/.local/'))throw Error('OWNED_FLEET_RETRY_OUTPUT_REQUIRED');
const edges=[];
const controlled=new Map([
 ['apps/console/fleet_deployment.ts',new Set(['./context.js','./auth.js'])],
 ['apps/api/fleet_deployment.ts',new Set(['./store','./targets','./auth','./model_policy'])],
 ['apps/api/run_store.ts',new Set(['./store'])]
]);
const result=await esbuild.build({
 entryPoints:[root+'/tests/fixtures/fleet_retry/tests.ts'],outfile:output,bundle:true,platform:'node',format:'cjs',metafile:true,logLevel:'silent',
 plugins:[{name:'fleet-retry-controlled-ports',setup(build){
  build.onResolve({filter:/^\./},args=>{
   const source=path.relative(root,args.importer);
   if(!controlled.get(source)?.has(args.path))return;
   edges.push(source+':'+args.path);
   return {path:root+'/tests/fixtures/'+(source.startsWith('apps/console/')?'fleet_recovery':'fleet_retry')+'/ports.ts'};
  });
  build.onLoad({filter:/\/apps\/website\/src\/bridge\.ts$/},args=>{
   const text=fs.readFileSync(args.path,'utf8'),start=text.indexOf('export function escapeHtml'),end=text.indexOf('export function statusBadge');
   if(start<0||end<=start)throw Error('EXPECTED_ESCAPE_HELPER');
   return{contents:text.slice(start,end),loader:'ts'};
  });
  build.onLoad({filter:/\/apps\/api\/run_store\.ts$/},args=>{
   const text=fs.readFileSync(args.path,'utf8'),start=text.indexOf('export async function write<'),end=text.indexOf('export async function createSuite(');
   if(start<0||end<=start)throw Error('EXPECTED_TRANSACTION_HELPERS');
   return{contents:"import {ControlError,mayWrite} from '../../packages/contracts/local';import {verifyScope} from './store';\n"+text.slice(start,end),loader:'ts'};
  });
 }}]
});
const expected=['apps/console/fleet_deployment.ts','apps/api/fleet_deployment.ts','apps/api/run_store.ts','apps/website/src/bridge.ts',
 'packages/contracts/fleet_deployment.ts','packages/contracts/local.ts','tests/fixtures/fleet_retry/tests.ts','tests/fixtures/fleet_retry/ports.ts',
 'tests/fixtures/fleet_recovery/dom.ts','tests/fixtures/fleet_recovery/ports.ts'].sort();
if(JSON.stringify(Object.keys(result.metafile.inputs).sort())!==JSON.stringify(expected)||edges.length!==7)throw Error('FLEET_RETRY_SOURCE_GRAPH_CHANGED');
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
fs.writeFileSync(output+'.meta.json',JSON.stringify(result.metafile,null,2)+'\n');
fs.writeFileSync(output+'.review.json',JSON.stringify({scope:'ActualFleetDeploymentHandlersWithControlledDatabaseAuthorityHTTPDOMNoServices',edges,
 sourcePins:Object.fromEntries(expected.map(p=>[p,sha(root+'/'+p)])),bundleSha256:sha(output)},null,2)+'\n');
