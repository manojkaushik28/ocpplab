"""Publication boundary using original fixtures; no normative bodies are stored here.

Optional private-code cases read local ignored artifacts at execution time. They
skip on website-only checkouts; marker and archive protections remain testable.
"""
import gzip
import io
import json
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import standards_guard as guard


class Ocpp201Publication(unittest.TestCase):
    def setUp(self):
        private = ROOT / '.local'
        private.mkdir(exist_ok=True)
        self.temp = tempfile.TemporaryDirectory(prefix='publication-probe-', dir=private)
        self.addCleanup(self.temp.cleanup)
        self.work = Path(self.temp.name)
        self.public = self.work / 'public'
        self.public.mkdir()
        self.review = guard.load_review()

    def check(self, body, name='product.js', pattern='Private generated'):
        path = self.public / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)
        try:
            with self.assertRaisesRegex(ValueError, pattern):
                guard.assert_no_normative_assets(self.public, self.review)
        finally:
            path.unlink()

    @staticmethod
    def marked_source():
        # Original callable fixture, not generated from an official schema.
        return (b'export function validateOriginal(value){if(value===null)throw new Error("' +
                guard.PRIVATE_OCPP201_MARKER + b'");return typeof value==="object";}')

    @staticmethod
    def zip_bytes(entries):
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as archive:
            for name, body in entries:
                archive.writestr(name, body)
        return buffer.getvalue()

    @staticmethod
    def tar_bytes(name, body, kind=None):
        buffer = io.BytesIO()
        with tarfile.open(fileobj=buffer, mode='w') as archive:
            member = tarfile.TarInfo(name)
            member.size = len(body) if kind is None else 0
            if kind is not None:
                member.type = kind
                member.linkname = 'outside'
            archive.addfile(member, io.BytesIO(body) if kind is None else None)
        return buffer.getvalue()

    def test_literal_callable_marker_and_utf16_are_rejected(self):
        self.check(self.marked_source())
        self.check(self.marked_source().decode().encode('utf-16'))

    def test_js_json_and_html_escaped_markers_are_rejected(self):
        marker = guard.PRIVATE_OCPP201_MARKER.decode()
        encodings = [
            ''.join('\\u%04x' % ord(c) for c in marker),
            ''.join('\\x%02x' % ord(c) for c in marker),
            ''.join('\\u{%x}' % ord(c) for c in marker),
            ''.join('&#%d;' % ord(c) for c in marker),
            ''.join('&#x%x;' % ord(c) for c in marker),
        ]
        for encoded in encodings:
            with self.subTest(encoding=encoded[:12]):
                self.check(('<script>const source="' + encoded + '";</script>').encode())
        nested = encodings[0]
        for _ in range(3):
            nested = json.dumps(nested)
        self.check(nested.encode())
        self.check(('&quot;' + encodings[0].replace('\\', '&#92;') + '&quot;').encode())

    def test_private_actual_asset_names_and_encoded_names_are_rejected(self):
        for name in ['private-validations.js', 'private-validations.min.js',
                     'validators-selected.mjs', 'error-validations.js.map',
                     '%70rivate-validations.js', 'ocpp201-runtime/pinned_build.js',
                     '.local/ocpp201-runtime/work/source/entry.mjs',
                     'ocpp201-generated-validator.js']:
            with self.subTest(name=name):
                self.check(b'export const original=true;', name)

    def test_metadata_paths_candidates_and_original_examples_are_allowed(self):
        (self.public / 'metadata.json').write_text(json.dumps({
            'privateBuildPath': '.local/ocpp201-runtime/runtime/private-validations.js',
            'sourcePath': '.local/ocpp201-runtime/work/source/standalone.mjs',
            'artifactNames': ['private-validations.js', 'build-manifest.json'],
            'sha256': 'a' * 64,
            'status': 'Prototype only; role qualification Not run',
        }))
        shutil.copyfile(ROOT / 'docs/standards/ocpp201-baseline-candidate.json',
                        self.public / 'candidate.json')
        (self.public / 'example.json').write_text(json.dumps([2, 'original-example', 'Heartbeat', {}]))
        self.assertEqual(guard.assert_no_normative_assets(self.public, self.review), 3)

    def test_repacked_and_nested_zip_markers_and_private_names_are_rejected(self):
        marked = self.zip_bytes([('innocent.js', self.marked_source())])
        for body in [marked, self.zip_bytes([('nested.zip', marked)]),
                     self.zip_bytes([('private-validations.js', b'export const fixture=1;')])]:
            self.check(body, 'download.zip')

    def test_gzip_and_tar_gzip_markers_are_rejected(self):
        self.check(gzip.compress(self.marked_source()), 'download.js.gz')
        self.check(self.tar_bytes('ordinary.js', self.marked_source()), 'download.tar')
        self.check(gzip.compress(self.tar_bytes('ordinary.js', self.marked_source())), 'download.tar.gz')

    def test_original_safe_archives_are_allowed(self):
        (self.public / 'examples.zip').write_bytes(self.zip_bytes([('example.json', b'{"original":true}')]))
        (self.public / 'guide.txt.gz').write_bytes(gzip.compress(b'Original product guide.'))
        (self.public / 'examples.tar.gz').write_bytes(gzip.compress(self.tar_bytes('example.txt', b'Original example.')))
        self.assertEqual(guard.assert_no_normative_assets(self.public, self.review), 3)

    def test_archive_path_escapes_and_special_members_are_rejected(self):
        for name in ['../escape.js', '/absolute.js', 'C:/escape.js',
                     'safe\\escape.js', '%2e%2e/escape.js', 'safe/../../escape.js']:
            with self.subTest(name=name):
                self.check(self.zip_bytes([(name, b'original')]), 'download.zip', 'Unsafe publication path')
        link = zipfile.ZipInfo('link')
        link.create_system = 3
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        self.check(self.zip_bytes([(link, b'outside')]), 'download.zip', 'Unsafe or duplicate')
        for kind in [tarfile.SYMTYPE, tarfile.LNKTYPE]:
            self.check(self.tar_bytes('link', b'', kind), 'download.tar', 'Unsafe or duplicate')
        # Encoded aliases must also be treated as duplicate member names.
        self.check(self.zip_bytes([('same.js', b'a'), ('%73ame.js', b'b')]), 'download.zip', 'Unsafe or duplicate')

    def test_archive_expansion_and_depth_are_bounded(self):
        with patch.object(guard, 'MAX_PUBLICATION_ARCHIVE_BYTES', 256):
            self.check(gzip.compress(b'x' * 257), 'oversize.gz', 'size review')
            self.check(self.zip_bytes([('large.txt', b'x' * 257)]), 'oversize.zip', 'size review')
        nested = self.zip_bytes([('a.zip', self.zip_bytes([('b.zip', self.zip_bytes([('safe.txt', b'original')]))]))])
        self.check(nested, 'nested.zip', 'Nested publication archive')

    def test_explicit_scan_paths_and_parent_symlinks_cannot_escape(self):
        outside = self.work / 'outside.js'
        outside.write_bytes(b'original')
        with self.assertRaisesRegex(ValueError, 'outside its root'):
            guard.assert_no_normative_assets(self.public, self.review, [self.public / '../outside.js'])
        (self.public / 'linked').symlink_to(self.work, target_is_directory=True)
        with self.assertRaisesRegex(ValueError, 'Symlink'):
            guard.assert_no_normative_assets(self.public, self.review, [self.public / 'linked/outside.js'])

    def test_website_only_checkout_requires_no_private_artifacts(self):
        checkout = self.work / 'checkout'
        (checkout / 'docs/standards').mkdir(parents=True)
        shutil.copyfile(ROOT / 'docs/standards/ocpp201-baseline-candidate.json',
                        checkout / 'docs/standards/ocpp201-baseline-candidate.json')
        (self.public / 'original.txt').write_text('Original product guide.')
        with patch.object(guard, 'ROOT', checkout):
            self.assertEqual(guard._optional_private_fingerprints(), set())
            self.assertEqual(guard.assert_no_normative_assets(self.public, self.review), 1)
            self.check(self.marked_source())
            pending = checkout / '.local/ocpp201-runtime/runtime/private-validations.js'
            pending.parent.mkdir(parents=True)
            pending.write_bytes(b'')
            self.assertEqual(guard._optional_private_fingerprints(), set())
            (self.public / 'empty.txt').write_bytes(b'')
            self.assertEqual(guard.assert_no_normative_assets(self.public, self.review), 2)

    def esbuild(self, source, output, bundle=False):
        if not shutil.which('node') or not (ROOT / 'node_modules/esbuild').exists():
            self.skipTest('Optional local esbuild unavailable; no dependencies installed by this test.')
        command = ('const esbuild=require("esbuild");'
                   'esbuild.buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],'
                   'bundle:process.argv[3]==="true",minify:true,platform:"neutral",format:"esm"});')
        subprocess.run(['node', '-e', command, str(source), str(output), str(bundle).lower()],
                       cwd=ROOT, check=True, capture_output=True, timeout=60)
        return output.read_bytes()

    def test_minified_and_bundled_original_callable_marker_is_rejected(self):
        source = self.work / 'original.mjs'
        source.write_bytes(self.marked_source())
        for bundle in [False, True]:
            body = self.esbuild(source, self.work / ('original-%s.js' % bundle), bundle)
            self.assertIn(guard.PRIVATE_OCPP201_MARKER, body)
            self.check(body, 'renamed.js')

    def private_artifact(self):
        for name in ['.local/ocpp201-runtime/runtime/private-validations.js',
                     '.local/dev044-integration/runtime/private-validations.js']:
            path = ROOT / name
            if path.is_file():
                return path
        self.skipTest('Optional private generated bundle unavailable; no originals are downloaded.')

    def test_optional_actual_private_bundle_exact_bytes_are_rejected(self):
        self.check(self.private_artifact().read_bytes(), 'renamed.js')

    def test_optional_actual_private_bundle_marked_minified_and_bundled_is_rejected(self):
        # Prefer the actual marked dispatcher without modifying it. Legacy
        # prototypes predate the marker, so only those receive an original
        # callable sentinel in ignored fixtures. Neither case claims detection
        # of arbitrary unmarked transformations.
        copied = self.work / 'actual-private.mjs'
        original = self.private_artifact().read_bytes()
        copied.write_bytes(original)
        marked = self.work / 'marked-actual.mjs'
        already_marked = guard.PRIVATE_OCPP201_MARKER in original
        marked.write_bytes(original if already_marked else self.marked_source() + b'\n' + original)
        self.check(self.esbuild(marked, self.work / 'minified.js'), 'renamed.js')
        entry = self.work / 'entry.mjs'
        entry.write_bytes(b'import * as actual from "./actual-private.mjs";\n' +
                          (b'' if already_marked else self.marked_source()) +
                          (b'\nexport function useOriginal(key){return actual[String(key)];}' if already_marked else
                           b'\nexport function useOriginal(key){validateOriginal(key);return actual[String(key)];}'))
        body = self.esbuild(entry, self.work / 'bundled.js', True)
        self.assertGreater(len(body), 10000, 'Actual generated code must survive bundling.')
        self.assertIn(guard.PRIVATE_OCPP201_MARKER, body)
        self.check(body, 'renamed.js')


if __name__ == '__main__':
    unittest.main()
