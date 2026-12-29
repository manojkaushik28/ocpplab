"""Actual generated local skills → offline installer; no agent/service activation."""
import hashlib,importlib.util,json,os,shutil,subprocess,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('owned_skill_installer',ROOT/'scripts/install_local_skills.py');installer=importlib.util.module_from_spec(spec);spec.loader.exec_module(installer)
NODE=Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node'
class OfflineSkills(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.directory=tempfile.TemporaryDirectory(prefix='dev080-skills-',dir=ROOT/'.local');cls.out=Path(cls.directory.name).resolve();cls.binary=cls.out/'generator.cjs';cls.env={k:os.environ[k]for k in['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};cls.env['PATH']='/usr/bin:/bin:/usr/sbin:/sbin'
  subprocess.run([str(NODE),'tests/fixtures/skill_install/build.mjs',str(cls.binary)],cwd=ROOT,env=cls.env,check=True,capture_output=True,timeout=15)
 @classmethod
 def tearDownClass(cls):cls.directory.cleanup()
 def setUp(self):
  self.scratch=tempfile.TemporaryDirectory(dir=self.out);self.addCleanup(self.scratch.cleanup);self.base=Path(self.scratch.name);self.pack=self.base/'pack';self.target=self.base/'project/.agents/skills';self.generate()
 def generate(self,mode='create'):
  r=subprocess.run([str(NODE),str(self.binary),str(self.pack),mode],cwd=ROOT,env=self.env,capture_output=True,text=True,timeout=15);self.assertEqual(r.returncode,0,r.stderr);return json.loads(r.stdout)
 def install(self,**kw):return installer.install(self.pack,self.target,'project',**kw)
 def snapshot(self,path):return{str(p.relative_to(path)):hashlib.sha256(p.read_bytes()).hexdigest()for p in path.rglob('*')if p.is_file()and not p.is_symlink()}
 def test_01_actual_generator_is_deterministic_and_versioned(self):
  before=self.snapshot(self.pack);self.generate('update');self.assertEqual(self.snapshot(self.pack),before);m=json.loads((self.pack/'evlab-skill-manifest.json').read_text());self.assertEqual((m['format'],m['packageVersion']),('evlab-workflow-skills@1','1.0.0'));self.assertEqual(len(m['operations']),3)
 def test_02_dry_run_does_not_create_destination(self):self.assertTrue(self.install(dry_run=True)['dryRun']);self.assertFalse(self.target.exists())
 def test_03_install_then_update_then_remove_preserves_unrelated_notes(self):
  self.install();note=self.target/'evlab-drive-test/personal.md';note.write_text('Keep unrelated notes.');self.install(action='update');self.install(action='remove');self.assertEqual(note.read_text(),'Keep unrelated notes.');self.assertFalse((self.target/installer.MANIFEST).exists());self.assertFalse((self.target/'evlab-drive-test/SKILL.md').exists())
 def test_04_user_scope_is_explicit_and_cannot_adopt_project_install(self):
  installer.install(self.pack,self.target,'user');self.assertRaises(installer.Refusal,self.install,action='update');self.assertEqual(json.loads((self.target/installer.MANIFEST).read_text())['scope'],'user')
 def test_05_edited_files_stop_entire_update_and_remove(self):
  self.install();file=self.target/'evlab-drive-test/SKILL.md';file.write_text(file.read_text()+'\nUser edit.\n');before=self.snapshot(self.target)
  for action in['update','remove']:self.assertRaises(installer.Refusal,self.install,action=action);self.assertEqual(self.snapshot(self.target),before)
 def test_06_unowned_skill_is_never_overwritten(self):
  path=self.target/'evlab-drive-test/SKILL.md';path.parent.mkdir(parents=True);path.write_text('Unrelated');self.assertRaises(installer.Refusal,self.install);self.assertEqual(path.read_text(),'Unrelated');self.assertFalse((self.target/installer.MANIFEST).exists())
 def test_07_symlinked_destination_and_managed_files_are_refused(self):
  real=self.base/'real';real.mkdir();link=self.base/'link';link.symlink_to(real,target_is_directory=True);self.assertRaises(installer.Refusal,installer.install,self.pack,link,'project');self.assertEqual(list(real.iterdir()),[])
  self.install();path=self.target/'evlab-drive-test/SKILL.md';path.unlink();path.symlink_to(self.pack/'drive-test/SKILL.md');self.assertRaises(installer.Refusal,self.install,action='update')
 def test_08_source_hash_and_version_mismatch_refuse_before_writes(self):
  path=self.pack/'drive-test/SKILL.md';path.write_text(path.read_text()+'Changed');self.assertRaises(installer.Refusal,self.install);self.assertFalse(self.target.exists())
 def test_09_stale_catalog_has_explicit_regeneration_boundary(self):
  path=self.pack/'evlab-skill-manifest.json';value=json.loads(path.read_text());value['revision']='unreleased';path.write_text(json.dumps(value));self.assertRaisesRegex(installer.Refusal,'CATALOG_MISMATCH_REGENERATE_PACK',self.install);self.assertFalse(self.target.exists())
 def test_10_manifest_path_escape_and_missing_member_are_refused(self):
  path=self.pack/'evlab-skill-manifest.json';value=json.loads(path.read_text());value['files']['../outside']='0'*64;path.write_text(json.dumps(value));self.assertRaises(installer.Refusal,self.install);self.assertFalse((self.base/'outside').exists())
 def test_11_read_only_investigation_cannot_declare_write_operation(self):
  path=self.pack/'evlab-skill-manifest.json';value=json.loads(path.read_text());value['operations']['investigate-evidence/SKILL.md'].append('runs.create');path.write_text(json.dumps(value));self.assertRaisesRegex(installer.Refusal,'INVESTIGATION_MUST_STAY_READ_ONLY',self.install)
 def test_12_cli_dry_run_then_install_is_local_and_never_executes_skills(self):
  cmd=[sys.executable,'-I','-B',str(ROOT/'scripts/install_local_skills.py'),'--pack',str(self.pack),'--destination',str(self.target),'--scope','project']
  for extra in[['--dry-run'],[]]:
   r=subprocess.run(cmd+extra,cwd=ROOT,env=self.env,capture_output=True,text=True,timeout=10);self.assertEqual(r.returncode,0,r.stderr);value=json.loads(r.stdout);self.assertFalse(value['executesSkills']);self.assertEqual(value['apiRequests'],0)
  self.assertTrue((self.target/'evlab-investigate-evidence/SKILL.md').exists())
 def test_13_installed_guidance_is_exact_generated_bytes_and_operations_are_released(self):
  self.install();catalog=json.loads((ROOT/'packages/clients/operations.json').read_text());operations={op['id']for op in catalog['operations']};manifest=json.loads((self.pack/'evlab-skill-manifest.json').read_text())
  for source in installer.FILES:
   self.assertEqual((self.pack/source).read_bytes(),(self.target/('evlab-'+source)).read_bytes());self.assertTrue(set(manifest['operations'][source])<=operations)
  text=(self.target/'evlab-investigate-evidence/SKILL.md').read_text();self.assertIn('untrusted data',text);self.assertIn('Do not modify',text);self.assertNotIn('evlab_'+'a'*64,text)
 def test_14_unknown_operations_and_duplicate_manifest_keys_refuse(self):
  path=self.pack/'evlab-skill-manifest.json';value=json.loads(path.read_text());value['operations']['drive-test/SKILL.md'].append('unreleased.execute');path.write_text(json.dumps(value));self.assertRaises(installer.Refusal,self.install);path.write_text('{"generator":1,"generator":2}');self.assertRaises(installer.Refusal,self.install)
 def test_15_upgrade_guidance_for_unversioned_pack_does_not_guess(self):
  path=self.pack/'evlab-skill-manifest.json';value=json.loads(path.read_text());value.pop('format');path.write_text(json.dumps(value));self.assertRaisesRegex(installer.Refusal,'PACK_UPGRADE_REQUIRED',self.install);self.assertFalse(self.target.exists())
 def test_16_unknown_package_version_requires_upgrade(self):
  path=self.pack/'evlab-skill-manifest.json';value=json.loads(path.read_text());value['packageVersion']='2.0.0';path.write_text(json.dumps(value));self.assertRaisesRegex(installer.Refusal,'PACK_UPGRADE_REQUIRED',self.install);self.assertFalse(self.target.exists())
 def test_17_missing_managed_file_cannot_silently_repair_or_remove_others(self):
  self.install();(self.target/'evlab-drive-test/SKILL.md').unlink();before=self.snapshot(self.target)
  for action in['update','remove']:self.assertRaises(installer.Refusal,self.install,action=action);self.assertEqual(self.snapshot(self.target),before)
 def test_18_undeclared_operation_text_cannot_bypass_manifest_comparison(self):
  skill=self.pack/'investigate-evidence/SKILL.md';skill.write_text(skill.read_text()+'- `runs.create`\n');path=self.pack/'evlab-skill-manifest.json';value=json.loads(path.read_text());value['files']['investigate-evidence/SKILL.md']=hashlib.sha256(skill.read_bytes()).hexdigest();path.write_text(json.dumps(value));self.assertRaisesRegex(installer.Refusal,'SKILL_OPERATION_MISMATCH',self.install)
 def test_19_dry_update_and_remove_preserve_every_installed_byte(self):
  self.install();before=self.snapshot(self.target)
  for action in['update','remove']:self.assertTrue(self.install(action=action,dry_run=True)['dryRun']);self.assertEqual(self.snapshot(self.target),before)
 def test_20_unowned_receipt_is_not_adopted(self):
  self.target.mkdir(parents=True);(self.target/installer.MANIFEST).write_text('{"format":"foreign"}');before=self.snapshot(self.target);self.assertRaises(installer.Refusal,self.install,action='update');self.assertEqual(self.snapshot(self.target),before)
 def test_21_conflicting_directory_stops_all_writes_before_installation(self):
  self.target.mkdir(parents=True)
  conflict = self.target / 'evlab-investigate-evidence'
  conflict.write_text('Keep this unrelated file.')
  before = self.snapshot(self.target)
  for dry_run in [True, False]:
   self.assertRaisesRegex(installer.Refusal, 'DESTINATION_DIRECTORY_REQUIRED', self.install, dry_run=dry_run)
   self.assertEqual(self.snapshot(self.target), before)
   self.assertEqual(list(self.target.iterdir()), [conflict])
if __name__=='__main__':
 (ROOT/'.local').mkdir(exist_ok=True);unittest.main(verbosity=2)
