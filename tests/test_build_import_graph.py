"""Catch missing emitted browser dependencies before replacing a good site."""
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build_artifacts import verify_browser_imports


class BrowserImportGraph(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix='evlab-import-graph-')
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.module = self.root / 'assets/screen.js'
        self.module.parent.mkdir()

    def test_transitive_import_export_and_absolute_query_target(self):
        self.module.write_text("import {\n x\n} from './helper.js';\nexport {x};\n")
        (self.root / 'assets/helper.js').write_text("export {x} from '/assets/value.js?version=1#x';\n")
        (self.root / 'assets/value.js').write_text('export const x=1;\n')
        self.assertEqual(verify_browser_imports(self.root), 2)

    def test_missing_module_fails_even_when_entry_script_exists(self):
        self.module.write_text("import {choose} from './permission-picker.js';\n")
        with self.assertRaisesRegex(RuntimeError, 'dependency is missing'):
            verify_browser_imports(self.root)

    def test_missing_export_dependency_is_checked(self):
        self.module.write_text("export {x} from './missing.js';\n")
        with self.assertRaisesRegex(RuntimeError, 'dependency is missing'):
            verify_browser_imports(self.root)

    def test_unresolved_package_and_tree_escape_fail(self):
        for source in ["import x from 'unmapped-package';\n", "import '../outside.js';\n"]:
            with self.subTest(source=source):
                self.module.write_text(source)
                with self.assertRaises(RuntimeError):
                    verify_browser_imports(self.root)

    def test_explicit_external_reference_is_not_fetched_or_counted_as_local(self):
        self.module.write_text("import x from 'https://example.invalid/explicit.js';\n")
        self.assertEqual(verify_browser_imports(self.root), 0)


if __name__ == '__main__':
    unittest.main()
