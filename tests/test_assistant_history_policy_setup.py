"""Approved policy application only in disposable local paths; no services/normal config."""
import datetime as dt,importlib.util,json,os,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
s=importlib.util.spec_from_file_location('owned_history_setup',ROOT/'scripts/configure_assistant_history.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class HistoryPolicySetup(unittest.TestCase):
 @classmethod
 def setUpClass(cls):(ROOT/'.local').mkdir(exist_ok=True)
 def test_initial_approved_values_and_exact_private_mode(self):
  with tempfile.TemporaryDirectory(dir=ROOT/'.local')as tmp:
   p=Path(tmp)/'policy.json';start=m.text(dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=1));r=m.apply(p,start);v=json.loads(p.read_text());self.assertEqual(v['callLimit'],50);self.assertEqual(v['retentionSeconds'],2592000);self.assertEqual(v['unit'],'admittedAssistantJobs');self.assertEqual(p.stat().st_mode&0o777,0o600);self.assertFalse(r['providerEnabled']);self.assertEqual(m.instant(v['periodEnd'])-m.instant(v['periodStart']),dt.timedelta(days=30))
 def test_initial_cannot_reset_existing_policy(self):
  with tempfile.TemporaryDirectory(dir=ROOT/'.local')as tmp:
   p=Path(tmp)/'policy.json';start=m.text(dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=1));m.apply(p,start);before=p.read_bytes()
   with self.assertRaises(m.PolicyError):m.apply(p,start)
   self.assertEqual(p.read_bytes(),before)
 def test_early_successor_preserves_current_receipt(self):
  with tempfile.TemporaryDirectory(dir=ROOT/'.local')as tmp:
   p=Path(tmp)/'policy.json';m.apply(p,m.text(dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=1)));before=p.read_bytes()
   with self.assertRaises(m.PolicyError):m.apply(p,successor=True)
   self.assertEqual(p.read_bytes(),before)
 def test_elapsed_successor_is_contiguous_and_keeps_prior(self):
  with tempfile.TemporaryDirectory(dir=ROOT/'.local')as tmp:
   p=Path(tmp)/'policy.json';m.apply(p,m.text(dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=40)));before=p.read_bytes();old=json.loads(before);r=m.apply(p,successor=True);new=json.loads(p.read_text());self.assertEqual(new['periodStart'],old['periodEnd']);self.assertEqual(new['callLimit'],50);archives=list(p.with_name(p.name+'.history').glob('*.json'));self.assertEqual(len(archives),1);self.assertEqual(archives[0].read_bytes(),before);self.assertTrue(r['previousReceiptRetained'])
 def test_unsafe_file_cannot_be_successor_or_opt_out(self):
  with tempfile.TemporaryDirectory(dir=ROOT/'.local')as tmp:
   p=Path(tmp)/'policy.json';m.apply(p,m.text(dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=40)));p.chmod(0o644)
   with self.assertRaises(m.PolicyError):m.apply(p,successor=True)
 def test_symlink_and_nonlocal_destination_refused(self):
  with tempfile.TemporaryDirectory(dir=ROOT/'.local')as tmp:
   target=Path(tmp)/'target';target.write_text('unchanged');p=Path(tmp)/'link';p.symlink_to(target)
   with self.assertRaises(m.PolicyError):m.apply(p,'2020-01-01T00:00:00.000Z')
   self.assertEqual(target.read_text(),'unchanged')
  with self.assertRaises(m.PolicyError):m.apply(ROOT/'outside-policy.json','2020-01-01T00:00:00.000Z')
 def test_nonexact_or_future_start_refused(self):
  with tempfile.TemporaryDirectory(dir=ROOT/'.local')as tmp:
   for start in ['2020-02-30T00:00:00.000Z','2020-01-01T00:00:00Z','2020-01-01T00:00:00.000Z\n','2999-01-01T00:00:00.000Z']:
    with self.assertRaises(m.PolicyError):m.apply(Path(tmp)/'policy.json',start)
 def test_two_successor_calls_do_not_reset_active_window(self):
  with tempfile.TemporaryDirectory(dir=ROOT/'.local')as tmp:
   p=Path(tmp)/'policy.json';m.apply(p,m.text(dt.datetime.now(dt.timezone.utc)-dt.timedelta(days=40)));m.apply(p,successor=True);before=p.read_bytes()
   with self.assertRaises(m.PolicyError):m.apply(p,successor=True)
   self.assertEqual(p.read_bytes(),before)
if __name__=='__main__':unittest.main(verbosity=2)
