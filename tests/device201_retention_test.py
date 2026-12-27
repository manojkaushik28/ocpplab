"""Device-only inactive retention: source census + controlled SQL double, no PG/IAM."""
from pathlib import Path
import importlib.util,json,subprocess,tempfile,unittest,hashlib,shutil
ROOT=Path(__file__).resolve().parents[1]
FIXTURE=ROOT/'tests/fixtures/device201_retention'
class DeviceRetentionTests(unittest.TestCase):
 def test_schema_census(self):
  spec=importlib.util.spec_from_file_location('device_retention_schema_census',FIXTURE/'schema_census.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);v=module.census();self.assertEqual((v['schemaFiles'],v['tables'],v['privateFamilies'],v['retainedTables']),(9,50,16,34));self.assertFalse(v['PG'])
 def test_census_negative_mutations(self):
  (ROOT/'.local').mkdir(exist_ok=True)
  original=json.loads((FIXTURE/'inventory.json').read_text())
  changes=['extra_schema','unknown_private_table','private_field_in_metadata','missing_private_family','shared_revision_target','normal_import']
  for change in changes:
   with self.subTest(change=change),tempfile.TemporaryDirectory(prefix='dev046-retention-census-',dir=ROOT/'.local')as folder:
    owned=Path(folder);fixture=owned/'tests/fixtures/device201_retention';fixture.mkdir(parents=True);(fixture/'inventory.json').write_text(json.dumps(original));paths=[*original['schemaPins'],'apps/api/device201/retention.ts','apps/api/operations.ts','apps/api/main.ts']
    for name in paths:
     target=owned/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/name,target)
    source=owned/'apps/api/device201/source/schema.proposal.sql';expected='DEVICE_RETENTION_PRIVATE_FAMILY_CENSUS_CHANGED'
    if change=='extra_schema':(owned/'apps/api/device201/unreviewed.sql').write_text('-- unreviewed relation');expected='DEVICE_RETENTION_NINE_SCHEMA_REVIEW_REQUIRED'
    elif change=='unknown_private_table':source.write_text(source.read_text()+"\nCREATE TABLE evlab.device201_unreviewed_private(workspace_id text,environment_id text,run_id text,payload jsonb);\n")
    elif change=='private_field_in_metadata':source.write_text(source.read_text().replace('CREATE TABLE evlab.device201_run_metadata(', 'CREATE TABLE evlab.device201_run_metadata(authority_reference text,'))
    elif change=='missing_private_family':source.write_text(source.read_text().replace('CREATE TABLE evlab.device201_run_secrets(', 'CREATE TABLE evlab.device201_unreviewed_seed('))
    elif change=='shared_revision_target':
     target=owned/'apps/api/device201/retention.ts';target.write_text(target.read_text().replace(" 'device201_comparison_payloads'", " 'device201_extension_payloads','device201_comparison_payloads'",1));expected='DEVICE_RETENTION_FIXED_TABLE_ORDER_CHANGED'
    else:
     target=owned/'apps/api/operations.ts';target.write_text(target.read_text()+"\nimport {purgeDevicePrivate} from './device201/retention';\n");expected='DEVICE_RETENTION_UNEXPECTED_NORMAL_IMPORT'
    if change in ['unknown_private_table','private_field_in_metadata','missing_private_family']:
     revised=json.loads((fixture/'inventory.json').read_text());revised['schemaPins']['apps/api/device201/source/schema.proposal.sql']=hashlib.sha256(source.read_bytes()).hexdigest();(fixture/'inventory.json').write_text(json.dumps(revised))
    spec=importlib.util.spec_from_file_location('controlled_retention_census_mutation',FIXTURE/'schema_census.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);module.ROOT=owned;module.HERE=fixture
    with self.assertRaisesRegex(RuntimeError,expected):module.census()
 def test_controlled_sql_semantics(self):
  (ROOT/'.local').mkdir(exist_ok=True)
  with tempfile.TemporaryDirectory(prefix='dev046-retention-control-',dir=ROOT/'.local')as folder:
   owned=Path(folder);config={'extends':str(ROOT/'tsconfig.json'),'compilerOptions':{'rootDir':str(ROOT),'noEmit':True,'resolveJsonModule':True},'include':[str(ROOT/'apps/api/device201/retention.ts'),str(FIXTURE/'fixture.ts'),str(FIXTURE/'tests.ts')],'exclude':[]};(owned/'tsconfig.json').write_text(json.dumps(config));t=subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'-p',str(owned/'tsconfig.json')],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(t.returncode,0,t.stdout+t.stderr);self.assertEqual(t.stdout+t.stderr,'')
   build="""const fs=require('node:fs');require('esbuild').build({entryPoints:[process.argv[1]],bundle:true,platform:'node',format:'esm',outfile:process.argv[2],metafile:true}).then(r=>fs.writeFileSync(process.argv[2]+'.meta.json',JSON.stringify(r.metafile)));""";bundle=owned/'tests.mjs';b=subprocess.run(['node','-e',build,str(FIXTURE/'tests.ts'),str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(b.returncode,0,b.stderr);self.assertEqual(b.stderr,'');meta=json.loads(Path(str(bundle)+'.meta.json').read_text());expected={str((ROOT/'apps/api/device201/retention.ts').relative_to(ROOT)),*[str((FIXTURE/n).relative_to(ROOT)) for n in ['fixture.ts','tests.ts','inventory.json']]};self.assertEqual(set(meta['inputs']),expected)
   for n in meta['inputs']:self.assertFalse(n=='apps/api/auth.ts' or n.endswith('/apps/api/auth.ts') or '/.local/identity/' in n)
   for item in meta['outputs'].values():
    for imported in item['imports']:self.assertTrue(not imported.get('external') or imported['path']=='node:assert/strict')
   # Never execute a bundle after any metadata/import rejection.
   result=subprocess.run(['node',str(bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(result.returncode,0,result.stderr);self.assertEqual(result.stderr,'');value=json.loads(result.stdout);self.assertEqual(value['status'],'PassedControlledOnly');self.assertEqual(value['caseCount'],75);self.assertFalse(value['PG']);self.assertFalse(value['native']);self.assertTrue(value['ledgerUnchanged'] and value['noPrivatePayloadSelected'])
if __name__=='__main__':unittest.main()
