"""Native discovery/status/revision observations in a dedicated owned fixture."""
import json,subprocess,sys,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

class NativeCatalogDiscovery(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.lab.runner_enabled=False;cls.addClassCleanup(cls.lab.close);cls.lab.initialize()
 def test_native_api_cli_and_generated_discovery_are_exact(self):
  status,_,api=self.lab.request('GET','/v1/catalog');self.assertEqual(status,200)
  generated=json.loads((ROOT/'packages/clients/operations.json').read_text())
  cli=subprocess.run([str(ROOT/'.local/native/lab'),'--schema'],cwd=ROOT,capture_output=True,text=True,timeout=10);self.assertEqual(cli.returncode,0,cli.stderr)
  self.assertEqual(api,generated);self.assertEqual(json.loads(cli.stdout),generated)
 def test_supported_revision_reads_and_typed_unsupported_failure(self):
  catalog=self.lab.request('GET','/v1/catalog')[2]
  for revision in catalog['supportedClientRevisions']:
   status,_,body=self.lab.request('GET','/v1/workspaces/pilot/environments/local',headers={'X-EVLab-API-Revision':revision});self.assertEqual(status,200,(revision,body))
  status,headers,body=self.lab.request('GET','/v1/workspaces/pilot/environments/local',headers={'X-EVLab-API-Revision':'not-released'})
  self.assertEqual(status,406);self.assertEqual(body['error']['code'],'API_REVISION_UNSUPPORTED');self.assertEqual(body['error']['requestId'],headers['X-Request-Id']);self.assertFalse(body['error']['retryable'])
 def test_native_status_schemas_and_openapi_dispositions_agree(self):
  catalog=self.lab.request('GET','/v1/catalog')[2];spec=json.loads((ROOT/'packages/clients/openapi.json').read_text());entries={entry['operationId']:entry for path in spec['paths'].values() for entry in path.values()};parity={entry['operation']:entry for entry in json.loads((ROOT/'packages/clients/parity.json').read_text())}
  self.assertEqual(set(entries),{op['id'] for op in catalog['operations']})
  for op in catalog['operations']:
   entry=entries[op['id']];self.assertEqual(entry['responses'][str(op['successStatus'])]['content']['application/json']['schema'],op['response']);self.assertEqual(entry['responses']['406']['content']['application/json']['schema'],op['errors']);self.assertEqual(entry['x-ui-disposition'],parity[op['id']]['ui']);self.assertEqual(entry['x-mcp-disposition'],parity[op['id']]['mcp'])

if __name__=='__main__':unittest.main(verbosity=2)
