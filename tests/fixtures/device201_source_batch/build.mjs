import {createRequire} from 'node:module';import path from 'node:path';
const [root,out]=process.argv.slice(2),require=createRequire(path.join(root,'package.json')),esbuild=require('esbuild');await esbuild.build({entryPoints:[path.join(root,'tests/fixtures/device201_source_batch/tests.ts')],bundle:true,platform:'node',format:'cjs',outfile:out});
