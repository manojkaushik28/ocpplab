"""Controlled SQL-shape doubles only; no actual PostgreSQL/IAM/native/runtime qualification."""
from pathlib import Path
import subprocess
import tempfile
import unittest
ROOT = Path(__file__).resolve().parents[1]
class Device201ProducerSqlTests(unittest.TestCase):
    def test_original_producer_adapter_with_explicit_controlled_sql_doubles(self):
        tool = ROOT / 'node_modules/.bin/esbuild'
        self.assertTrue(tool.is_file(), 'Install the existing locked development tools before this controlled test.')
        (ROOT / '.local').mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='device201-producer-sql-', dir=ROOT / '.local') as directory:
            bundle = Path(directory) / 'producer.cjs'
            subprocess.run([str(tool), str(ROOT / 'tests/fixtures/device201_producer_sql/tests.ts'),
                            '--bundle', '--platform=node', '--format=cjs', '--outfile=' + str(bundle)],
                           cwd=ROOT, check=True, capture_output=True, text=True, timeout=30)
            result = subprocess.run(['node', '--test', str(bundle)], cwd=ROOT,
                                    capture_output=True, text=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            for label, count in [('tests',70),('pass',70),('fail',0),('skipped',0)]:
                self.assertRegex(result.stdout, rf'(?m)^# {label} {count}$')
if __name__ == '__main__': unittest.main(verbosity=2)
