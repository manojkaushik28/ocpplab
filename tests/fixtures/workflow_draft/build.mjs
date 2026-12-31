import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import esbuild from 'esbuild';

const root=process.cwd(),output=path.resolve(process.argv[2]||'');
if(!output.startsWith(root+'/.local/'))throw Error('OWNED_DRAFT_FIXTURE_REQUIRED');
const edges=[];
const authImporters=new Set(['apps/console/report_view.ts','apps/console/authorization_catalog.ts']);
const result=await esbuild.build({
 entryPoints:[root+'/tests/fixtures/workflow_draft/tests.ts'],outfile:output,bundle:true,platform:'node',format:'cjs',metafile:true,logLevel:'silent',
 plugins:[{name:'owned-workflow-draft-ports',setup(build){
  build.onResolve({filter:/^\.\/(auth|context)\.js$/},args=>{
   const importer=path.relative(root,args.importer);
   if(!importer.startsWith('apps/console/') || args.path==='./auth.js'&&!authImporters.has(importer))throw Error('UNEXPECTED_PORT');
   edges.push(importer+':'+args.path);
   return {path:root+'/tests/fixtures/workflow_draft/ports.ts'};
  });
  build.onLoad({filter:/\/apps\/website\/src\/bridge\.ts$/},args=>{
   const text=fs.readFileSync(args.path,'utf8'),start=text.indexOf('export function escapeHtml'),end=text.indexOf('const root = document');
   if(start<0||end<=start)throw Error('EXPECTED_BRIDGE_HELPERS');
   return {contents:text.slice(start,end),loader:'ts'};
  });
 }}]
});
const inputs=Object.keys(result.metafile.inputs).sort();
const expected=['apps/console/authorization_catalog.ts','apps/console/case_catalog.ts','apps/console/evidence_view.ts','apps/console/report_view.ts','apps/console/runs.ts',
 'apps/console/workflow_draft.ts','apps/console/suite_builder.ts','apps/website/src/bridge.ts','packages/contracts/artifacts.ts',
 'packages/contracts/authorization_catalog.ts','packages/contracts/console_workflow.ts','packages/contracts/local.ts',
 'packages/contracts/session_states.ts','packages/contracts/workflow.ts',
 'packages/ui/form_submission.ts','tests/fixtures/fleet_recovery/dom.ts','tests/fixtures/workflow_draft/ports.ts','tests/fixtures/workflow_draft/tests.ts'].sort();
if(JSON.stringify(inputs)!==JSON.stringify(expected))throw Error('DRAFT_CLOSURE_CHANGED '+JSON.stringify(inputs));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
fs.writeFileSync(output+'.meta.json',JSON.stringify(result.metafile,null,2)+'\n');
fs.writeFileSync(output+'.review.json',JSON.stringify({scope:'MountedSuiteHandlersWithControlledDOMStorageAndTimers',edges,
 sourcePins:Object.fromEntries(inputs.map(p=>[p,sha(root+'/'+p)])),bundleSha256:sha(output)},null,2)+'\n');
