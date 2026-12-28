import {createRequire} from 'node:module';
import {existsSync,lstatSync,realpathSync,writeFileSync,readFileSync} from 'node:fs';
import path from 'node:path';
const root=process.cwd(),args=process.argv.slice(2);
if(args.length!==1||!path.isAbsolute(args[0]))throw Error('OWNED_TEST_OUTPUT_REQUIRED');
const directory=args[0],stat=lstatSync(directory);
if(realpathSync(directory)!==directory||!stat.isDirectory()||stat.isSymbolicLink()||stat.uid!==process.getuid()||(stat.mode&0o077)!==0)throw Error('OWNED_PRIVATE_TEST_DIRECTORY_REQUIRED');
const names=['runtime.cjs','runtime-meta.json','browser.js','browser-meta.json'];
if(names.some(name=>existsSync(directory+'/'+name)))throw Error('FRESH_OUTPUTS_REQUIRED');
const require=createRequire(root+'/package.json'),esbuild=require('esbuild');
const product='packages/ui/trace_payload_validation.ts',fixture='tests/fixtures/trace_payload_validation_ui/runtime.ts';
for(const mode of ['node','browser']){
 const node=mode==='node',outfile=directory+(node?'/runtime.cjs':'/browser.js');
 const result=await esbuild.build({entryPoints:[root+'/'+(node?fixture:product)],bundle:true,platform:mode,format:node?'cjs':'esm',outfile,metafile:true,logLevel:'silent'});
 const expected=[product,'packages/contracts/imported_trace.ts',...(node?[fixture,'tests/fixtures/ocpp201_device_journal_ui/dom.ts']:[])].sort();
 if(JSON.stringify(Object.keys(result.metafile.inputs).sort())!==JSON.stringify(expected))throw Error('EXACT_UI_SOURCE_GRAPH_REQUIRED');
 for(const row of Object.values(result.metafile.inputs))for(const edge of row.imports??[])if(edge.external&&(!node||edge.path!=='node:assert/strict'))throw Error('UNEXPECTED_UI_IMPORT');
 for(const row of Object.values(result.metafile.outputs))for(const edge of row.imports??[])if(!node||edge.path!=='node:assert/strict'||!edge.external)throw Error('CLOSED_EMITTED_IMPORTS_REQUIRED');
 if(!node&&/\b(?:Buffer|require|process|fetch|WebSocket|XMLHttpRequest|setTimeout|setInterval|localStorage|sessionStorage|indexedDB)\b/.test(readFileSync(outfile,'utf8')))throw Error('INJECTED_PORT_ONLY_BROWSER_OUTPUT_REQUIRED');
 writeFileSync(directory+(node?'/runtime-meta.json':'/browser-meta.json'),JSON.stringify(result.metafile,null,2)+'\n');
}
