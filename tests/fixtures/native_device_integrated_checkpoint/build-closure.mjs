/** Parse/bundle current Root Main to inventory actual imports. Never execute it. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from '../../node_modules/esbuild/lib/main.js';
const directory=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(directory,'../..');
try {
  if(process.cwd()!==root||process.argv.length!==2)throw Error();
  for(const name of ['source-closure.cjs','source-closure.meta.json'])if(fs.existsSync(path.join(directory,name)))throw Error();
  const result=await build({absWorkingDir:root,entryPoints:['apps/api/main.ts'],bundle:true,platform:'node',format:'cjs',outfile:path.join(directory,'source-closure.cjs'),metafile:true,logLevel:'silent',alias:{'@evlab/ocpp201-private-validator':'./.local/ocpp201-runtime/runtime/private-validations.js','@evlab/ocpp201-private-build':'./.local/ocpp201-runtime/runtime/pinned_build.js'}});
  fs.writeFileSync(path.join(directory,'source-closure.meta.json'),JSON.stringify(result.metafile,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({status:'ParsedNotExecuted',inputs:Object.keys(result.metafile.inputs).length}));
}catch { console.error('ROOT_MAIN_CLOSURE_FAILED');process.exitCode=1; }
