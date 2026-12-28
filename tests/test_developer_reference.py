"""Current generated public DTO reference and stale-source publication refusal."""
from pathlib import Path
import hashlib,json,shutil,sys,tempfile,unittest
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from developer_reference import load_catalog,reference_body,SOURCES
from test_public_website import Page
class DeveloperReference(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.catalog=json.loads((ROOT/'packages/clients/operations.json').read_text());cls.source=(ROOT/'dist/docs/api/reference/index.html').read_text();cls.page=Page(cls.source)
 def test_all_operations_have_exact_current_contracts_and_unique_anchors(self):
  self.assertEqual(len(self.catalog['operations']),117);self.assertIn(self.catalog['revision'],self.source)
  for operation in self.catalog['operations']:
   anchor='operation-'+operation['id'].replace('.','-');self.assertIn(anchor,self.page.ids);self.assertIn(operation['title'],''.join(self.page.text));self.assertEqual(json.loads(self.page.codes[anchor+'-response']),operation['response'])
   if operation.get('body'):self.assertEqual(json.loads(self.page.codes[anchor+'-body']),operation['body'])
   else:self.assertNotIn(anchor+'-body',self.page.codes)
   if operation.get('query'):self.assertEqual(json.loads(self.page.codes[anchor+'-query']),operation['querySchema'])
   if operation.get('headers'):self.assertEqual(json.loads(self.page.codes[anchor+'-headers']),operation['headers'])
  self.assertEqual(len(self.page.ids),len(set(self.page.ids)))
 def test_reference_preserves_human_mcp_compatibility_and_gate_boundaries(self):
  text=' '.join(self.page.text)
  for value in ['Human Administrator MFA only','Read-only MCP','macOS ARM64','no registry installer','client wait timeout does not cancel','original logical key']:self.assertIn(value,text)
  for revision in self.catalog['supportedClientRevisions']:self.assertIn(revision,text)
  self.assertIn('data-api-reference-filter hidden',self.source);self.assertIn('type="search"',self.source);self.assertNotIn('fetch(',reference_body())
 def snapshot(self,path):
  for name in [*SOURCES,'packages/clients/operations.json','packages/clients/catalog-provenance.json']:
   target=path/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/name,target)
 def test_changed_source_or_catalog_refuses_stale_rendering(self):
  with tempfile.TemporaryDirectory(dir=ROOT/'.local') as temp:
   root=Path(temp);self.snapshot(root);self.assertEqual(load_catalog(root)['revision'],self.catalog['revision']);path=root/'packages/contracts/catalog.ts';before=path.read_bytes();path.write_bytes(before+b'\n// owned source drift\n')
   with self.assertRaises(RuntimeError):reference_body(root)
   path.write_bytes(before);catalog=root/'packages/clients/operations.json';catalog.write_bytes(catalog.read_bytes()+b'\n')
   with self.assertRaises(RuntimeError):reference_body(root)
 def test_unreviewed_provenance_paths_are_never_read(self):
  with tempfile.TemporaryDirectory(dir=ROOT/'.local') as temp:
   root=Path(temp);self.snapshot(root);path=root/'packages/clients/catalog-provenance.json';record=json.loads(path.read_text());private=root/'private-owned.txt';private.write_text('Owned private sentinel');record['sources']['private-owned.txt']=hashlib.sha256(private.read_bytes()).hexdigest();path.write_text(json.dumps(record));original=Path.read_bytes
   def guarded(path,*args,**kwargs):
    if path==private:raise AssertionError('Unreviewed private source was read')
    return original(path,*args,**kwargs)
   with patch.object(Path,'read_bytes',guarded):
    with self.assertRaises(RuntimeError):reference_body(root)
if __name__=='__main__':unittest.main()
