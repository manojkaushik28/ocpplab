import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const output = path.resolve(process.argv[2] || '');
const root = process.cwd();
const tests = 'tests/fixtures/assistant_recovery/';
if (!output.startsWith(root + '/.local/')) throw Error('OWNED_OUTPUT_REQUIRED');
const result = await esbuild.build({
  entryPoints: [tests + 'tests.ts'], outfile: output, bundle: true,
  format: 'cjs', platform: 'node', metafile: true, logLevel: 'silent',
  banner: {js: 'globalThis.location = {pathname:"/w/owned/e/local/assistant"};'},
  plugins: [{name:'controlled-auth-notice',setup(build) {
    build.onResolve({filter:/^\.\/auth\.js$/}, args => {
      if (path.relative(root,args.importer) !== 'apps/console/assistant.ts') throw Error('UNEXPECTED_AUTH_IMPORT');
      return {path:path.join(root,tests,'ports.ts')};
    });
  }}]
});
const expected = ['apps/console/assistant.ts','apps/console/assistant_history.ts','apps/console/context.ts',
  tests+'ports.ts',tests+'tests.ts','tests/fixtures/fleet_recovery/dom.ts'];
if (JSON.stringify(Object.keys(result.metafile.inputs).sort()) !== JSON.stringify(expected.sort())) {
  throw Error('EXACT_CONSOLE_INPUTS_REQUIRED');
}
fs.writeFileSync(output+'.meta.json',JSON.stringify(result.metafile,null,2)+'\n');
