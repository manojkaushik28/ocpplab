"""Small pure public device DTO tests; no services, native build or route activation."""
from pathlib import Path
import json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class DeviceResultContract(unittest.TestCase):
 def test_closed_public_states_and_adversarial_inputs(self):
  with tempfile.TemporaryDirectory(prefix='evlab-device-result-contract-') as own:
   output=Path(own)/'tests.cjs'
   build=subprocess.run(['node','-e','require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:"node",format:"cjs"})',str(ROOT/'tests/fixtures/ocpp201_device_results_contract/tests.ts'),str(output)],cwd=ROOT,capture_output=True,text=True,timeout=20)
   self.assertEqual(build.returncode,0,build.stderr)
   run=subprocess.run(['node',str(output)],cwd=ROOT,capture_output=True,text=True,timeout=15)
   self.assertEqual(run.returncode,0,run.stderr)
   result=json.loads(run.stdout);self.assertEqual(result['status'],'Passed');self.assertEqual(result['cases'],32);self.assertTrue(result['unmounted'])
if __name__=='__main__':unittest.main()
