"""Actual native original templates, exact provenance and legacy model immutability."""
import hashlib,json,sys,unittest,uuid,time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab
class ModelCatalog(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close);cls.lab.initialize();cls.base='/v1/workspaces/pilot/environments/local'
 def call(self,method,path,body=None,status=200,identity='engineer',key=None):
  actual,headers,value=self.lab.request(method,path,body,identity=identity,key=key or uuid.uuid4().hex);self.assertEqual(actual,status,value);return value
 def items(self,query=''):return self.call('GET',self.base+'/model-catalog'+('?' +query if query else ''))
 def create(self,id='original-ac-74',key=None,body=None,status=201,identity='engineer'):return self.call('POST',self.base+'/model-catalog/'+id+'/models',body or {'catalogRevision':'evlab-original-models@1','itemRevision':1},status,identity,key)
 def admit_model(self,model):
  station=self.call('POST',self.base+'/stations',{'identity':'CAT-'+uuid.uuid4().hex[:12],'modelRevisionId':model['revisionId'],'targetRevisionId':'internal-reference@1'},201);run=self.call('POST',self.base+'/runs',{'stationId':station['id'],'suiteRevisionId':'local-charge@1','seed':50},202);return station,run
 def finished(self,run):
  deadline=time.monotonic()+8
  while time.monotonic()<deadline:
   row=self.call('GET',self.base+'/runs/'+run['id'])
   if row['state'] not in ['Queued','Running']:return row
   time.sleep(.04)
  self.fail('Owned original-model run did not finish.')
 def test_01_original_metadata_definitions_claims_and_filters_are_finite_and_explicit(self):
  page=self.items();self.assertEqual((page['revision'],page['total']),('evlab-original-models@1',3));self.assertEqual(page['source']['kind'],'project-original');self.assertEqual(page['source']['media']['kind'],'project-diagram')
  for item in page['items']:
   self.assertEqual(item,self.call('GET',self.base+'/model-catalog/'+item['id']));self.assertEqual(item['claims']['physicalCapability'],'Unverified');self.assertEqual(item['claims']['vendorEndorsement'],'Not claimed');self.assertEqual(item['protocol'],'OCPP 1.6J');self.assertEqual(len(item['definitionSha256']),64)
  self.assertEqual(self.items('kind=DC&connectorType=CCS2')['items'][0]['id'],'original-dc-50');self.assertEqual(self.items('q=custom')['items'][0]['id'],'original-custom-1');self.assertEqual(self.items('publisher=unknown')['total'],0);self.assertEqual(self.items('protocol=OCPP%201.6J')['total'],3)
 def test_02_unchanged_original_materialization_records_exact_provenance_and_durable_location(self):
  path=self.base+'/model-catalog/original-ac-74/models';status,headers,model=self.lab.request('POST',path,{'catalogRevision':'evlab-original-models@1','itemRevision':1},identity='engineer',key=uuid.uuid4().hex);self.assertEqual(status,201,model);self.assertEqual(headers['Location'],self.base+'/models/'+model['revisionId'].replace('@','%40'));item=self.call('GET',self.base+'/model-catalog/original-ac-74');self.assertEqual((model['catalogProvenance']['definitionSha256'],model['catalogProvenance']['itemId']),(item['definitionSha256'],item['id']));self.assertTrue(model['runtimeCompatible']);self.assertEqual(model['runtimeConfiguration']['maxPowerKw'],7.4);self.assertEqual(model,self.call('GET',headers['Location']))
 def test_03_competing_same_key_creates_one_model_and_preserves_original_receipt_after_later_revision(self):
  key=uuid.uuid4().hex
  with ThreadPoolExecutor(max_workers=4) as pool:rows=list(pool.map(lambda _:self.create(key=key),range(4)))
  self.assertEqual(len({row['revisionId'] for row in rows}),1);model=rows[0];c=model['runtimeConfiguration'];custom=self.call('POST',self.base+'/models/'+model['revisionId']+'/revisions',{'name':'Authored later revision','kind':model['kind'],'maxPowerKw':c['maxPowerKw'],'connectorType':c['connectorType']},201);self.assertNotIn('catalogProvenance',custom);self.assertEqual(custom['revision'],2);self.assertEqual(self.create(key=key),model);self.create('original-dc-50',key=key,status=409)
 def test_04_foreign_read_viewer_write_unknown_revision_and_extra_fields_do_not_materialize(self):
  before=self.lab.sql('SELECT count(*) FROM evlab.models;');self.call('GET','/v1/workspaces/foreign/environments/local/model-catalog',status=404);self.items();self.call('GET',self.base+'/model-catalog',identity='viewer');self.create(identity='viewer',status=403);self.create('unknown',status=404)
  for body in [{'catalogRevision':'unknown','itemRevision':1},{'catalogRevision':'evlab-original-models@1','itemRevision':2},{'catalogRevision':'evlab-original-models@1','itemRevision':1,'name':'Altered'}]:self.create(body=body,status=400)
  self.assertEqual(self.lab.sql('SELECT count(*) FROM evlab.models;'),before)
 def test_05_legacy_shape_fingerprint_and_existing_run_snapshot_remain_exact(self):
  before=self.call('GET',self.base+'/models/generic-ac@1');self.assertNotIn('catalogProvenance',before);raw=json.loads(self.lab.sql("SELECT to_jsonb(m) FROM evlab.models m WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1';"));fields=[raw[k] for k in ['workspace_id','environment_id','revision_id','model_id','revision','name','kind','protocol','schema_revision','parent_revision_id','configuration']];expected=hashlib.sha256(json.dumps(fields,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest();self.assertEqual(before['fingerprint'],expected);station,run=self.admit_model(before);first=self.finished(run);self.assertEqual(first['gate'],'Passed');snapshot=first['snapshot']['model'];self.create();self.assertEqual(self.call('GET',self.base+'/models/generic-ac@1'),before);self.assertEqual(self.call('GET',self.base+'/runs/'+run['id'])['snapshot']['model'],snapshot)
 def test_06_catalog_model_executes_with_bound_source_and_an_authored_revision_does_not_rewrite_station(self):
  model=self.create('original-dc-50');station,run=self.admit_model(model);result=self.finished(run);self.assertEqual(result['gate'],'Passed');self.assertEqual(result['snapshot']['model']['catalogProvenance'],model['catalogProvenance']);self.call('POST',self.base+'/models/'+model['revisionId']+'/revisions',{'name':'Explicit authored copy','kind':'DC','maxPowerKw':60,'connectorType':'CCS2'},201);self.assertEqual(self.call('GET',self.base+'/stations/'+station['id'])['modelRevisionId'],model['revisionId']);self.assertEqual(self.call('GET',self.base+'/models/'+model['revisionId']),model)
 def test_07_tampered_provenance_blocks_queued_execution_before_any_protocol_capture(self):
  self.lab.stop_api();self.lab.runner_enabled=False;self.lab.start_api();model=self.create();station,run=self.admit_model(model);encoded=json.dumps(model['catalogProvenance']).replace("'","''")
  try:
   statement="UPDATE evlab.models SET catalog_provenance=jsonb_set(catalog_provenance,'{publisher}','\"Unreviewed\"') WHERE revision_id='"+model['revisionId']+"';"
   with self.assertRaisesRegex(RuntimeError,'immutable'):self.lab.sql(statement)
   self.lab.sql('BEGIN;ALTER TABLE evlab.models DISABLE TRIGGER immutable_model;'+statement+'ALTER TABLE evlab.models ENABLE TRIGGER immutable_model;COMMIT;');self.assertFalse(self.call('GET',self.base+'/models/'+model['revisionId'])['runtimeCompatible']);self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api();result=self.finished(run);self.assertEqual((result['state'],result['reason'],result['gate']),('InfrastructureError','MODEL_CHANGED','Blocked'));self.assertEqual(self.call('GET',self.base+'/runs/'+run['id']+'/frames')['items'],[])
  finally:self.lab.sql("BEGIN;ALTER TABLE evlab.models DISABLE TRIGGER immutable_model;UPDATE evlab.models SET catalog_provenance='"+encoded+"'::jsonb WHERE revision_id='"+model['revisionId']+"';ALTER TABLE evlab.models ENABLE TRIGGER immutable_model;COMMIT;");self.lab.stop_api();self.lab.runner_enabled=True;self.lab.start_api()
 def test_08_invalid_filters_and_selecting_a_template_have_no_model_or_station_side_effect(self):
  before=self.lab.sql("SELECT json_build_array((SELECT count(*) FROM evlab.models),(SELECT count(*) FROM evlab.stations),(SELECT count(*) FROM evlab.runs));")
  for query in ['kind=Unknown','protocol=OCPP%202.0.1','q=a&q=b','secret=unknown']:self.call('GET',self.base+'/model-catalog?'+query,status=400)
  self.call('GET',self.base+'/model-catalog/original-ac-74');self.assertEqual(self.lab.sql("SELECT json_build_array((SELECT count(*) FROM evlab.models),(SELECT count(*) FROM evlab.stations),(SELECT count(*) FROM evlab.runs));"),before)
if __name__=='__main__':unittest.main(verbosity=2)
