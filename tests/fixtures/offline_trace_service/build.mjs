import esbuild from'esbuild';import fs from'node:fs';import path from'node:path';import {fileURLToPath}from'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..'),out=process.argv[2];
if(!out||!path.resolve(out).startsWith(root+'/.local/qualification/offline-trace-'))throw Error('OWNED_TEST_OUTPUT_REQUIRED');
const result=await esbuild.build({absWorkingDir:root,entryPoints:['tests/fixtures/offline_trace_service/probe.ts'],outfile:path.join(out,'probe.cjs'),bundle:true,platform:'node',format:'cjs',external:['pg','jsonschema'],write:false,metafile:true});
for(const [name,v]of Object.entries(result.metafile.inputs))for(const edge of v.imports??[])if(edge.external&&!['pg','jsonschema','node:assert/strict','node:crypto','node:fs','node:http','node:perf_hooks'].includes(edge.path))throw Error('UNKNOWN_TEST_RUNTIME_IMPORT');
fs.writeFileSync(path.join(out,'probe.cjs'),result.outputFiles[0].contents);fs.writeFileSync(path.join(out,'metadata.json'),JSON.stringify(result.metafile,null,2)+'\n');
