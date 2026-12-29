import esbuild from'esbuild';import fs from'node:fs';import path from'node:path';
const root=process.cwd(),out=path.resolve(process.argv[2]||'');if(!out.startsWith(root+'/.local/'))throw Error('OWNED_OUTPUT_REQUIRED');
const value=await esbuild.build({entryPoints:['tests/fixtures/skill_install/generate.ts'],bundle:true,platform:'node',format:'cjs',outfile:out,metafile:true,logLevel:'silent'});
const inputs=Object.keys(value.metafile.inputs);if(!inputs.includes('apps/cli/skills.ts')||!inputs.includes('packages/contracts/catalog.ts')||inputs.some(n=>n.startsWith('apps/api/')))throw Error('ACTUAL_PURE_GENERATOR_REQUIRED');fs.writeFileSync(out+'.meta.json',JSON.stringify(value.metafile,null,2)+'\n');
