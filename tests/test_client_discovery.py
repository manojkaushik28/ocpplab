"""Generation drift and incomplete/ambiguous reviewed discovery fail closed."""
import copy,importlib.util,json,shutil,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import generate_clients as generator

class ClientDiscovery(unittest.TestCase):
 def setUp(self):
  self.catalog=json.loads((ROOT/'packages/clients/operations.json').read_text());self.dispositions=json.loads((ROOT/'packages/contracts/client_dispositions.json').read_text())['operations']
 def test_missing_or_extra_disposition_blocks_discovery(self):
  self.dispositions.pop(next(iter(self.dispositions)))
  with self.assertRaisesRegex(RuntimeError,'disposition'):generator.validate_catalog(self.catalog,self.dispositions)
  self.dispositions['unreleased.write']={'state':'not-exposed','route':None,'description':'Not released'}
  with self.assertRaisesRegex(RuntimeError,'disposition'):generator.validate_catalog(self.catalog,self.dispositions)
 def test_duplicate_and_lifecycle_mismatch_are_rejected(self):
  self.catalog['operations'].append(copy.deepcopy(self.catalog['operations'][0]))
  with self.assertRaisesRegex(RuntimeError,'Duplicate'):generator.validate_catalog(self.catalog,self.dispositions)
  self.catalog['operations'].pop();next(op for op in self.catalog['operations'] if op['id']=='runs.create')['asynchronous']=False
  with self.assertRaisesRegex(RuntimeError,'lifecycle'):generator.validate_catalog(self.catalog,self.dispositions)
 def test_reviewed_ui_routes_and_mcp_exclusions_match_the_shipped_inventory(self):
  import pages
  routes={pages.CONSOLE_PREFIX+'/'+screen for screen,_,_ in pages.CONSOLE_NAV}|{pages.CONSOLE_PREFIX+'/'+screen for screen in ['stations/new','station-detail','run-detail','session-detail','ocpp201/models','ocpp201/suites']}
  parity={entry['operation']:entry for entry in json.loads((ROOT/'packages/clients/parity.json').read_text())}
  for op in self.catalog['operations']:
   row=parity[op['id']];self.assertEqual(row['ui'],self.dispositions[op['id']])
   if row['ui']['state']=='implemented':
    self.assertIn(row['ui']['renderer'],routes);self.assertTrue(row['ui']['route'].startswith('/w/{workspaceId}/e/{environmentId}/'))
    if row['ui']['renderer'].endswith(('/station-detail','/run-detail','/session-detail')):self.assertTrue(row['ui']['route'].endswith('/{sessionId}' if op['id'].startswith('sessioncost.') else '/{id}'))
   else:self.assertIsNone(row['ui']['route']);self.assertIsNone(row['ui']['renderer']);self.assertTrue(row['ui']['description'])
   if op['id'] in {'traceImports.validateCreate','traceImports.projection','traceImports.reviewProjection','traceImports.exportProjection'}:self.assertEqual(row['mcp'],'excluded: local payload privacy')
   elif op['id'].startswith('assistantHistory.'):self.assertEqual(row['mcp'],'excluded: private human conversation')
   elif op['id'].startswith('fleetDeployments.'):self.assertEqual(row['mcp'],'excluded: human fleet deployment')
   else:self.assertEqual(row['mcp']=='excluded: read-only MCP',op['capability']=='write')
 def test_session_run_filter_is_optional_and_list_only(self):
  entries={op['id']:op for op in self.catalog['operations']}
  listing=entries['sessionhistory.list']
  states=listing['querySchema']['properties']['runState']['enum']
  self.assertEqual(states,['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped'])
  echoed=listing['response']['properties']['query']
  self.assertEqual(echoed['properties']['runState']['enum'],states)
  self.assertNotIn('runState',echoed['required'])
  self.assertEqual(set(echoed['required']),{'stationId','runId','from','to','limit'})
  for key in ['sessionhistory.get','sessionhistory.export']:
   self.assertNotIn('runState',entries[key]['query'])
  openapi=json.loads((ROOT/'packages/clients/openapi.json').read_text())
  operation=openapi['paths']['/v1/workspaces/{workspaceId}/environments/{environmentId}/session-history']['get']
  param=next(value for value in operation['parameters'] if value['name']=='runState')
  self.assertEqual(param['schema'],listing['querySchema']['properties']['runState'])
  self.assertIn('local-v1.32',self.catalog['supportedClientRevisions'])
  self.assertIn('local-v1.33',self.catalog['supportedClientRevisions'])
  transaction=listing['querySchema']['properties']['transactionState']
  self.assertEqual(transaction['enum'],[
   'Start failed','Start rejected','Start unconfirmed','Start acknowledged',
   'Stop failed','Stop unconfirmed','Stop acknowledged','No retained stop acknowledgment'])
  self.assertEqual(echoed['properties']['transactionState']['enum'],transaction['enum'])
  self.assertNotIn('transactionState',echoed['required'])
  for key in ['sessionhistory.get','sessionhistory.export']:
   self.assertNotIn('transactionState',entries[key]['query'])
  param=next(value for value in operation['parameters'] if value['name']=='transactionState')
  self.assertEqual(param['schema'],transaction)

 def test_composed_tombstone_response_requires_closed_complete_variants(self):
  response=copy.deepcopy(next(op for op in self.catalog['operations']if op['id']=='traceImports.validateCreate')['response'])
  self.assertTrue(generator.complete_response(response))
  missing=copy.deepcopy(response);missing['oneOf'][1].pop('required');self.assertFalse(generator.complete_response(missing))
  opened=copy.deepcopy(response);opened['oneOf'][1]['additionalProperties']=True;self.assertFalse(generator.complete_response(opened))
  inconsistent=copy.deepcopy(response);inconsistent['oneOf'][1]['required'].pop();self.assertFalse(generator.complete_response(inconsistent))
  self.assertFalse(generator.complete_response({'required':'record','properties':{'record':{}}}))
 def test_actual_generation_detects_drift_without_rewriting_artifacts(self):
  with tempfile.TemporaryDirectory(prefix='evlab-discovery-') as name:
   root=Path(name);shutil.copytree(ROOT/'packages/contracts',root/'packages/contracts');(root/'node_modules').symlink_to(ROOT/'node_modules',target_is_directory=True)
   (root/'scripts').mkdir();shutil.copy2(ROOT/'scripts/generate_clients.py',root/'scripts/generate_clients.py')
   for folder in ['typescript/src','python/evcharginglab']:(root/'packages/clients'/folder).mkdir(parents=True)
   oldroot,oldargv=generator.ROOT,sys.argv
   try:
    generator.ROOT=root;sys.argv=['generate_clients.py'];generator.main()
    sys.argv=['generate_clients.py','--check'];generator.main()
    path=root/'packages/clients/parity.json';path.write_text('[]\n')
    with self.assertRaisesRegex(SystemExit,'stale'):generator.main()
    self.assertEqual(path.read_text(),'[]\n')
   finally:generator.ROOT=oldroot;sys.argv=oldargv

if __name__=='__main__':unittest.main()
