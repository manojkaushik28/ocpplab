import esbuild from 'esbuild';import fs from 'node:fs';import path from 'node:path';
const output=path.resolve(process.argv[2]||''),root=process.cwd();
if(!output.startsWith(root+'/.local/qualification/validated-clients-'))throw Error('OWNED_VALIDATED_CLIENT_OUTPUT_REQUIRED');
const result=await esbuild.build({entryPoints:['tests/fixtures/validated_trace_sdk_iam/client.ts'],outfile:path.join(output,'typescript-client.cjs'),bundle:true,platform:'node',format:'cjs',metafile:true,write:false,logLevel:'silent'});
const expected=new Set(['tests/fixtures/validated_trace_sdk_iam/client.ts','packages/clients/typescript/src/index.ts','packages/clients/typescript/src/operations.ts','packages/clients/typescript/src/operation_limits.ts']);
for(const input of Object.keys(result.metafile.inputs))if(!expected.delete(input))throw Error('UNEXPECTED_VALIDATED_CLIENT_INPUT');if(expected.size)throw Error('MISSING_VALIDATED_CLIENT_INPUT');
for(const output of Object.values(result.metafile.outputs))for(const edge of output.imports)if(!edge.external||!['node:assert/strict','node:fs','node:path'].includes(edge.path))throw Error('UNEXPECTED_VALIDATED_CLIENT_RUNTIME_EDGE');
fs.writeFileSync(path.join(output,'typescript-client.cjs'),result.outputFiles[0].contents);fs.writeFileSync(path.join(output,'typescript-client.meta.json'),JSON.stringify(result.metafile,null,2)+'\n');
