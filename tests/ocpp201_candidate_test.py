"""Read-only OCPP 2.0.1 candidate verification; original files remain untouched."""
from pathlib import Path
import copy,io,json,shutil,stat,sys,tempfile,unittest,zipfile
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from ocpp201_candidate import verify_candidate,members
from standards_guard import assert_no_normative_assets
class CandidateInventory(unittest.TestCase):
 def setUp(self):
  self.temp=tempfile.TemporaryDirectory(prefix='evlab-candidate-');self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name);self.path=self.root/'docs/standards/ocpp201-baseline-candidate.json';self.path.parent.mkdir(parents=True);self.path.write_bytes((ROOT/'docs/standards/ocpp201-baseline-candidate.json').read_bytes());self.cache=self.root/'.local/standards/ocpp201-candidate';self.cache.mkdir(parents=True)
  for name in ['edition4.zip','errata-2026-11.zip','appendices-v1.5.zip']:shutil.copyfile(ROOT/'.local/standards/ocpp201-candidate'/name,self.cache/name)
 def manifest(self,edit):
  value=json.loads(self.path.read_text());edit(value);self.path.write_text(json.dumps(value))
 def test_01_original_inventory_is_complete_and_never_activates_runtime(self):
  value=verify_candidate(self.root);self.assertEqual((value['archives'],value['topLevelArtifacts'],value['nestedArtifacts'],value['schemas'],value['actionPairs']),(3,16,142,128,64));self.assertFalse(value['runtimeEnabled']);self.assertFalse(value['baselineSelected'])
 def test_02_changed_archive_bytes_are_refused(self):
  path=self.cache/'edition4.zip';path.write_bytes(path.read_bytes()+b'owned mutation')
  with self.assertRaisesRegex(ValueError,'archive differs'):verify_candidate(self.root)
 def test_03_changed_schema_identity_and_missing_member_are_refused(self):
  self.manifest(lambda v:v['schemas'][0].update(id='urn:owned:changed'))
  with self.assertRaisesRegex(ValueError,'schema inventory'):verify_candidate(self.root)
 def test_04_omitted_original_artifact_is_refused(self):
  self.manifest(lambda v:v['archives'][0]['artifacts'].pop())
  with self.assertRaisesRegex(ValueError,'artifact inventory'):verify_candidate(self.root)
 def test_05_unsafe_duplicate_and_symlink_members_are_refused(self):
  for names in [['../escape'],['/absolute'],['folder\\escape'],['same','same'],['symlink']]:
   stream=io.BytesIO()
   with zipfile.ZipFile(stream,'w') as z:
    for name in names:
     entry=zipfile.ZipInfo(name)
     if name=='symlink':entry.external_attr=(stat.S_IFLNK|0o777)<<16
     z.writestr(entry,b'owned original fixture')
   with self.assertRaisesRegex(ValueError,'Unsafe or duplicate'):members(stream.getvalue())
 def test_06_expanded_size_is_bounded_before_reading_members(self):
  stream=io.BytesIO()
  with zipfile.ZipFile(stream,'w') as z:z.writestr('owned.txt',b'four')
  with self.assertRaisesRegex(ValueError,'expanded archive'):members(stream.getvalue(),3)
 def test_07_cache_symlinks_are_refused_without_reading_their_target(self):
  path=self.cache/'edition4.zip';path.unlink();path.symlink_to(ROOT/'.local/standards/ocpp201-candidate/edition4.zip')
  with self.assertRaisesRegex(ValueError,'regular file'):verify_candidate(self.root)
 def test_08_changed_standalone_comparison_and_usage_do_not_enable_runtime(self):
  self.manifest(lambda v:v['standaloneComparisons'][0].update(matchesAllFiles=False))
  with self.assertRaisesRegex(ValueError,'standalone comparison'):verify_candidate(self.root)
  self.path.write_bytes((ROOT/'docs/standards/ocpp201-baseline-candidate.json').read_bytes());self.manifest(lambda v:v['usage'].update(runtime='Owned unauthorized activation'))
  with self.assertRaisesRegex(ValueError,'usage scope'):verify_candidate(self.root)
 def original_schema(self):
  with zipfile.ZipFile(self.cache/'edition4.zip') as z:
   nested=z.read('OCPP-2.0.1_all_files/OCPP-2.0.1_part3_JSON_schemas.zip')
  with zipfile.ZipFile(io.BytesIO(nested)) as z:return z.read('OCPP-2.0.1_part3_JSON_schemas/BootNotificationRequest.json')
 def test_09_original_reformatted_and_embedded_schema_publication_is_refused(self):
  public=self.root/'public';public.mkdir();schema=self.original_schema()
  for body in [schema,json.dumps(json.loads(schema),sort_keys=True).encode(),('const schema='+json.dumps(json.dumps(json.loads(schema)))+';').encode()]:
   (public/'original.js').write_bytes(body)
   with self.assertRaisesRegex(ValueError,'artifact|schema body'):assert_no_normative_assets(public)
 def test_10_renamed_and_repacked_normative_documents_are_refused(self):
  public=self.root/'public';public.mkdir()
  with zipfile.ZipFile(self.cache/'edition4.zip') as z:pdf=z.read('OCPP-2.0.1_all_files/OCPP-2.0.1_edition4_part0_introduction.pdf')
  path=public/'download.bin';path.write_bytes(pdf)
  with self.assertRaisesRegex(ValueError,'artifact'):assert_no_normative_assets(public)
  path.unlink()
  with zipfile.ZipFile(public/'bundle.zip','w') as z:z.writestr('renamed.bin',pdf)
  with self.assertRaisesRegex(ValueError,'artifact'):assert_no_normative_assets(public)
 def test_11_original_product_examples_and_inventory_metadata_are_allowed(self):
  public=self.root/'public';public.mkdir();(public/'candidate-metadata.json').write_bytes(self.path.read_bytes());(public/'example.json').write_text(json.dumps([2,'owned-original','Heartbeat',{}]));self.assertEqual(assert_no_normative_assets(public),2)
if __name__=='__main__':unittest.main(verbosity=2)
