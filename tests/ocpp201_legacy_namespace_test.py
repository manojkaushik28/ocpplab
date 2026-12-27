"""Original selector/receipt fixtures. Not native PostgreSQL or HTTP qualification."""
import json,os,subprocess,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class LegacyNamespacePure(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  parent=ROOT/'.local/dev045-legacy';parent.mkdir(parents=True,exist_ok=True)
  cls.temp=tempfile.TemporaryDirectory(prefix='selector-',dir=parent);cls.addClassCleanup(cls.temp.cleanup);cls.work=Path(cls.temp.name)
  entry=cls.work/'entry.ts';entry.write_text('\n'.join('export * as '+name+' from "'+str(ROOT/'apps/api'/file)+'";' for name,file in [('catalog','catalog_resources.ts'),('store','store.ts'),('run','run_store.ts'),('page','pagination.ts'),('site','site_lifecycle.ts'),('schedule','schedules.ts'),('authorization','authorization_catalog.ts'),('policy','model_policy.ts')]))
  pg=cls.work/'pg.cjs';pg.write_text("exports.Client=class {on(){} async connect(){global.__fixtureMetrics.connects++;} async end(){global.__fixtureMetrics.closes++;} query(sql,args){return global.__fixtureClient.query(sql,args);}};")
  cls.module=cls.work/'fixture.cjs'
  subprocess.run(['node','-e','require("esbuild").buildSync({entryPoints:[process.argv[1]],outfile:process.argv[2],bundle:true,platform:"node",format:"cjs",alias:{pg:process.argv[3]}})',str(entry),str(cls.module),str(pg)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
  cls.driver=cls.work/'driver.cjs';cls.driver.write_text(r'''
const fs=require('node:fs'),api=require(process.argv[2]);
const scope={workspaceId:'owned',environmentId:'local',principal:'engineer',role:'Operator'};
const model={name:'Original AC',kind:'AC',maxPowerKw:22,connectorType:'Type2'},suite={name:'Original suite',steps:[{kind:'connect'}]},run={stationId:'station',suiteRevisionId:'suite@1',seed:1};
async function test(item){let queries=[],effects=[],receiptReads=0;global.__fixtureMetrics={connects:0,closes:0};
const client={query:async(sql,args=[])=>{
 queries.push({sql,args});
 if(sql.startsWith('SELECT m.role'))return {rows:[{role:'Operator',revision:1}]};
 if(sql.startsWith('SELECT id FROM evlab.workspaces'))return {rows:[{id:'owned'}]};
 if(/^BEGIN|^COMMIT|^ROLLBACK/.test(sql))return {rows:[]};
 if(item.op.startsWith('dispatch') && (sql.startsWith('UPDATE evlab.schedules') || sql.startsWith('UPDATE evlab.schedule_ticks'))){effects.push({sql,args});return {rows:[],rowCount:1};}
 if(item.op==='dispatchLinkedWrong' && sql.startsWith('SELECT run_id,'))return {rows:[{run_id:'owned-201-run',legacy_namespace:false}]};
 if(sql.includes('evlab.idempotency')){
  if(item.version!=='legacy')throw new Error('Wrong-version receipt was touched.');
  if(sql.startsWith('SELECT')){receiptReads++;let body;
   if(item.op==='modelReplay')body=JSON.stringify({parent:'model@1',...model});
   if(item.op==='suiteReplay')body=JSON.stringify({parent:'suite@1',...suite});
   if(item.op==='runReplay')body=JSON.stringify(run);
   if(item.op==='stationReplay')body=JSON.stringify({identity:'LAB_A',modelRevisionId:'model@1',targetRevisionId:'target@1'});
   if(item.op==='scheduleReplay')body=JSON.stringify({...run,name:'Original schedule',credentialId:'grant',intervalSeconds:60});
   if(item.op==='siteReplay')body=JSON.stringify({siteId:null,siteRevision:null,stations:[{id:'station',revision:1}]});
   return {rows:[{body,result:{receipt:'original',revision:1},expired:false}]};
  }
  if(sql.startsWith('INSERT'))return {rows:[],rowCount:0};
 }
 if(/^INSERT|^UPDATE|^DELETE/.test(sql)){effects.push(sql);throw new Error('Unexpected resource/audit effect.');}
 if(item.version==='legacy' && sql.startsWith('SELECT 1') && (/evlab.models|evlab.stations|evlab.suites/.test(sql)))return {rows:[{'?column?':1}]};
 if(item.version==='legacy' && item.op==='siteReplay' && sql.startsWith('SELECT id FROM evlab.stations'))return {rows:[{id:'station'}]};
 return {rows:[]};
}};
global.__fixtureClient=client;
try{let value;
 if(item.op.startsWith('dispatch'))value=await api.schedule.dispatchTick({workspace_id:'owned',environment_id:'local',station_id:'station',suite_revision_id:'suite@1',credential_id:'grant',credential_generation:1,owner_id:'engineer',id:'schedule',current_tick_at:'2026-12-26T00:00:00.000Z',fence:'owned-fence'},{});
 if(item.op==='models')value=await api.catalog.models(client,scope,item.detail?'model@1':undefined);
 if(item.op==='modelReplay')value=await api.catalog.saveModel(client,scope,model,'same-key','request','model@1');
 if(item.op==='stations')value=item.detail?await api.store.getStation(client,scope,'station'):await api.store.listStations(client,scope,2,null,'','');
 if(item.op==='stationUpdate')value=await api.catalog.updateStation(client,scope,'station',{revision:1,archived:true},'request');
 if(item.op==='stationReplay')value=await api.store.createStation(client,scope,{identity:'LAB_A',modelRevisionId:'model@1',targetRevisionId:'target@1'},'same-key','request');
 if(item.op==='suiteReplay')value=await api.run.createSuite(client,scope,suite,'same-key','request','suite@1');
 if(item.op==='runReplay')value=await api.run.createRun(client,scope,run,'same-key','request','original-hash');
 if(item.op==='getRun')value=await api.run.getRun(client,scope,'run');
 if(item.op==='cancel')value=await api.run.cancelRun(client,scope,'run','request');
 if(item.op==='page')value=await api.page.collectionPage(client,scope,new URL('http://localhost/'+item.kind),item.kind);
 if(item.op==='siteReplay')value=await api.site.assignSite(client,scope,{siteId:null,siteRevision:null,stations:[{id:'station',revision:1}]},'same-key','request');
 if(item.op==='scheduleReplay')value=await api.schedule.createSchedule(client,scope,{...run,name:'Original schedule',credentialId:'grant',intervalSeconds:60},'same-key','request');
 if(item.op==='scheduleList')value=await api.schedule.scheduleList(client,scope);
 if(item.op==='scheduleToggle')value=await api.schedule.toggleSchedule(client,scope,'schedule',{revision:1,enabled:true},'request');
 if(item.op==='authorization')value=await api.authorization.authorizationState(client,scope,'run');
 return {ok:true,value,queries,effects,receiptReads,connections:global.__fixtureMetrics};
}catch(error){return {ok:false,code:error.code||'UNEXPECTED',message:error.message,queries,effects,receiptReads};}
}
(async()=>{let out=[];for(const item of JSON.parse(fs.readFileSync(process.argv[3],'utf8')))out.push(await test(item));console.log(JSON.stringify(out));})();
''')
 def invoke(self,items):
  path=self.work/'input.json';path.write_text(json.dumps(items));env={**os.environ,'LAB_AUTH_MODE':'development'}
  r=subprocess.run(['node',str(self.driver),str(self.module),str(path)],cwd=ROOT,env=env,check=True,capture_output=True,text=True,timeout=20);self.assertEqual(r.stderr,'');return json.loads(r.stdout)
 def denied(self,op):
  r=self.invoke([{'op':op,'version':'201','detail':True}])[0];self.assertFalse(r['ok'],r);self.assertEqual(r['code'],'NOT_FOUND',r);self.assertEqual(r['effects'],[]);self.assertEqual(r['receiptReads'],0);self.assertFalse(any('evlab.idempotency' in q['sql'] for q in r['queries']));return r
 def sql(self,r):return '\n'.join(q['sql'] for q in r['queries'])
 def test_01_model_detail_wrong_namespace_and_filtered_list(self):
  self.assertIn("models.protocol='OCPP 1.6J'",self.sql(self.denied('models')))
  r=self.invoke([{'op':'models'}])[0];self.assertEqual(r['value']['items'],[]);self.assertIn("models.protocol='OCPP 1.6J'",self.sql(r))
 def test_02_station_detail_and_list_filter_bound_model_before_projection(self):
  self.assertIn("legacy_bound_model.protocol='OCPP 1.6J'",self.sql(self.denied('stations')))
  r=self.invoke([{'op':'stations'}])[0];self.assertEqual(r['value'],[]);self.assertIn('legacy_bound_model',self.sql(r))
 def test_03_model_and_suite_parent_denied_before_receipt_or_lineage(self):
  for op in ['modelReplay','suiteReplay']:self.denied(op)
 def test_04_run_and_station_wrong_version_denied_before_receipt(self):
  for op in ['runReplay','stationReplay']:self.denied(op)
 def test_05_old_station_archive_and_run_cancel_have_no_effect(self):
  for op in ['stationUpdate','cancel']:self.denied(op)
 def test_06_run_detail_has_bound_namespace_before_legacy_projection(self):
  r=self.denied('getRun');self.assertIn("snapshot->>'protocol'",self.sql(r));self.assertIn('local-native-runner2',self.sql(r))
 def test_07_collection_filter_precedes_ordering_and_applies_both_kinds(self):
  for kind,marker in [('runs',"snapshot->>'protocol'"),('suites',"definition->>'protocol'")]:
   r=self.invoke([{'op':'page','kind':kind}])[0];self.assertTrue(r['ok'],r);self.assertEqual(r['value']['items'],[]);sql=self.sql(r);self.assertLess(sql.index(marker),sql.index('ORDER BY'))
 def test_08_site_assignment_cannot_replay_mixed_selection(self):self.denied('siteReplay')
 def test_09_schedule_create_and_toggle_deny_wrong_version_bindings(self):
  for op in ['scheduleReplay','scheduleToggle']:self.denied(op)
 def test_10_schedule_list_and_ticks_have_resource_and_linked_run_filters(self):
  r=self.invoke([{'op':'scheduleList'}])[0];self.assertTrue(r['ok'],r);queries=[q['sql'] for q in r['queries'] if 'SELECT' in q['sql']];self.assertEqual(len(queries),2)
  for q in queries:self.assertIn('legacy_schedule_station',q);self.assertIn('legacy_schedule_suite',q)
  self.assertIn("snapshot->>'protocol'",queries[1])
 def test_11_authorization_state_does_not_make_empty_legacy_envelope_for_201(self):
  r=self.denied('authorization');self.assertIn("snapshot->>'protocol'",self.sql(r))
 def test_12_original_parent_receipts_survive_later_legacy_revisions(self):
  for op in ['modelReplay','suiteReplay']:
   r=self.invoke([{'op':op,'version':'legacy'}])[0];self.assertTrue(r['ok'],r);self.assertEqual(r['value'],{'receipt':'original','revision':1});self.assertEqual(r['effects'],[]);self.assertFalse(any('max(revision)' in q['sql'] or 'ORDER BY revision DESC' in q['sql'] for q in r['queries']))
 def test_13_original_run_station_schedule_and_assignment_receipts_do_not_reexecute(self):
  for op in ['runReplay','stationReplay','scheduleReplay','siteReplay']:
   r=self.invoke([{'op':op,'version':'legacy'}])[0];self.assertTrue(r['ok'],r);self.assertEqual(r['value'],{'receipt':'original','revision':1});self.assertEqual(r['effects'],[])
 def test_14_target_namespace_is_checked_without_requiring_current_target_approval_on_replay(self):
  r=self.invoke([{'op':'stationReplay','version':'legacy'}])[0];self.assertTrue(r['ok'],r);sql=self.sql(r);self.assertIn("coalesce(t.definition->>'protocol','ocpp1.6')='ocpp1.6'",sql);self.assertFalse(any('SELECT * FROM evlab.targets' in q['sql'] for q in r['queries']))
 def test_15_preexisting_wrong_version_schedule_disables_before_authority_or_admission(self):
  r=self.invoke([{'op':'dispatchWrong','version':'201'}])[0];self.assertTrue(r['ok'],r);self.assertEqual(r['connections'],{'connects':2,'closes':2});self.assertEqual(len(r['effects']),2);args=r['effects'][0]['args'];self.assertEqual(args[4:7],['Failed','NOT_FOUND',True]);self.assertIsNone(r['effects'][1]['args'][5]);self.assertFalse(any('evlab.idempotency' in q['sql'] or q['sql'].startswith('INSERT INTO evlab.runs') for q in r['queries']))
 def test_16_wrong_version_original_link_never_creates_replacement_run(self):
  r=self.invoke([{'op':'dispatchLinkedWrong','version':'legacy'}])[0];self.assertTrue(r['ok'],r);self.assertEqual(r['connections'],{'connects':3,'closes':3});self.assertEqual(len(r['effects']),2);self.assertEqual(r['effects'][0]['args'][4:7],['Failed','NOT_FOUND',True]);self.assertEqual(r['effects'][1]['args'][5],'owned-201-run');self.assertTrue(any('legacy_namespace' in q['sql'] for q in r['queries']));self.assertFalse(any('evlab.idempotency' in q['sql'] or 'INSERT INTO evlab.runs' in q['sql'] for q in r['queries']))
if __name__=='__main__':unittest.main(verbosity=2)
