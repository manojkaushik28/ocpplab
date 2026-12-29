import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build,transformSync} from 'esbuild';
const root=process.cwd(),input=path.resolve(process.argv[2]||''),output=path.resolve(process.argv[3]||'');
assert(input.startsWith(root+'/.local/qualification/'));assert(output.startsWith(root+'/.local/qualification/'));
const owned=JSON.parse(fs.readFileSync(input,'utf8'));
assert.equal(owned.source,fs.readFileSync('packages/clients/examples/retained_traces.ts','utf8'));
const result=await build({entryPoints:['packages/clients/typescript/src/index.ts'],outfile:output,bundle:true,platform:'node',format:'cjs',metafile:true,logLevel:'silent'});
assert.deepEqual(Object.keys(result.metafile.inputs).sort(),['packages/clients/typescript/src/index.ts','packages/clients/typescript/src/operations.ts','packages/clients/typescript/src/operation_limits.ts'].sort());
const {Client}=createRequire(import.meta.url)(output);
const {code}=transformSync(owned.source,{loader:'ts',format:'esm'});
const {inspectTraceWindow,inspectTrace,exportSelectedTrace}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const config={baseUrl:'http://127.0.0.1:1',workspaceId:owned.record.workspaceId,environmentId:owned.record.environmentId,token:'synthetic-guide-only'};
const original=fetch,requests=[];let refusal=0,checks=0;
globalThis.fetch=async(url,init)=>{
 requests.push({method:init.method,path:new URL(url).pathname});assert.equal(init.method,'GET');assert.equal(init.redirect,'error');
 if(refusal)return new Response(JSON.stringify({error:{code:refusal===403?'ACCESS_DENIED':'EVIDENCE_EXPIRED',requestId:'guide-request'}}),{status:refusal});
 if(String(url).endsWith('/trace-imports'))return new Response(JSON.stringify({items:[],limit:200,truncated:false}));
 if(String(url).endsWith('/export'))return new Response(owned.bundle);
 return new Response(JSON.stringify({record:owned.record,bundle:owned.bundle}));
};
try{
 const client=new Client(config);
 assert.deepEqual(await inspectTraceWindow(client),{items:[],limit:200,truncated:false});checks++;
 assert.equal((await inspectTrace(client,owned.record.id)).bundle,owned.bundle);checks++;
 const file=await exportSelectedTrace(client,owned.record);assert.equal(new TextDecoder().decode(file.data),owned.bundle);assert.equal(file.selectedRevision,owned.record.revision);checks++;
 assert.deepEqual(requests.map(value=>value.path.split('/').slice(-1)[0]),['trace-imports',owned.record.id,'export']);checks++;
 for(const status of [403,410]){refusal=status;const before=requests.length;await assert.rejects(exportSelectedTrace(client,owned.record),{status,code:status===403?'ACCESS_DENIED':'EVIDENCE_EXPIRED'});assert.equal(requests.length,before+1);checks++;}
 console.log(JSON.stringify({status:'Passed',checks,network:false,currentIAM:false}));
}finally{globalThis.fetch=original;}
