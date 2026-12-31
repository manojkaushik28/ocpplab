import esbuild from 'esbuild';import fs from 'node:fs';import path from 'node:path';
const output=path.resolve(process.argv[2]||''),root=process.cwd();if(!output.startsWith(root+'/.local/qualification/offline-sdk-mcp-'))throw Error('OWNED_SDK_OUTPUT_REQUIRED');
const result=await esbuild.build({entryPoints:['tests/fixtures/offline_trace_sdk_mcp/client.ts'],outfile:path.join(output,'typescript-sdk.cjs'),bundle:true,platform:'node',format:'cjs',metafile:true,write:false,logLevel:'silent'});
const expected=new Set(['tests/fixtures/offline_trace_sdk_mcp/client.ts','packages/clients/typescript/src/index.ts','packages/clients/typescript/src/operations.ts','packages/clients/typescript/src/operation_limits.ts','packages/contracts/imported_trace.ts']);
for(const input of Object.keys(result.metafile.inputs))if(!expected.delete(input))throw Error('UNEXPECTED_SDK_GRAPH_INPUT');if(expected.size)throw Error('MISSING_SDK_GRAPH_INPUT');
for(const output of Object.values(result.metafile.outputs))for(const edge of output.imports)if(!edge.external||!['node:assert/strict','node:fs','node:path'].includes(edge.path))throw Error('UNEXPECTED_SDK_RUNTIME_EDGE');
fs.writeFileSync(path.join(output,'typescript-sdk.cjs'),result.outputFiles[0].contents);fs.writeFileSync(path.join(output,'typescript-sdk.meta.json'),JSON.stringify(result.metafile,null,2)+'\n');
