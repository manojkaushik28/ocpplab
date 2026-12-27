"""Actual native virtual-site lifecycle, guarded atomic assignments and scoped queries."""
import json,sys,time,unittest,uuid
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
class SiteLifecycle(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer',key=None):
  actual,_,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def setUp(self):self.prefix='SITE-'+uuid.uuid4().hex[:8]+'-'
 def site(self,name='original',**extra):return self.call('POST',self.base+'/sites',{'name':self.prefix+name,**extra},201)
 def get(self,site):return self.call('GET',self.base+'/sites/'+site['id'])
 def patch(self,site,**extra):return self.call('PATCH',self.base+'/sites/'+site['id'],{'revision':site['revision'],**extra})
 def station(self,name,site=None):
  row=self.call('POST',self.base+'/stations',{'identity':self.prefix+name,'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},201)
  if site:row={**row,**self.call('PATCH',self.base+'/stations/'+row['id'],{'revision':row['revision'],'siteId':site['id']})}
  return row
 def assignment(self,site,stations,key=None,status=200):return self.call('POST',self.base+'/stations/site-assignment',{'siteId':site['id'] if site else None,'siteRevision':site['revision'] if site else None,'stations':[{'id':row['id'],'revision':row['revision']} for row in stations]},status,key=key)
 def query(self,extra=''):return self.call('GET',self.base+'/sites?q='+self.prefix+('&'+extra if extra else ''))
 def test_01_supplied_optional_metadata_and_coordinate_free_site_remain_explicit(self):
  site=self.site(countryCode='in',operatorLabel='Owned private grouping');row=self.get(site);self.assertEqual((row['revision'],row['source'],row['countryCode'],row['operatorLabel'],row['latitude'],row['longitude']),(1,'Simulated','IN','Owned private grouping',None,None));self.assertEqual((row['stationCount'],row['archivedStationCount'],row['favorite'],row['favoriteRevision']),(0,0,None,None));self.assertEqual(row['personalPreferences'],'UnavailableForMachine');self.assertEqual(self.query()['items'][0]['id'],site['id'])
 def test_02_revision_checked_location_clear_and_private_label_changes(self):
  site=self.site(latitude=12.5,longitude=77.5,countryCode='IN',operatorLabel='Original');receipt=self.patch(site,latitude=None,longitude=None,countryCode=None,operatorLabel=None);self.assertTrue(receipt['changed']);row=self.get(site);self.assertEqual((row['revision'],row['latitude'],row['longitude'],row['countryCode'],row['operatorLabel']),(2,None,None,None,None));self.assertEqual(self.query('hasCoordinates=false')['items'][0]['id'],site['id'])
 def test_03_competing_edits_and_original_key_replay_never_overwrite_later_work(self):
  site=self.site();path=self.base+'/sites/'+site['id'];body={'revision':1,'name':self.prefix+'changed'};keys=[uuid.uuid4().hex for _ in range(2)]
  with ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(lambda key:self.lab.request('PATCH',path,body,identity='engineer',key=key),keys))
  self.assertEqual(sorted(row[0] for row in results),[200,409]);winner=next(i for i,row in enumerate(results) if row[0]==200);first=results[winner][2];self.patch(self.get(site),operatorLabel='Later supplied grouping');again=self.call('PATCH',path,dict(reversed(list(body.items()))),key=keys[winner]);self.assertEqual(again,first);self.assertEqual(self.get(site)['revision'],3);self.assertEqual(self.get(site)['operatorLabel'],'Later supplied grouping')
 def test_04_active_assignment_blocks_archive_until_explicit_unassignment_then_restore(self):
  site=self.site();station=self.station('assigned',site);self.call('PATCH',self.base+'/sites/'+site['id'],{'revision':1,'archived':True},409);self.assignment(None,[station]);archived=self.patch(site,archived=True);self.assertEqual(self.query()['items'],[]);self.assertIsNotNone(self.get(site)['archivedAt']);self.assertEqual(self.query('includeArchived=true')['items'][0]['id'],site['id']);self.patch({'id':site['id'],'revision':archived['revision']},archived=False);self.assertIsNone(self.get(site)['archivedAt']);self.assertEqual(self.get(site)['stationCount'],0)
 def test_05_archived_station_references_survive_and_cannot_restore_into_archived_site(self):
  site=self.site();station=self.station('archived-reference',site);archived=self.call('PATCH',self.base+'/stations/'+station['id'],{'revision':station['revision'],'archived':True});self.patch(site,archived=True);self.assertEqual(self.get(site)['archivedStationCount'],1);self.call('PATCH',self.base+'/stations/'+station['id'],{'revision':archived['revision'],'archived':False},409);restored=self.call('PATCH',self.base+'/stations/'+station['id'],{'revision':archived['revision'],'siteId':None,'archived':False});self.assertIsNone(restored['siteId'])
 def test_06_missing_duplicate_stale_archived_and_foreign_scope_selections_are_atomic(self):
  site=self.site();first=self.station('first');second=self.station('second');missing={**second,'id':str(uuid.uuid4())}
  for rows,status in [([first,missing],404),([first,first],400),([first,{**second,'revision':2}],409)]:self.assignment(site,rows,status=status)
  self.assertIsNone(self.call('GET',self.base+'/stations/'+first['id'])['siteId']);self.assertEqual(self.get(site)['stationCount'],0);self.call('POST','/v1/workspaces/foreign/environments/local/stations/site-assignment',{'siteId':site['id'],'siteRevision':1,'stations':[{'id':first['id'],'revision':1}]},404)
  archived=self.call('PATCH',self.base+'/stations/'+second['id'],{'revision':1,'archived':True});self.assignment(site,[first,archived],status=409);self.assertEqual(self.get(site)['stationCount'],0)
 def test_07_filters_partial_source_and_current_station_observation_use_the_same_rows(self):
  first=self.site('Alpha',latitude=0,longitude=0,countryCode='IN',operatorLabel='Alpha grouping');second=self.site('Beta');self.station('observed',first)
  for extra in ['countryCode=in','operatorLabel=alpha','hasCoordinates=true','connection=NeverConnected']:
   self.assertEqual([row['id'] for row in self.query(extra)['items']],[first['id']])
  self.assertEqual([row['id'] for row in self.query('countryCode=unknown&hasCoordinates=false')['items']],[second['id']]);all_sources=self.query('source=All');self.assertEqual((all_sources['completeness'],all_sources['matchedCount']),('Partial',None));self.assertEqual([row['matchedCount'] for row in all_sources['sources']],[2,None]);managed=self.query('source=Managed');self.assertEqual((managed['items'],managed['matchedCount']),([],None))
 def test_08_keyset_name_and_timestamp_ties_and_changed_cursor_context(self):
  sites=[self.site('same') for _ in range(5)];self.lab.sql("UPDATE evlab.sites SET created_at='2026-01-01T00:00:00Z' WHERE name LIKE '"+self.prefix+"%';");ids=sorted(row['id'] for row in sites)
  for sort in ['name-asc','name-desc','created-asc','created-desc']:
   query='q='+self.prefix+'&sort='+sort+'&limit=2';page=self.call('GET',self.base+'/sites?'+query);seen=[];first_cursor=page['nextCursor']
   while True:
    seen += [row['id'] for row in page['items']]
    if not page['nextCursor']:break
    page=self.call('GET',self.base+'/sites?'+query+'&cursor='+page['nextCursor'])
   self.assertEqual(seen,ids if sort.endswith('asc') else list(reversed(ids)));self.call('GET',self.base+'/sites?'+query.replace('limit=2','limit=3')+'&cursor='+first_cursor,status=400);self.call('GET',self.base+'/sites?'+query+'&cursor='+first_cursor,status=400,identity='viewer')
 def test_09_viewer_cannot_operationally_mutate_and_fixture_identity_has_no_personal_profile(self):
  site=self.site();self.call('PATCH',self.base+'/sites/'+site['id'],{'revision':1,'name':'Denied'},403,identity='viewer');self.call('POST',self.base+'/sites/'+site['id']+'/favorite',{'revision':0,'favorite':True},403,identity='viewer');self.call('GET',self.base+'/sites?favoritesOnly=true',status=403);self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.site_favorites;'),'0')
 def test_10_legacy_creation_body_and_original_receipt_remain_replay_compatible(self):
  key=uuid.uuid4().hex;body={'name':self.prefix+'legacy'};site=self.call('POST',self.base+'/sites',body,201,key=key);legacy={name:site[name] for name in ['id','name','latitude','longitude']};encoded=json.dumps(legacy).replace("'","''");self.lab.sql("UPDATE evlab.idempotency SET result='"+encoded+"'::jsonb WHERE workspace_id='pilot' AND operation='sites.create' AND key='"+key+"';");again=self.call('POST',self.base+'/sites',{'operatorLabel':None,'countryCode':None,**body},201,key=key);self.assertEqual(again,legacy);self.assertEqual(self.query()['matchedCount'],1);self.call('POST',self.base+'/sites',{'name':self.prefix+'conflict'},409,key=key)
 def test_11_assignment_replay_and_input_permutation_preserve_original_receipt(self):
  a=self.site('A');b=self.site('B');stations=[self.station(str(i)) for i in range(2)];key=uuid.uuid4().hex;first=self.assignment(a,stations,key);current=[{**row,'revision':2} for row in stations];second=self.assignment(b,current);self.assertEqual(second['changedCount'],2);again=self.assignment(a,list(reversed(stations)),key);self.assertEqual(again,first);self.assertEqual(self.get(a)['stationCount'],0);self.assertEqual(self.get(b)['stationCount'],2);noop=self.assignment(b,[{**row,'revision':3} for row in stations]);self.assertEqual(noop['changedCount'],0);self.assertEqual([row['revision'] for row in noop['stations']],[3,3])
 def test_12_failed_member_write_rolls_back_the_complete_batch_and_original_key_can_retry(self):
  site=self.site();stations=[self.station(str(i)) for i in range(2)];last=sorted(row['id'] for row in stations)[-1];self.lab.sql("CREATE FUNCTION evlab.owned_assignment_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id='"+last+"' THEN RAISE EXCEPTION 'Owned assignment failure';END IF;RETURN NEW;END $$;CREATE TRIGGER owned_assignment_failure BEFORE UPDATE ON evlab.stations FOR EACH ROW EXECUTE FUNCTION evlab.owned_assignment_failure();");key=uuid.uuid4().hex
  try:self.assignment(site,stations,key,status=503)
  finally:self.lab.sql('DROP TRIGGER owned_assignment_failure ON evlab.stations;DROP FUNCTION evlab.owned_assignment_failure();')
  self.assertEqual(self.get(site)['stationCount'],0);self.assertTrue(all(self.call('GET',self.base+'/stations/'+row['id'])['revision']==1 for row in stations));self.assertEqual(self.assignment(site,stations,key)['changedCount'],2)
 def test_13_invalid_site_and_selection_inputs_leave_records_unchanged(self):
  site=self.site();path=self.base+'/sites/'+site['id'];before=self.get(site)
  for body in [{'revision':1},{'revision':0,'name':'invalid'},{'revision':1,'latitude':0},{'revision':1,'latitude':None,'longitude':0},{'revision':1,'countryCode':'IND'},{'revision':1,'operatorLabel':'\x1b'},{'revision':1,'source':'Managed'}]:self.call('PATCH',path,body,400)
  for body in [{'siteId':None,'siteRevision':None,'stations':[]},{'siteId':None,'siteRevision':1,'stations':[{'id':'not-known','revision':1}]},{'siteId':site['id'],'siteRevision':1,'stations':[{'id':'x','revision':1,'scope':'other'}]}]:self.call('POST',self.base+'/stations/site-assignment',body,400)
  self.assertEqual({k:v for k,v in self.get(site).items() if k!='evaluatedAt'},{k:v for k,v in before.items() if k!='evaluatedAt'})
if __name__=='__main__':unittest.main(verbosity=2)
