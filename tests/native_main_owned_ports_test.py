"""Pure fixture allocator checks; actual bind/constructor preflight is explicit."""
from pathlib import Path
import errno,importlib.util,unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
p=ROOT/'tests/fixtures/native_journal_iam_http/resources.py';s=importlib.util.spec_from_file_location('owned_port_fixture',p);res=importlib.util.module_from_spec(s);s.loader.exec_module(res)
class OwnedPorts(unittest.TestCase):
 def fake(self,fail):
  attempts=[]
  class Probe:
   def __init__(self,*args):assert args==(res.socket.AF_INET,res.socket.SOCK_STREAM)
   def __enter__(self):return self
   def __exit__(self,*_):pass
   def bind(self,address):
    self_address,self_port=address;attempts.append(self_port)
    if fail(self_port,len(attempts)):raise OSError(errno.EADDRINUSE,'fixture busy')
  return attempts,Probe
 def test_closed_tuple_dispersed_forty_distinct(self):
  attempts,Probe=self.fake(lambda *_:True)
  with patch.object(res.socket,'socket',Probe),patch.object(res.secrets,'randbelow',return_value=0):
   with self.assertRaisesRegex(RuntimeError,'^OWN_FREE_PORT_REQUIRED$'):res.free_port({50000,64001})
  self.assertEqual(len(attempts),40);self.assertEqual(len(set(attempts)),40)
  self.assertTrue(all(any(lo<=p<=hi for lo,hi in res.PERMITTED_PORT_INTERVALS)for p in attempts));self.assertTrue(set(attempts).isdisjoint(res.NORMAL_EXCLUDED_PORTS|{50000,64001}));self.assertGreater(attempts[1]-attempts[0],40)
 def test_contiguous_block_does_not_exhaust_dispersed_walk(self):
  attempts,Probe=self.fake(lambda p,_:49152<=p<49192)
  with patch.object(res.socket,'socket',Probe),patch.object(res.secrets,'randbelow',return_value=0):selected=res.free_port(set())
  self.assertEqual(len(attempts),2);self.assertEqual(selected,attempts[-1])
 def test_first_available_does_not_probe_more(self):
  attempts,Probe=self.fake(lambda *_:False)
  with patch.object(res.socket,'socket',Probe),patch.object(res.secrets,'randbelow',return_value=3):selected=res.free_port(set())
  self.assertEqual(attempts,[selected])
 def test_last_random_start_wraps_with_distinct_attempts(self):
  attempts,Probe=self.fake(lambda *_:True)
  with patch.object(res.socket,'socket',Probe),patch.object(res.secrets,'randbelow',side_effect=lambda n:n-1):
   with self.assertRaisesRegex(RuntimeError,'^OWN_FREE_PORT_REQUIRED$'):res.free_port(set())
  self.assertEqual(len(set(attempts)),40);self.assertEqual(attempts[0],65535)
 def test_unexpected_os_error_is_not_busy(self):
  class Probe:
   def __init__(self,*args):assert args==(res.socket.AF_INET,res.socket.SOCK_STREAM)
   def __enter__(self):return self
   def __exit__(self,*_):pass
   def bind(self,_):raise OSError(errno.EIO,'fixture I/O')
  with patch.object(res.socket,'socket',Probe),patch.object(res.secrets,'randbelow',return_value=0):
   with self.assertRaisesRegex(RuntimeError,'^OWN_PORT_PROBE_FAILED$'):res.free_port(set())
 def test_exact_three_busy_error_classes_exhaust_bound(self):
  for code in [errno.EADDRINUSE,errno.EACCES,errno.EPERM]:
   attempts=[]
   class Probe:
    def __init__(self,*args):assert args==(res.socket.AF_INET,res.socket.SOCK_STREAM)
    def __enter__(self):return self
    def __exit__(self,*_):pass
    def bind(self,address):attempts.append(address);raise OSError(code,'fixture busy')
   with patch.object(res.socket,'socket',Probe),patch.object(res.secrets,'randbelow',return_value=0):
    with self.assertRaisesRegex(RuntimeError,'^OWN_FREE_PORT_REQUIRED$'):res.free_port(set())
   self.assertEqual(len(attempts),40)
 def test_invalid_random_result_denied_before_bind(self):
  attempts,Probe=self.fake(lambda *_:False)
  with patch.object(res.socket,'socket',Probe),patch.object(res.secrets,'randbelow',return_value=-1):
   with self.assertRaisesRegex(RuntimeError,'^OWN_PORT_CANDIDATE_REQUIRED$'):res.free_port(set())
  self.assertEqual(attempts,[])
if __name__=='__main__':unittest.main(verbosity=2)
