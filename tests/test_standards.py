"""Prove artifact tampering and real publication leaks fail the local guard."""
import copy
import io
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from standards_guard import assert_no_normative_assets, inspect_bundle, load_review, verify_local_artifacts


class StandardsBoundary(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='evlab-standards-')
        self.addCleanup(self.temp.cleanup)
        self.tree = Path(self.temp.name)
        self.review = load_review()
        self.baseline = json.loads((ROOT / 'docs/standards/ocpp16-baseline-candidate.json').read_text())
        self.archive = (ROOT / '.local/standards/ocpp-1.6-official-bundle.zip').read_bytes()
        with zipfile.ZipFile(io.BytesIO(self.archive)) as z:
            self.schema = z.read('OCPP_1.6_documentation/schemas/json/BootNotification.json')

    def test_renamed_official_schema_is_rejected(self):
        (self.tree / 'innocent.json').write_bytes(self.schema)
        with self.assertRaisesRegex(ValueError, 'artifact'):
            assert_no_normative_assets(self.tree)

    def test_reformatted_and_embedded_schema_is_rejected(self):
        schema = json.loads(self.schema)
        for body in [json.dumps(schema, sort_keys=True), 'const schema = ' + json.dumps(json.dumps(schema)) + ';']:
            (self.tree / 'module.js').write_text(body)
            with self.assertRaisesRegex(ValueError, 'schema body'):
                assert_no_normative_assets(self.tree)

    def test_repacked_artifact_is_rejected(self):
        with zipfile.ZipFile(self.tree / 'download.zip', 'w', zipfile.ZIP_DEFLATED) as z:
            z.writestr('renamed.json', self.schema)
        with self.assertRaisesRegex(ValueError, 'artifact'):
            assert_no_normative_assets(self.tree)

    def test_public_symlink_is_rejected(self):
        (self.tree / 'public').symlink_to(ROOT / '.local/standards', target_is_directory=True)
        with self.assertRaisesRegex(ValueError, 'Symlink'):
            assert_no_normative_assets(self.tree)

    def test_metadata_and_original_synthetic_example_are_allowed(self):
        (self.tree / 'metadata.json').write_text(json.dumps(self.review))
        (self.tree / 'example.json').write_text(json.dumps([2, 'example', 'Heartbeat', {}]))
        self.assertEqual(assert_no_normative_assets(self.tree), 2)

    def test_changed_archive_or_manifest_digest_is_rejected(self):
        with self.assertRaisesRegex(ValueError, 'Archive differs'):
            inspect_bundle(self.archive + b'tamper', self.baseline)
        altered = copy.deepcopy(self.baseline)
        altered['artifacts'][0]['sha256'] = '0' * 64
        with self.assertRaisesRegex(ValueError, 'Artifact differs'):
            inspect_bundle(self.archive, altered)

    def copy_local_fixture(self):
        for path in ['docs/standards/ocpp16-baseline-candidate.json', 'docs/standards/ocpp16-local-review.json',
                     'apps/api/ocpp16.ts', '.local/standards/ocpp-1.6-official-bundle.zip',
                     *self.review['transportProvenance']['implementation'], *self.review['transportProvenance']['evidence']]:
            target = self.tree / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / path, target)
        for artifact in self.baseline['artifacts']:
            path = '.local/standards/OCPP_1.6_documentation/' + artifact['path']
            target = self.tree / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / path, target)

    def test_cached_schema_and_pdf_tampering_is_rejected(self):
        self.copy_local_fixture()
        for name in ['schemas/json/BootNotification.json', 'ocpp-1.6 edition 2.pdf']:
            target = self.tree / '.local/standards/OCPP_1.6_documentation' / name
            original = target.read_bytes()
            target.write_bytes(original + b' ')
            with self.assertRaisesRegex(ValueError, 'Local artifact differs'):
                verify_local_artifacts(self.tree)
            target.write_bytes(original)
        self.assertEqual(verify_local_artifacts(self.tree)['actionPairs'], 28)

    def test_missing_provenance_or_changed_subset_is_rejected(self):
        self.copy_local_fixture()
        path = self.tree / 'docs/standards/ocpp16-local-review.json'
        altered = copy.deepcopy(self.review)
        altered['actions'].pop()
        path.write_text(json.dumps(altered))
        with self.assertRaisesRegex(ValueError, 'exactly once'):
            verify_local_artifacts(self.tree)
        path.write_text(json.dumps(self.review))
        source = self.tree / 'apps/api/ocpp16.ts'
        source.write_text(source.read_text().replace("'BootNotification', 'Heartbeat'", "'BootNotification', 'Reset'"))
        with self.assertRaisesRegex(ValueError, 'Implemented actions differ'):
            verify_local_artifacts(self.tree)


if __name__ == '__main__':
    unittest.main()
