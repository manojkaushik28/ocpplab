import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import esbuild from 'esbuild';
const root = process.cwd(), out = path.resolve(process.argv[2] || '');
if (!out.startsWith(root + '/.local/qualification/')) throw Error('OWNED_QUICKSTART_OUTPUT_REQUIRED');
const result = await esbuild.build({entryPoints:['tests/fixtures/quickstart_paging/cli.ts'],outfile:out,bundle:true,platform:'node',format:'cjs',metafile:true,logLevel:'silent'});
const inputs = Object.keys(result.metafile.inputs).sort();
for (const required of ['apps/cli/call.ts','apps/cli/input.ts','packages/contracts/catalog.ts','tests/fixtures/quickstart_paging/cli.ts']) {
  if (!inputs.includes(required)) throw Error('ACTUAL_CLI_AND_CATALOG_REQUIRED');
}
if (inputs.some(source => source.startsWith('apps/api/') || source.startsWith('.local/') || /apps\/cli\/(main|keyring|developer_login)\.ts$/.test(source))) throw Error('NO_AUTH_SERVICE_OR_MAIN_ENTRY');
const sha = source => createHash('sha256').update(fs.readFileSync(source)).digest('hex');
fs.writeFileSync(out+'.meta.json', JSON.stringify(result.metafile,null,2)+'\n');
fs.writeFileSync(out+'.review.json', JSON.stringify({format:'dev081-cli-call-envelope@1',classification:'ActualPrepareCallAndCatalog_NotNativeCLIExecution',sourceTransforms:0,sourcePins:Object.fromEntries(inputs.map(source => [source,sha(source)])),bundleSha256:sha(out)},null,2)+'\n');
