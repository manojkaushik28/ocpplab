"""No-service strict metadata expectations; not credential issuance proof."""
from pathlib import Path
import copy,importlib.util,unittest
ROOT=Path(__file__).resolve().parents[1]
p=ROOT/'tests/fixtures/validated_trace_sdk_iam/metadata.py';s=importlib.util.spec_from_file_location('metadata',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
CAT=[{'id':'old.get','capability':'read'},{'id':'new.create','capability':'write'},{'id':'new.report','capability':'export'}]
OPS=['new.report','new.create','old.get'];SCOPES=['read','write','export'];EXP='2026-12-31T02:00:00Z'
V={'id':'11111111-2222-4333-8444-555555555555','token':'evlab_'+'a'*64,'tokenHint':'aaaaaa','allowedOperations':['old.get','new.create','new.report'],'scopes':SCOPES,'roleCeiling':'Operator','name':'fixture','showOnce':True,'generation':1,'revokedAt':None,'expiresAt':'2026-12-31T02:00:00.000Z'}
class CredentialMetadata(unittest.TestCase):
 def test_catalog_canonical_order_not_request_order(self):m.verify(V,'fixture',SCOPES,OPS,EXP,CAT)
 def test_request_order_is_not_accepted_as_canonical(self):
  v=copy.deepcopy(V);v['allowedOperations']=OPS
  with self.assertRaises(AssertionError):m.verify(v,'fixture',SCOPES,OPS,EXP,CAT)
 def test_missing_extra_duplicate_operation_each_denied(self):
  for operations in [V['allowedOperations'][:-1],V['allowedOperations']+['unknown'],V['allowedOperations']+['old.get']]:
   v=copy.deepcopy(V);v['allowedOperations']=operations
   with self.assertRaises(AssertionError):m.verify(v,'fixture',SCOPES,OPS,EXP,CAT)
 def test_role_scope_expiry_identity_and_generation_each_preserved(self):
  for field,value in [('roleCeiling','Administrator'),('scopes',['read']),('expiresAt','2026-12-31T02:00:01Z'),('id','not-id'),('generation',2),('revokedAt','2026-12-31T00:00:00Z'),('showOnce',False),('tokenHint','bad')]:
   v=copy.deepcopy(V);v[field]=value
   with self.assertRaises(AssertionError):m.verify(v,'fixture',SCOPES,OPS,EXP,CAT)
 def test_unknown_duplicate_request_and_foreign_capability_denied(self):
  for operations,scopes in [(OPS+['unknown'],SCOPES),(OPS+['old.get'],SCOPES),(OPS,['read'])]:
   with self.assertRaises(AssertionError):m.expected_operations(operations,scopes,CAT)
if __name__=='__main__':unittest.main(verbosity=2)
