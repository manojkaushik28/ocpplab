// Reproduce only the public example data, from the existing pure project catalog.
import fs from 'node:fs';
import esbuild from 'esbuild';
import {createRequire} from 'node:module';
const root = process.cwd();
if (fs.statfsSync(root).bavail * fs.statfsSync(root).bsize < 1073741824) throw Error('DISK_FLOOR');
const source = `import {CASE_CATALOG_REVISION, CASE_SOURCE, ORIGINAL_CASES} from './packages/contracts/case_catalog';
import {suiteInput} from './packages/contracts/runs';
import {referenceInput} from './packages/contracts/reference';
import {createHash} from 'node:crypto';
const canonical=(v:any):string=>JSON.stringify(v===null||typeof v!=='object'?v:Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(canonical(v[k]))])));
module.exports={catalog:{revision:CASE_CATALOG_REVISION,source:CASE_SOURCE,modules:[...new Set(ORIGINAL_CASES.map(x=>x.moduleId))],items:ORIGINAL_CASES},selections:ORIGINAL_CASES.map(item=>{const normalized=suiteInput(item.definition),definition={...normalized,reference:referenceInput(normalized.reference)};return {policyRevision:'local-catalog-evidence@1',catalogRevision:CASE_CATALOG_REVISION,caseId:item.id,caseRevision:item.revision,moduleId:item.moduleId,title:item.title,protocol:item.protocol,role:item.role,kind:item.kind,required:item.required,source:item.source,definitionSha256:createHash('sha256').update(canonical(definition)).digest('hex'),manualChecks:item.manualChecks};})};`;
const result = await esbuild.build({stdin: {contents: source, loader: 'ts', resolveDir: root}, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent'});
const module = {exports: {}};
Function('module', 'exports', 'require', result.outputFiles[0].text)(module, module.exports, createRequire(import.meta.url));
fs.writeFileSync(root + '/packages/clients/examples/case_originals.json', JSON.stringify(module.exports, null, 2) + '\n');
