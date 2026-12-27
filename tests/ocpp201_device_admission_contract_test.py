"""Pure inactive admission DTO checks; no HTTP, identity or native execution proof."""
from pathlib import Path
import json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
class DeviceAdmissionContract(unittest.TestCase):
 def test_closed_receipts_without_runtime_imports(self):
  with tempfile.TemporaryDirectory(prefix='device-admission-contract-') as directory:
   out=Path(directory)/'tests.cjs'
   build=subprocess.run(['node','-e','const fs=require("fs");const r=require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:"node",format:"cjs",metafile:true});fs.writeFileSync(process.argv[2]+".meta.json",JSON.stringify(r.metafile))',str(ROOT/'tests/fixtures/ocpp201_device_admission_contract/tests.ts'),str(out)],cwd=ROOT,capture_output=True,text=True,timeout=20)
   self.assertEqual(build.returncode,0,build.stderr)
   inputs=set(json.loads(Path(str(out)+'.meta.json').read_text())['inputs'])
   self.assertEqual(inputs,{'packages/contracts/ocpp201_device_admission.ts','tests/fixtures/ocpp201_device_admission_contract/tests.ts'})
   run=subprocess.run(['node',str(out)],cwd=ROOT,capture_output=True,text=True,timeout=15)
   self.assertEqual(run.returncode,0,run.stdout+run.stderr);self.assertEqual(run.stderr,'')
   observed=json.loads(run.stdout);self.assertEqual(observed,{'status':'Passed','cases':48,'unmounted':True,'API':False,'native':False,'currentAccessProof':False})
if __name__=='__main__':unittest.main()
