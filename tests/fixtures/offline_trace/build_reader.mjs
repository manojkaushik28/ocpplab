// Reader-only unit graph: the five UNUSED service exports are exact denied
// fixture ports. No dispatch/persistence/authority claim is made by this test.
import esbuild from 'esbuild';import fs from 'node:fs';import path from 'node:path';
const root=process.cwd(),out=process.argv[2];if(!out)throw Error('OUTPUT_REQUIRED');
const routes=path.join(root,'apps/api/offline_trace/routes.ts');
const result=await esbuild.build({entryPoints:['tests/fixtures/offline_trace/body_reader.ts'],outfile:out,bundle:true,platform:'node',format:'cjs',metafile:true,write:false,logLevel:'silent',plugins:[{name:'unused-service-denied',setup(build){build.onResolve({filter:/^\.\/service$/},args=>args.importer===routes?{path:'unused-service-denied',namespace:'controlled-fixture',sideEffects:false}:null);build.onLoad({filter:/.*/,namespace:'controlled-fixture'},()=>({contents:'const denied=()=>{throw Error("UNUSED_SERVICE_PORT_CALLED")};export {denied as createTraceImport,denied as listTraceImports,denied as getTraceImport,denied as reviewTraceImport,denied as deleteTraceImport};',loader:'js'}));}}]});
const expected=new Set(['tests/fixtures/offline_trace/body_reader.ts','apps/api/offline_trace/routes.ts','packages/contracts/local.ts','packages/contracts/trace_import_records.ts','controlled-fixture:unused-service-denied']);
for(const input of Object.keys(result.metafile.inputs))if(!expected.delete(input))throw Error('UNEXPECTED_READER_INPUT');if(expected.size)throw Error('MISSING_READER_INPUT');
for(const output of Object.values(result.metafile.outputs))for(const edge of output.imports)if(!edge.external||!['node:assert/strict','node:events'].includes(edge.path))throw Error('UNEXPECTED_READER_OUTPUT_EDGE');
fs.writeFileSync(out,result.outputFiles[0].contents);fs.writeFileSync(out+'.meta.json',JSON.stringify(result.metafile));
