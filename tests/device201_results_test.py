"""Finite device-result component tests. ControlledSQL/volatile ports are explicit.

This driver starts no PostgreSQL/IdP and proves no complete retained result or IAM.
Generated private-validator bundles stay in an owned temporary directory.
"""
from pathlib import Path
import json, os, re, subprocess, tempfile, unittest
SOURCE_ROOT=Path(__file__).resolve().parents[1]
ROOT=Path(os.environ.get('EVLAB_DEVICE_RESULTS_PROJECT_ROOT',str(SOURCE_ROOT))).resolve()
GROUPS=['controlled_tests','historical_tests','writer_tests','command_case_tests','model_normalize_tests','state_chain_tests','postgres_inventory_tests','case_order_source_tests','historical_settings_tests','terminal_normalize_tests','postgres_header_tests','command_completion_tests','runtime_completion_tests','state_original_tests','semantic_values_tests','case_admission_tests','final_state_tests','finalizer_writer_tests','cut_header_tests','reader_boundary_tests','default_composition_tests']
EXPECTED_COUNTS={'command_completion_tests': 9, 'case_order_source_tests': 18, 'cut_header_tests': 16, 'state_chain_tests': 11, 'historical_settings_tests': 10, 'semantic_values_tests': 16, 'writer_tests': 18, 'terminal_normalize_tests': 10, 'case_admission_tests': 16, 'historical_tests': 14, 'default_composition_tests': 6, 'model_normalize_tests': 15, 'command_case_tests': 14, 'reader_boundary_tests': 11, 'final_state_tests': 15, 'postgres_inventory_tests': 9, 'runtime_completion_tests': 12, 'finalizer_writer_tests': 6, 'controlled_tests': 30, 'postgres_header_tests': 18, 'state_original_tests': 8}
assert sum(EXPECTED_COUNTS.values())==282
class DeviceResultComponents(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory(prefix='evlab-device-result-tests-')
  cls.output=Path(cls.temp.name)
  script=cls.output/'bundle.mjs'
  script.write_text("import esbuild from 'esbuild';import path from 'node:path';import fs from 'node:fs';\nconst root=process.argv[2],entry=process.argv[3],output=process.argv[4],sourceRoot=process.argv[5],authEdges=[],databaseEdges=[];\nconst edges=new Map([['apps/api/run_store.ts','./auth'],['apps/api/operation_authority.ts','./auth'],['apps/api/device201/authority/capture.ts','../../auth'],['apps/api/device201/authority/established_ports.ts','../../auth'],['apps/api/device201/results/resource-access.ts','../../auth']]);\nconst result=await esbuild.build({entryPoints:[entry],bundle:true,preserveSymlinks:true,platform:'node',format:'cjs',outfile:output,metafile:true,alias:{'@evlab/ocpp201-private-validator':path.join(root,'.local/ocpp201-runtime/runtime/private-validations.js'),'@evlab/ocpp201-private-build':path.join(root,'.local/ocpp201-runtime/runtime/pinned_build.js')},plugins:[{name:'CLOSED_DENY_ONLY_COMPONENT_AUTH_NO_CONFIG',setup(build){build.onResolve({filter:/(^|\\/)auth$/},args=>{const rel=path.relative(sourceRoot,args.importer).split(path.sep).join('/');if(edges.get(rel)!==args.path)throw Error('UNREVIEWED_COMPONENT_AUTH_EDGE');authEdges.push({importer:rel,specifier:args.path});return{path:path.join(sourceRoot,'tests/fixtures/device201_results/forbidden_auth.ts')};});}},{name:'CONTROLLED_COMMON_DB_NO_DEFAULTS',setup(build){build.onResolve({filter:/^\\.\\/store$/},args=>{const rel=path.relative(sourceRoot,args.importer).split(path.sep).join('/');if(rel!=='apps/api/run_termination.ts')return null;databaseEdges.push({importer:rel,specifier:args.path});return{path:path.join(sourceRoot,'tests/fixtures/device201_terminal_bridge/common_database.ts')};});}}]});\nconst inputs=Object.keys(result.metafile.inputs),resolved=inputs.map(p=>path.resolve(root,p));if(inputs.some(p=>/(^|\\/)apps\\/api\\/auth\\.ts$/.test(p)))throw Error('REAL_AUTH_CONFIG_IMPORT_REFUSED');\nconst common=resolved.includes(path.join(sourceRoot,'apps/api/run_termination.ts'));if(databaseEdges.length!==(common?1:0)||common&&!resolved.includes(path.join(sourceRoot,'tests/fixtures/device201_terminal_bridge/common_database.ts')))throw Error('EXACT_CONTROLLED_COMMON_DATABASE_REQUIRED');\nfs.writeFileSync(output+'.meta.json',JSON.stringify(result.metafile));fs.writeFileSync(output+'.boundary.json',JSON.stringify({format:'controlled-result-boundary@1',realAuthInput:false,authEdges,commonDatabaseEdges:databaseEdges}));\n")
  # Node resolves build tooling from the declared project installation; no npm
  # network install, source replacement or generator fallback is performed.
  modules=ROOT/'node_modules'
  if not modules.is_dir():raise RuntimeError('Project dependencies are required')
  (cls.output/'node_modules').symlink_to(modules,target_is_directory=True)
  cls.script=script
 @classmethod
 def tearDownClass(cls):cls.temp.cleanup()
 def run_group(self,name):
  entry=SOURCE_ROOT/'tests/fixtures/device201_results'/f'{name}.ts'
  output=self.output/f'{name}.cjs'
  build=subprocess.run(['node',str(self.script),str(ROOT),str(entry),str(output),str(SOURCE_ROOT)],cwd=ROOT,text=True,capture_output=True,timeout=60)
  self.assertEqual(build.returncode,0,build.stdout+build.stderr)
  metadata=json.loads(Path(str(output)+'.meta.json').read_text());boundary=json.loads(Path(str(output)+'.boundary.json').read_text());inputs=list(metadata['inputs'])
  self.assertFalse(any(p.endswith('/apps/api/auth.ts') or p=='apps/api/auth.ts' for p in inputs))
  self.assertEqual(boundary['format'],'controlled-result-boundary@1');self.assertIs(boundary['realAuthInput'],False)
  self.assertEqual(sum(p.endswith('/device201_results/'+name+'.ts') for p in inputs),1)
  result=subprocess.run(['node','--test',str(output)],cwd=ROOT,text=True,capture_output=True,timeout=90)
  self.assertEqual(result.returncode,0,result.stdout+result.stderr)
  match=re.search(r'^# tests (\d+)$',result.stdout,re.M)
  self.assertIsNotNone(match,'Node test runner produced no count')
  self.assertEqual(int(match.group(1)),EXPECTED_COUNTS[name])
  for key,value in [('pass',EXPECTED_COUNTS[name]),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
  print(f'COMPONENT_COUNT {name} {match.group(1)}',flush=True)
def add_case(name):
 def method(self):self.run_group(name)
 method.__name__='test_'+name
 setattr(DeviceResultComponents,method.__name__,method)
for group in GROUPS:add_case(group)
if __name__=='__main__':unittest.main(verbosity=2)
