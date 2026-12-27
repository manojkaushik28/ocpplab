from pathlib import Path
import subprocess
import unittest

class CompiledWorkflow(unittest.TestCase):
    def test_actual_perry_wasm_lifecycle(self):
        root=Path(__file__).resolve().parents[1]
        result=subprocess.run(['node','tests/workflow.mjs'],cwd=root,capture_output=True,text=True,timeout=8)
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)

if __name__=='__main__':unittest.main()
