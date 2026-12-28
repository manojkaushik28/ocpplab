"""Three exact project-code observations; no requests, bodies or credentials retained."""
from pathlib import Path
import http.client,importlib.util,json,re,socket,subprocess,unittest
ROOT=Path(__file__).resolve().parents[3]
class ExactProjectCodes(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.old_socket,cls.old_popen=socket.socket,subprocess.Popen
  def deny(*_args,**_kwargs):raise AssertionError('CLASSIFICATION_TRANSPORT_FORBIDDEN')
  socket.socket=deny;subprocess.Popen=deny
  try:
   p=Path(__file__).with_name('consumer.py');s=importlib.util.spec_from_file_location('exact_native_v4_idle_consumer',p);cls.consumer=importlib.util.module_from_spec(s);s.loader.exec_module(cls.consumer)
  except BaseException:
   socket.socket=cls.old_socket;subprocess.Popen=cls.old_popen;raise
 @classmethod
 def tearDownClass(cls):socket.socket=cls.old_socket;subprocess.Popen=cls.old_popen
 def known(self,code,source,pattern):
  self.assertRegex((ROOT/source).read_text(),pattern)
  value={'error':{'code':code,'message':'PRIVATE_MESSAGE_SENTINEL','token':'PRIVATE_TOKEN_SENTINEL'},'body':'PRIVATE_BODY_SENTINEL'}
  actual=self.consumer.safe_http_code(value);self.assertEqual(actual,code);self.assertNotIn('PRIVATE_',json.dumps(actual))
  for changed in [code+'\n',code.lower(),'UNREVIEWED_CODE']:
   self.assertEqual(self.consumer.safe_http_code({'error':{'code':changed}}),'Unavailable')
 def test_exact_identity_unavailable_503_code_only(self):
  self.known('IDENTITY_UNAVAILABLE','apps/api/auth.ts',r"ControlError\(503,\s*'IDENTITY_UNAVAILABLE'")
 def test_exact_generic_dependency_503_code_only(self):
  self.known('DEPENDENCY_UNAVAILABLE','apps/api/main.ts',r"send\(response,\s*503,\s*\{\s*error:\s*\{\s*code:\s*'DEPENDENCY_UNAVAILABLE'")
 def test_exact_selected_validator_503_code_only(self):
  self.known('OCPP201_VALIDATOR_UNAVAILABLE','apps/api/main.ts',r"ControlError\(503,\s*'OCPP201_VALIDATOR_UNAVAILABLE'")
if __name__=='__main__':unittest.main(verbosity=2)
