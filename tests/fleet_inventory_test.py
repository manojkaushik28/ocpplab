"""Actual scoped native fleet query, cursor, availability and connection observations."""
import json,sys,time,unittest,uuid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
class FleetInventory(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local';cls.foreign='/v1/workspaces/foreign/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer'):
  actual,_,value=self.lab.request(method,path,body,identity=identity,key=uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def setUp(self):self.prefix='INV-'+uuid.uuid4().hex[:8]+'-'
 def station(self,name):return self.call('POST',self.base+'/stations',{'identity':self.prefix+name,'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
 def query(self,text='',identity='engineer',status=200):return self.call('GET',self.base+'/inventory/stations'+('?' + text if text else ''),status=status,identity=identity)
 def scoped(self,extra=''):return self.query('q='+self.prefix+('&'+extra if extra else ''))
 def test_01_current_scope_unknown_fault_and_never_connected_are_explicit(self):
  station=self.station('original');result=self.scoped();self.assertEqual((result['revision'],result['scope'],result['completeness'],result['matchedCount']),('local-fleet-inventory@1',{'workspaceId':'pilot','environmentId':'local'},'Complete',1));row=result['items'][0];self.assertEqual((row['id'],row['source'],row['connectionState'],row['lastSeenAt']),(station['id'],'Simulated','NeverConnected',None));self.assertEqual((row['faults']['state'],row['faults']['count']),('Unknown',None));self.assertEqual(result['sources'][0]['status'],'Available');self.assertTrue(result['evaluatedAt'])
 def test_02_partial_sources_keep_successful_rows_and_never_invent_zero_fleets(self):
  self.station('partial');result=self.scoped('source=All');self.assertEqual((result['completeness'],result['matchedCount'],result['returnedCount']),('Partial',None,1));self.assertEqual([s['source'] for s in result['sources']],['Simulated','Physical','Proxy']);self.assertEqual([s['matchedCount'] for s in result['sources']],[1,None,None])
  for source in ['Physical','Proxy']:
   result=self.scoped('source='+source);self.assertEqual((result['items'],result['matchedCount'],result['sources'][0]['status']),([],None,'NotImplemented'))
 def test_03_identity_sort_and_keyset_pages_are_stable_and_exhaustive(self):
  expected=[self.station(str(i).zfill(2))['identity'] for i in range(7)]
  for order in ['asc','desc']:
   seen=[];query='q='+self.prefix+'&sort=identity-'+order+'&limit=2';page=self.query(query)
   while True:
    seen.extend(row['identity'] for row in page['items']);self.assertEqual(page['matchedCount'],7)
    if not page['nextCursor']:break
    page=self.query(query+'&cursor='+page['nextCursor'])
   self.assertEqual(seen,sorted(expected,reverse=order=='desc'));self.assertEqual(len(set(seen)),7)
 def test_04_created_time_ties_use_station_id_and_both_sort_directions(self):
  stations=[self.station(str(i)) for i in range(4)];ids=[row['id'] for row in stations];self.lab.sql("UPDATE evlab.stations SET created_at='2026-01-01T00:00:00Z' WHERE identity LIKE '"+self.prefix+"%';")
  for direction in ['asc','desc']:
   rows=[];query='q='+self.prefix+'&sort=created-'+direction+'&limit=1';page=self.query(query)
   while True:
    rows+=page['items']
    if not page['nextCursor']:break
    page=self.query(query+'&cursor='+page['nextCursor'])
   self.assertEqual([row['id'] for row in rows],sorted(ids,reverse=direction=='desc'))
 def test_05_cursor_binding_rejects_changed_filters_page_size_sort_and_principal(self):
  for i in range(3):self.station(str(i))
  query='q='+self.prefix+'&limit=1';cursor=self.query(query)['nextCursor'];self.assertTrue(cursor)
  for changed in ['q='+self.prefix+'0&limit=1','q='+self.prefix+'&limit=2',query+'&sort=identity-asc',query+'&source=All',query+'&connection=Unknown',query+'&tag=changed']:
   self.query(changed+'&cursor='+cursor,status=400)
  self.query(query+'&cursor='+cursor,identity='viewer',status=400);self.call('GET',self.foreign+'/inventory/stations?'+query+'&cursor='+cursor,status=404)
 def test_06_strict_unknown_duplicate_and_out_of_bound_queries_have_no_writes(self):
  before=self.lab.sql('SELECT count(*) FROM evlab.stations;')
  for text in ['source=demo','source=','source=Physical&source=All','q=a&q=b','unknown=x','limit=0','limit=201','limit=002','connection=Healthy','sort=identity%3BDROP','tag='+('x'*33),'q='+('x'*65),'q=%00','cursor=not-a-cursor']:
   self.query(text,status=400)
  self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.stations;'),before)
 def test_07_literal_search_and_model_target_site_tag_filters(self):
  first=self.station('Alpha');self.station('Beta');site=self.call('POST',self.base+'/sites',{'name':'Owned inventory site'},201,identity='admin');self.call('PATCH',self.base+'/stations/'+first['id'],{'revision':first['revision'],'siteId':site['id'],'tags':['owned-inventory']})
  for extra in ['q='+self.prefix.lower()+'alpha','q='+self.prefix+'&siteId='+site['id'],'q='+self.prefix+'&tag=owned-inventory']:
   self.assertEqual([row['id'] for row in self.query(extra)['items']],[first['id']])
  self.assertEqual(self.scoped('siteId=unassigned')['matchedCount'],1);self.assertEqual(self.scoped('modelRevisionId=generic-ac%401&targetRevisionId=internal-reference%401')['matchedCount'],2);self.assertEqual(self.query('q=%27%20OR%20TRUE--')['items'],[]);self.assertEqual(self.scoped('siteId=foreign-site')['items'],[])
 def test_08_archived_station_and_viewer_queries_preserve_current_access(self):
  station=self.station('archive');self.assertEqual(self.scoped()['matchedCount'],1);result=self.query('q='+self.prefix,identity='viewer');self.assertEqual(result['matchedCount'],1);self.call('PATCH',self.base+'/stations/'+station['id'],{'revision':station['revision'],'archived':True});self.assertEqual(self.scoped()['items'],[])
 def test_09_actual_run_updates_connection_observations_without_fabricating_fault_zero(self):
  station=self.station('connection');run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':47},202);until=time.monotonic()+10
  while time.monotonic()<until:
   current=self.call('GET',self.base+'/runs/'+run['id'])
   if current['state'] not in ['Queued','Running']:break
   time.sleep(.04)
  self.assertEqual(current['state'],'Passed');row=self.scoped()['items'][0];self.assertEqual(row['connectionState'],'Disconnected');self.assertIsNotNone(row['lastBootAt']);self.assertIsNotNone(row['lastHeartbeatAt']);self.assertIsNotNone(row['lastSeenAt']);self.assertIsNone(row['faults']['count']);self.assertEqual(self.scoped('connection=NeverConnected')['items'],[]);self.assertEqual(self.scoped('connection=Disconnected')['items'][0]['id'],station['id'])
 def test_10_restart_invalidates_process_cursor_and_preserves_records(self):
  for i in range(2):self.station(str(i))
  query='q='+self.prefix+'&limit=1';cursor=self.query(query)['nextCursor'];self.lab.stop_api();self.lab.start_api();self.query(query+'&cursor='+cursor,status=400);self.assertEqual(self.scoped()['matchedCount'],2)
 def test_11_explicit_saved_model_topology_is_not_a_physical_observation(self):
  model=self.call('POST',self.base+'/models',{'name':'Owned inventory explicit AC','kind':'AC','maxPowerKw':7.4,'connectorType':'Type2'},201);station=self.call('POST',self.base+'/stations',{'identity':self.prefix+'topology','modelRevisionId':model['revisionId'],'targetRevisionId':'internal-reference@1'},201);row=self.scoped()['items'][0];self.assertEqual((row['id'],row['definitionState'],row['protocol'],row['topology']['state']),(station['id'],'Available','OCPP 1.6J','SavedDefinition'));self.assertEqual(row['topology']['evses'][0]['connectors'][0]['maxPowerKw'],7.4);self.assertEqual(row['connectionState'],'NeverConnected');self.assertIsNone(row['faults']['count'])
 def test_12_membership_revocation_denies_fresh_reads_without_enumerating_rows(self):
  self.station('authority');self.lab.sql("UPDATE evlab.members SET active=false WHERE workspace_id='pilot' AND identity='viewer';")
  try:self.query('q='+self.prefix,identity='viewer',status=404)
  finally:self.lab.sql("UPDATE evlab.members SET active=true WHERE workspace_id='pilot' AND identity='viewer';")
  self.assertEqual(self.scoped()['matchedCount'],1)
 def test_13_missing_available_source_returns_unavailable_and_recovers_actual_rows(self):
  station=self.station('source-failure');self.lab.sql('ALTER TABLE evlab.stations RENAME TO owned_stations_unavailable;')
  try:
   result=self.query('q='+self.prefix+'&source=All',status=503);self.assertNotIn('items',result);self.assertEqual(result['error']['code'],'DEPENDENCY_UNAVAILABLE')
  finally:self.lab.sql('ALTER TABLE evlab.owned_stations_unavailable RENAME TO stations;')
  self.assertEqual(self.scoped()['items'][0]['id'],station['id'])
if __name__=='__main__':unittest.main(verbosity=2)
