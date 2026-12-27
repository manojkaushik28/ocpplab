"""Draft transaction/control-flow tests with explicit mock PG/authority/loader ports.

These are NOT actual PostgreSQL, native Perry or current-account qualification.
The production pure gate/projection remains real; only external service ports
are substituted. Originals and immutable metadata anchors are separate fixtures.
"""
from pathlib import Path
import json,subprocess,unittest
import ocpp201_result_gate_test as fixtures
ROOT=Path(__file__).resolve().parents[1]
class JournalReadDraft(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.work=ROOT/'.local/journal-read-tests';cls.work.mkdir(parents=True,exist_ok=True)
  (cls.work/'ports.ts').write_text("export async function verifyScope(...args:any[]){return (globalThis as any).__DRAFT_JOURNAL_PORTS.verifyScope(...args)};export async function terminalInput201(...args:any[]){return (globalThis as any).__DRAFT_JOURNAL_PORTS.terminalInput201(...args)};\n")
  (cls.work/'entry.ts').write_text(''.join('export * as '+alias+' from '+json.dumps(str(ROOT/module))+';\n' for alias,module in [('service','apps/api/ocpp201_journal_read'),('gate','apps/api/ocpp201_result_gate'),('assertions','apps/api/ocpp201_assertions'),('local','packages/contracts/local')]))
  build=cls.work/'build.cjs';build.write_text("const esbuild=require('esbuild'),path=require('node:path');esbuild.buildSync({entryPoints:[path.join(__dirname,'entry.ts')],bundle:true,platform:'node',format:'cjs',outfile:path.join(__dirname,'service.cjs'),metafile:true,plugins:[]});\n")
  # JS API async plugins permit exact import substitution. The production store
  # and terminal source loader are deliberately NOT bundled/executed here.
  build.write_text("const esbuild=require('esbuild'),path=require('node:path'),fs=require('node:fs');esbuild.build({entryPoints:[path.join(__dirname,'entry.ts')],bundle:true,platform:'node',format:'cjs',outfile:path.join(__dirname,'service.cjs'),metafile:true,plugins:[{name:'explicit-draft-mock-ports',setup(build){build.onResolve({filter:/^\\.\\/(store|ocpp201_result_store)$/},args=>args.importer.endsWith('ocpp201_journal_read.ts')?{path:path.join(__dirname,'ports.ts')}:null)}}]}).then(r=>fs.writeFileSync(path.join(__dirname,'metafile.json'),JSON.stringify(r.metafile,null,2))).catch(()=>process.exit(1));\n")
  done=subprocess.run(['node',str(build)],cwd=ROOT,capture_output=True,text=True,timeout=30)
  if done.returncode:raise RuntimeError(done.stderr)
  pure=(ROOT/'.local/journal-projection-tests/driver.cjs').read_text();prefix=pure[:pure.index('let values=')]
  # Build the original synthetic proof helper; no nested test methods execute.
  import ocpp201_journal_projection_test as original_projection
  original_projection.JournalProjectionDraft.setUpClass()
  cls.driver=cls.work/'driver.cjs';cls.driver.write_text(prefix+r'''
async function run(item){
 let d=prepare(item.input),base=clone(d),inventory=clone(d.seal.sources),scope={...d.scope,principal:'draft-reader',role:'Viewer',acr:'2',authority:'credential:draft:1',membershipRevision:1};delete scope.runId;
 let row={id:d.scope.runId,workspace_id:d.scope.workspaceId,environment_id:d.scope.environmentId,state:d.recorded.state,gate:d.recorded.gate,cleanup:d.recorded.cleanup,finished:true,expired:false,execution_fingerprint:d.admitted.sourceFingerprint,terminal_run_id:d.scope.runId,policy:m.gate.RESULT201_POLICY,terminal_source_fingerprint:d.admitted.sourceFingerprint,terminal_fingerprint:d.seal.fingerprint,source_count:inventory.length,recorded_state:d.recorded.state,recorded_gate:d.recorded.gate,recorded_cleanup:d.recorded.cleanup};
 const mode=item.mode??'positive',trace=[],queries=[],gateOps=[],scopeKeys=[],loaderKeys=[];let verifies=0,gates=0,loads=0,expiryReads=0,begins=0,rollbacks=0,commits=0,runQueries=0;
 if(mode==='expired-before')row.expired=true;
 if(mode==='nonterminal'){row.state='Running';row.gate='Pending';row.cleanup='Pending';row.finished=false;row.terminal_run_id=null;}
 if(mode==='missing-terminal')row.terminal_run_id=null;
 if(mode==='wrong-execution-source')row.execution_fingerprint='a'.repeat(64);
 if(mode==='wrong-terminal-source')row.terminal_source_fingerprint='a'.repeat(64);
 if(mode==='wrong-terminal-fingerprint')row.terminal_fingerprint='a'.repeat(64);
 if(mode==='wrong-recorded')row.recorded_gate='Blocked';
 if(mode==='missing-finished')row.finished=false;
 if(mode==='source-count')row.source_count++;
 if(mode==='source-count-limit')row.source_count=8193;
 if(mode==='inventory-extra')inventory[0].rawWire='RAW_DRAFT_PRIVATE';
 if(mode==='inventory-missing')inventory.pop();
 if(mode==='inventory-duplicate'){inventory.push(clone(inventory[0]));row.source_count++;}
 if(mode==='inventory-hash')inventory[0].fingerprint='a'.repeat(64);
 if(mode==='loader-body')d.cores[0].payload.samples[0].energyWh++;
 if(mode==='loader-seal'){d.recorded={state:'Failed',gate:'Blocked',cleanup:'Complete'};prepare(d);}
 if(mode==='loader-source')d.admitted.sourceFingerprint='a'.repeat(64);
 if(mode==='loader-scope')d.scope.runId='foreign-run';
 const error=(code='ACCESS_DENIED',status=403)=>new m.local.ControlError(status,code,'Original draft safe denial.');
 globalThis.__DRAFT_JOURNAL_PORTS={verifyScope:async(client,principal,w,e,acr,authority)=>{trace.push('verify');verifies++;if(principal!==scope.principal||w!==scope.workspaceId||e!==scope.environmentId||acr!==scope.acr||authority!==scope.authority)throw Error('Scope changed');if(mode==='verify-deny'&&verifies===2)throw error();return {...scope};},terminalInput201:async(client,owned,id)=>{trace.push('load');loads++;loaderKeys.push(Object.keys(owned).sort());if(id!==base.scope.runId||owned.workspaceId!==scope.workspaceId||owned.environmentId!==scope.environmentId)throw Error('Loader scope changed');return {run:{id},input:clone(d),...(mode==='loader-limit'?{loadFailure:'SourceLimit'}:{})};}};
 const client={query:async(sql,args=[])=>{queries.push(sql);if(/\b(INSERT|UPDATE|DELETE)\s+(INTO|FROM|evlab\.)/i.test(sql))throw Error('Unexpected mutation');
  if(sql==='BEGIN ISOLATION LEVEL REPEATABLE READ'){trace.push('begin');begins++;return {rows:[]};}
  if(sql==='ROLLBACK'){trace.push('rollback');rollbacks++;return {rows:[]};}
  if(sql==='COMMIT'){trace.push('commit');commits++;return {rows:[]};}
  if(sql.startsWith('SELECT id FROM evlab.workspaces')){trace.push('workspace');if(args.length!==1||args[0]!==scope.workspaceId)throw Error('Workspace scope missing');return {rows:[{id:scope.workspaceId}]};}
  if(sql.includes('FOR SHARE OF r')){trace.push('run-lock');runQueries++;if(args.join('|')!==[scope.workspaceId,scope.environmentId,base.scope.runId,base.protocol,base.baselineId,base.profile].join('|')||!sql.includes("r.snapshot->>'protocol'=$4")||!sql.includes("r.snapshot->>'baseline'=$5")||!sql.includes("r.snapshot->>'profile'=$6"))throw Error('Context predicate missing');
   if(mode==='retry-once'&&runQueries===1||mode==='retry-exhausted')throw Object.assign(Error('Original SQL state'),{code:'40001'});
   if(mode==='other-sql')throw Object.assign(Error('Original SQL state'),{code:'42P01'});
   if(mode==='control40001')throw error('40001',403);
   return {rows:mode==='not-found'?[]:[clone(row)]};}
  if(sql.includes('FROM evlab.ocpp201_terminal_sources')){trace.push('inventory');if(args.join('|')!==[scope.workspaceId,scope.environmentId,base.scope.runId].join('|')||!sql.includes('LIMIT 8193'))throw Error('Inventory scope/bound missing');return {rows:clone(inventory)};}
  if(sql.includes('AS expired')){trace.push('expiry');expiryReads++;if(args.join('|')!==[scope.workspaceId,scope.environmentId,base.scope.runId,base.protocol,base.baselineId,base.profile].join('|'))throw Error('Expiry scope missing');return {rows:[{expired:mode==='expired-after-lock'||mode==='expired-end'&&expiryReads===2}]};}
  throw Error('Unrecognized query');}};
 const gate=async(client,current,operation)=>{trace.push('gate');gates++;gateOps.push(operation);scopeKeys.push(Object.keys(current).sort());if(current.role!=='Viewer')throw Error('Role changed');if(mode==='gate-after-lock'&&gates===2||mode==='gate-end'&&gates===3)throw error();};
 let result;try{const value=await m.service.journal201(client,scope,mode==='bad-id'?'invalid/id':base.scope.runId,mode==='missing-gate'?undefined:gate);result={ok:true,value};}catch(e){result={ok:false,status:e.status??null,code:e.code??'UNEXPECTED',message:e.message};}
 return {...result,trace,gateOps,scopeKeys,loaderKeys,counts:{verifies,gates,loads,expiryReads,begins,rollbacks,commits,runQueries},queryCount:queries.length,readOnly:!queries.some(q=>/\b(INSERT|UPDATE|DELETE)\s+(INTO|FROM|evlab\.)/i.test(q)),rawNotEchoed:!JSON.stringify(result).includes('RAW_DRAFT_PRIVATE')};
}
(async()=>{const items=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),out=[];for(const item of items)out.push(await run(item));process.stdout.write(JSON.stringify(out));})().catch(()=>process.exit(1));
''')
 def one(self,mode='positive',data=None):
  path=self.work/'input.json';path.write_text(json.dumps([{'mode':mode,'input':data or fixtures.complete()}]));done=subprocess.run(['node',str(self.driver),str(self.work/'service.cjs'),str(path)],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(done.returncode,0,done.stderr);self.assertEqual(done.stderr,'');result=json.loads(done.stdout)[0];self.assertTrue(result['readOnly']);self.assertTrue(result['rawNotEchoed']);return result
 def denied(self,mode,status=503,code='OCPP201_JOURNAL_SOURCE_UNAVAILABLE'):
  r=self.one(mode);self.assertFalse(r['ok'],r);self.assertEqual((r['status'],r['code']),(status,code),r);self.assertEqual(r['counts']['commits'],0);self.assertNotIn('value',r);return r
 def test_01_positive_exact_gate_order_independent_anchor_and_closed_scope(self):
  r=self.one();self.assertTrue(r['ok'],r);self.assertEqual(r['counts'],dict(verifies=3,gates=3,loads=1,expiryReads=2,begins=1,rollbacks=0,commits=1,runQueries=1));self.assertEqual(r['gateOps'],['runs201.journal']*3);self.assertEqual(r['loaderKeys'],[['environmentId','workspaceId']]);self.assertEqual(sorted(r['value']['scope']),['environmentId','runId','workspaceId']);self.assertEqual(r['trace'],['begin','workspace','verify','gate','run-lock','verify','gate','expiry','inventory','load','verify','gate','expiry','commit'])
 def test_02_mandatory_gate_and_bounded_id_before_any_query(self):
  for mode,status,code in [('missing-gate',503,'RESOURCE_GUARD_REQUIRED'),('bad-id',400,'VALIDATION_FAILED')]:self.assertEqual(self.denied(mode,status,code)['queryCount'],0)
 def test_03_foreign_or_wrong_namespace_404_before_source_load(self):self.assertEqual(self.denied('not-found',404,'NOT_FOUND')['counts']['loads'],0)
 def test_04_nonterminal_and_expired_before_source_load(self):
  for mode,status,code in [('nonterminal',409,'OCPP201_JOURNAL_NOT_TERMINAL'),('expired-before',410,'EVIDENCE_EXPIRED'),('expired-after-lock',410,'EVIDENCE_EXPIRED')]:self.assertEqual(self.denied(mode,status,code)['counts']['loads'],0)
 def test_05_expiry_at_end_discards_already_projected_value(self):self.assertEqual(self.denied('expired-end',410,'EVIDENCE_EXPIRED')['counts']['loads'],1)
 def test_06_metadata_source_and_recorded_anchor_inconsistencies(self):
  for mode in ['missing-terminal','wrong-execution-source','wrong-terminal-source','wrong-recorded','missing-finished','source-count']:self.denied(mode)
 def test_07_original_inventory_shape_membership_and_hash_required(self):
  for mode in ['inventory-extra','inventory-missing','inventory-duplicate','inventory-hash']:self.denied(mode)
 def test_08_metadata_count_limit_fails_before_source_load(self):self.assertEqual(self.denied('source-count-limit',503,'OCPP201_JOURNAL_LIMIT')['counts']['loads'],0)
 def test_09_loader_cannot_replace_independent_anchor_or_payload(self):
  for mode in ['wrong-terminal-fingerprint','loader-body','loader-seal','loader-source']:self.denied(mode)
  self.denied('loader-scope',404,'NOT_FOUND')
 def test_10_after_lock_current_denial_precedes_private_load(self):
  for mode in ['gate-after-lock','verify-deny']:self.assertEqual(self.denied(mode,403,'ACCESS_DENIED')['counts']['loads'],0)
 def test_11_final_current_denial_rolls_back_no_projection_returned(self):self.assertEqual(self.denied('gate-end',403,'ACCESS_DENIED')['counts']['loads'],1)
 def test_12_only_fully_rolled_back_serialization_retries(self):
  r=self.one('retry-once');self.assertTrue(r['ok'],r);self.assertEqual((r['counts']['begins'],r['counts']['rollbacks'],r['counts']['commits']),(2,1,1));self.assertEqual(r['trace'][:7],['begin','workspace','verify','gate','run-lock','rollback','begin'])
 def test_13_exhausted_serialization_and_nonretryable_errors(self):
  for mode,code,begins in [('retry-exhausted','40001',3),('other-sql','42P01',1),('control40001','40001',1)]:
   r=self.one(mode);self.assertFalse(r['ok'],r);self.assertEqual(r['code'],code);self.assertEqual((r['counts']['begins'],r['counts']['rollbacks'],r['counts']['commits']),(begins,begins,0))
 def test_14_no_implicit_export_get_or_frames_grant_and_verified_negative_source(self):
  r=self.one(data=fixtures.terminal(fixtures.base()));self.assertTrue(r['ok'],r);self.assertEqual(r['value']['cores'],[]);self.assertEqual(len(r['value']['comparisons']),4);self.assertEqual(set(r['gateOps']),{'runs201.journal'})
 def test_15_bundle_uses_explicit_mock_ports_not_real_database(self):
  meta=json.loads((self.work/'metafile.json').read_text());paths=set(meta['inputs']);self.assertTrue(any(p.endswith('journal-read-tests/ports.ts') for p in paths));self.assertFalse(any(p.endswith(('store.ts','ocpp201_result_store.ts','ocpp201_execution.ts')) for p in paths));self.assertNotIn('pg',{i['path'] for x in meta['inputs'].values() for i in x.get('imports',[]) if i.get('external')})
 def test_16_loader_limit_is_mapped_from_explicit_private_cause(self):self.assertEqual(self.denied('loader-limit',503,'OCPP201_JOURNAL_LIMIT')['counts']['loads'],1)
if __name__=='__main__':unittest.main(verbosity=2)
