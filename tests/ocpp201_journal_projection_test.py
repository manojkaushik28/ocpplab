"""Isolated Node-only journal projection proof. No native/DB/API/grant/live claims."""
from copy import deepcopy
from pathlib import Path
import hashlib,json,subprocess,tempfile,unittest
import ocpp201_result_gate_test as fixtures
ROOT=Path(__file__).resolve().parents[1]
class JournalProjectionDraft(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.work=ROOT/'.local/journal-projection-tests';cls.work.mkdir(parents=True,exist_ok=True);cls.bundle=cls.work/'projection.cjs';entry=cls.work/'entry.ts'
  entry.write_text(''.join('export * as '+alias+' from '+json.dumps(str(ROOT/module))+';\n' for alias,module in [('adapter','apps/api/ocpp201_journal_projection'),('gate','apps/api/ocpp201_result_gate'),('assertions','apps/api/ocpp201_assertions')])+"export {ocpp201JournalDocument} from "+json.dumps(str(ROOT/'packages/contracts/ocpp201_schemas'))+";\nexport {Validator} from 'jsonschema';\n")
  done=subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(entry),'--bundle','--platform=node','--format=cjs','--metafile='+str(cls.work/'metafile.json'),'--outfile='+str(cls.bundle)],cwd=ROOT,capture_output=True,text=True,timeout=30)
  if done.returncode:raise RuntimeError(done.stderr)
  cls.driver=cls.work/'driver.cjs';cls.driver.write_text(r'''
const fs=require('node:fs'),m=require(process.argv[2]);
function prepare(d,keep=false){const fp=m.assertions.fingerprintAssertion201;
 const dataset=c=>({format:'local-ocpp201-assertion-input@1',scope:d.scope,protocol:d.protocol,baselineId:d.baselineId,profile:d.profile,suite:d.admitted.suite,suiteFingerprint:d.admitted.suiteFingerprint,validator:d.admitted.validator,checkpoint:c,source:{state:'Available',complete:true},frames:d.frames.filter(v=>c.receipt.frameSequences.includes(v.sequence)),cores:d.cores.filter(v=>c.receipt.coreIds.includes(v.coreId)),attempts:d.attempts.filter(v=>c.receipt.attemptRecordIds.includes(v.recordId))});
 if(!keep)d.checks=d.admitted.suite.assertions.map(p=>{const payload=m.assertions.evaluateOcpp201Assertion(dataset(d.checkpoints.find(c=>c.receipt.stepIndex===p.afterStep)),p.id);return {scope:d.scope,checkId:p.id,stepIndex:p.afterStep,subject:p.subject,resultStatus:payload.status,resultReason:payload.reason,fingerprint:fp(payload),sourceCount:payload.refs.length,payload,sources:payload.refs};});
 const refs=[...d.frames.map(v=>({kind:'Frame',id:v.sequence,fingerprint:fp(v)})),...d.cores.map(v=>({kind:'EventCore',id:v.coreId,fingerprint:v.fingerprint})),...d.attempts.map(v=>({kind:'EventAttempt',id:v.recordId,fingerprint:v.fingerprint})),...d.checkpoints.map(v=>({kind:'Checkpoint',id:v.id,fingerprint:v.fingerprint})),...d.checks.map(v=>({kind:'Check',id:v.checkId,fingerprint:v.fingerprint})),...d.diagnostics.map(v=>({kind:'Diagnostic',id:v.id,fingerprint:fp(v)}))];
 const last=d.checkpoints.slice().sort((a,b)=>a.receipt.stepIndex-b.receipt.stepIndex).at(-1),payload={format:'local-ocpp201-terminal-seal@1',policy:m.gate.RESULT201_POLICY,sourceFingerprint:d.admitted.sourceFingerprint,suiteFingerprint:d.admitted.suiteFingerprint,planFingerprint:m.gate.terminal201PlanFingerprint(d.admitted.suite),lastCheckpointId:last?.id??null,lastCheckpointFingerprint:last?.fingerprint??null,recorded:d.recorded,inventoryFingerprint:m.gate.terminal201InventoryFingerprint(refs)};
 d.seal={scope:d.scope,fingerprint:fp(payload),sourceCount:refs.length,payload,sources:refs};return d;}
function anchor(d){return {scope:{...d.scope},protocol:d.protocol,baselineId:d.baselineId,profile:d.profile,evidenceState:'Available',sourceFingerprint:d.admitted.sourceFingerprint,terminalFingerprint:d.seal.fingerprint,inventoryFingerprint:d.seal.payload.inventoryFingerprint,recorded:{...d.recorded}};}
function clone(v){return JSON.parse(JSON.stringify(v));}
let values=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),out=[];
for(const item of values){let d=prepare(item.input),a=anchor(d);const original=JSON.stringify(d),fixed=JSON.stringify(a);
 if(item.mutation==='source-hash')a.sourceFingerprint='f'.repeat(64);
 if(item.mutation==='terminal-hash')a.terminalFingerprint='f'.repeat(64);
 if(item.mutation==='inventory-hash')a.inventoryFingerprint='f'.repeat(64);
 if(item.mutation==='scope')a.scope.runId='foreign-run';
 if(item.mutation==='scope-extra')d.scope.principal='not-an-evidence-scope';
 if(item.mutation==='anchor-extra')a.privateSeed='RAW_DRAFT_PRIVATE';
 if(item.mutation==='expired-anchor')a.evidenceState='Expired';
 if(item.mutation==='expired-input')d.source.state='Expired';
 if(item.mutation==='unavailable')d.source={state:'Unavailable',complete:false};
 if(item.mutation==='nonterminal'){a.recorded=d.recorded={state:'Running',gate:'Pending',cleanup:'Pending'};a.terminalFingerprint=null;a.inventoryFingerprint=null;}
 if(item.mutation==='missing-core')d.cores.pop();
 if(item.mutation==='missing-core-payload')d.cores[0].payload=null;
 if(item.mutation==='core-value')d.cores[0].payload.samples[0].energyWh++;
 if(item.mutation==='core-fingerprint')d.cores[0].fingerprint='f'.repeat(64);
 if(item.mutation==='attempt-frame')d.attempts.find(x=>x.payload.outcome==='Acknowledged').payload.sourceFrameSequence='999';
 if(item.mutation==='comparison-actual')d.checks[0].payload.actual='RAW_DRAFT_VALUE';
 if(item.mutation==='comparison-fingerprint')d.checks[0].fingerprint='f'.repeat(64);
 if(item.mutation==='comparison-ref')d.checks[0].sources.pop();
 if(item.mutation==='comparison-payload')d.checks[0].payload=null;
 if(item.mutation==='comparison-scope')d.checks[0].scope={...d.scope,runId:'foreign-run'};
 if(item.mutation==='raw-core')d.cores[0].payload.transactionId='RAW_DRAFT_PRIVATE';
 if(item.mutation==='raw-attempt')d.attempts[0].payload.messageId='RAW_DRAFT_PRIVATE';
 if(item.mutation==='raw-comparison')d.checks[0].payload.identity_seed='RAW_DRAFT_PRIVATE';
 if(item.mutation==='reseal-state'){d.recorded={state:'Failed',gate:'Blocked',cleanup:'Complete'};prepare(d);}
 if(item.mutation==='oversize')d.admitted.suite.description='x'.repeat(16777217);
 if(item.mutation==='cyclic')d.frames[0].wire.push(d.frames[0].wire);
 if(item.mutation==='reorder'){d.cores.reverse();d.attempts.reverse();d.checks.reverse();d.checkpoints.reverse();}
 if(item.mutation==='reverse-refs'){for(const c of d.checks){c.payload.refs.reverse();c.sources.reverse();c.fingerprint=m.assertions.fingerprintAssertion201(c.payload);}prepare(d,true);a=anchor(d);}
 const before=item.mutation==='cyclic'?null:JSON.stringify(d),anchorBefore=JSON.stringify(a);
 try{const value=m.adapter.projectOcpp201Journal(item.mutation==='null'?null:d,a);let detached=true;
 if(item.mutateOutput&&value.cores.length){value.cores[0].core.samples[0].energyWh++;value.comparisons[0].refs[0].id='output-only';detached=JSON.stringify(d)===before;}
 out.push({ok:true,value,inputUnchanged:before===JSON.stringify(d),anchorUnchanged:anchorBefore===JSON.stringify(a),detached,originalScopeKeys:Object.keys(d.scope)});
 }catch(error){out.push({ok:false,code:error.code??'UNEXPECTED',status:error.status??null,message:error.message,rawNotEchoed:!JSON.stringify({code:error.code,message:error.message}).includes('RAW_DRAFT'),inputUnchanged:before===null||before===JSON.stringify(d),anchorUnchanged:anchorBefore===JSON.stringify(a)});}}
process.stdout.write(JSON.stringify(out));
''')
 def call(self,items):
  p=self.work/'input.json';p.write_text(json.dumps(items,separators=(',',':')));r=subprocess.run(['node',str(self.driver),str(self.bundle),str(p)],cwd=ROOT,capture_output=True,text=True,timeout=30);self.assertEqual(r.returncode,0,r.stderr);self.assertEqual(r.stderr,'');values=json.loads(r.stdout)
  for v in values:self.assertTrue(v['inputUnchanged']);self.assertTrue(v['anchorUnchanged'])
  return values
 def one(self,mutation=None,data=None,**kw):return self.call([{'input':data or fixtures.complete(),**({'mutation':mutation} if mutation else {}),**kw}])[0]
 def refused(self,mutation,status=503,code='OCPP201_JOURNAL_SOURCE_UNAVAILABLE'):
  r=self.one(mutation);self.assertFalse(r['ok'],r);self.assertEqual((r['status'],r['code']),(status,code));self.assertTrue(r['rawNotEchoed']);self.assertNotIn('value',r);return r
 def test_01_full_comparisons_actual_refs_and_logical_cores_are_verified(self):
  r=self.one();self.assertTrue(r['ok'],r);v=r['value'];self.assertEqual(v['result']['current']['gate'],'Passed');self.assertTrue(v['proof']['wholeInventoryVerified']);self.assertEqual(v['proof']['mode'],'TerminalWholeInventory');self.assertEqual(len(v['cores']),2);self.assertEqual([x['core']['eventType'] for x in v['cores']],['Started','Ended']);self.assertTrue(all(x['refs'] and x['title'] and 'actual' in x['recorded'] and x['recorded']==x['current'] for x in v['comparisons']));self.assertTrue(all(x['core']['transactionAlias']=='tx-1' for x in v['cores']))
 def test_02_verified_negative_zero_events_retains_comparisons_not_unavailable_empty(self):
  r=self.one(data=fixtures.terminal(fixtures.base()));self.assertTrue(r['ok'],r);v=r['value'];self.assertEqual(v['cores'],[]);self.assertEqual(v['attempts'],[]);self.assertEqual(len(v['comparisons']),4);self.assertEqual(v['result']['current']['gate'],'Passed')
 def test_03_failed_comparison_with_whole_proof_is_available(self):
  d=fixtures.complete();d['admitted']['suite']['assertions'][0]['expected']=not d['admitted']['suite']['assertions'][0]['expected'];d['recorded']={'state':'Failed','gate':'Blocked','cleanup':'Complete'};r=self.one(data=d);self.assertTrue(r['ok'],r);self.assertEqual(r['value']['result']['current']['gate'],'Blocked');self.assertTrue(any(v['current']['status']=='Failed' and v['current']['actual']!=v['expected'] for v in r['value']['comparisons']))
 def test_04_unended_transaction_can_be_authentic_without_passing_gate(self):
  d=fixtures.terminal(fixtures.started());d['recorded']={'state':'InfrastructureError','gate':'Blocked','cleanup':'Complete'};r=self.one(data=d);self.assertTrue(r['ok'],r);self.assertIn('TRANSACTION_NOT_ENDED',r['value']['result']['current']['reasons']);self.assertFalse(any(c['core']['eventType']=='Ended' for c in r['value']['cores']))
 def test_05_retries_keep_one_core_and_separate_prepared_written_timeout_ack_records(self):
  r=self.one(data=fixtures.complete(True));self.assertTrue(r['ok'],r);v=r['value'];self.assertEqual(len(v['cores']),2);start=[a['attempt'] for a in v['attempts'] if a['attempt']['coreId']=='event-1'];self.assertEqual([a['outcome'] for a in start],['Prepared','Written','TimedOut','Prepared','Written','Acknowledged']);self.assertEqual([a['ordinal'] for a in start],[1,1,1,2,2,2]);self.assertIsNone(start[0]['sourceFrameSequence']);self.assertIsNone(start[2]['sourceFrameSequence']);self.assertIsNotNone(start[-1]['sourceFrameSequence'])
 def test_06_independent_anchor_scope_and_hashes_cannot_be_replaced(self):
  self.refused('scope',404,'NOT_FOUND')
  for fault in ['source-hash','terminal-hash','inventory-hash','anchor-extra','reseal-state']:self.refused(fault)
 def test_07_wrong_authenticated_scope_extra_is_not_accepted_as_source_scope(self):self.refused('scope-extra')
 def test_08_missing_or_changed_metadata_payload_and_source_pointer_refuse(self):
  for fault in ['missing-core','missing-core-payload','core-value','core-fingerprint','attempt-frame']:self.refused(fault)
 def test_09_comparison_actual_fingerprint_payload_and_ref_membership_are_proven(self):
  for fault in ['comparison-actual','comparison-fingerprint','comparison-ref','comparison-payload','comparison-scope']:self.refused(fault)
 def test_10_raw_identity_fields_are_refused_without_echo(self):
  for fault in ['raw-core','raw-attempt','raw-comparison']:self.refused(fault)
 def test_11_expired_unavailable_and_nonterminal_are_distinct(self):
  for fault in ['expired-anchor','expired-input']:self.refused(fault,410,'EVIDENCE_EXPIRED')
  self.refused('unavailable');self.refused('nonterminal',409,'OCPP201_JOURNAL_NOT_TERMINAL')
 def test_12_deterministic_display_order_preserves_authored_comparison_order(self):
  d=fixtures.complete(True);r=self.one('reorder',data=d);self.assertTrue(r['ok'],r);v=r['value'];self.assertEqual([c['coreId'] for c in v['cores']],['event-1','event-2']);self.assertEqual([c['checkId'] for c in v['comparisons']],[a['id'] for a in d['admitted']['suite']['assertions']]);self.assertEqual([a['attempt']['ordinal'] for a in v['attempts'][:6]],[1,1,1,2,2,2])
 def test_13_original_reference_sets_can_be_reordered_without_fake_source_changes(self):
  r=self.one('reverse-refs');self.assertTrue(r['ok'],r)
  for c in r['value']['comparisons']:
   keys=[a['kind']+':'+a['id'] for a in c['refs']];self.assertEqual(keys,sorted(keys))
 def test_14_overflow_cycle_and_null_input_fail_closed(self):
  self.refused('oversize',503,'OCPP201_JOURNAL_LIMIT');self.refused('cyclic',503,'OCPP201_JOURNAL_LIMIT');self.refused('null')
 def test_15_output_is_detached_and_closed_allowlist_has_no_wire_or_private_source(self):
  r=self.one(mutateOutput=True);self.assertTrue(r['ok'],r);self.assertTrue(r['detached']);v=r['value'];self.assertEqual(set(v),{'format','protocol','baselineId','profile','scope','evaluatedAt','proof','result','cores','attempts','comparisons','protocolQualification'});serialized=json.dumps(v)
  for name in ['"wire"','"snapshot"','"validator"','"identity_seed"','"privateSeed"','"messageId"','"transactionId"','"idToken"','"authority"']:self.assertNotIn(name,serialized)
 def test_16_projection_graph_excludes_database_executor_and_private_validator(self):
  m=json.loads((self.work/'metafile.json').read_text());paths=list(m['inputs']);self.assertFalse(any('/store.ts' in p or '/ocpp201_execution.ts' in p or '/ocpp201_validation.ts' in p or 'node_modules/pg' in p for p in paths));self.assertTrue(all(not Path(p).is_absolute() for p in paths));self.assertLess(len(paths),30)
 def test_17_int64_capture_references_remain_exact_strings(self):
  d=fixtures.complete();mapping={f['sequence']:str(9007199254740992+int(f['sequence'])) for f in d['frames']}
  for f in d['frames']:f['sequence']=mapping[f['sequence']]
  for a in d['attempts']:
   if a['payload']['sourceFrameSequence'] is not None:a['payload']['sourceFrameSequence']=mapping[a['payload']['sourceFrameSequence']];a['fingerprint']=fixtures.fingerprint(a['payload'])
  for c in d['checkpoints']:c['receipt']['frameSequences']=[mapping[v] for v in c['receipt']['frameSequences']];c['fingerprint']=fixtures.fingerprint(c['receipt'])
  r=self.one(data=d);self.assertTrue(r['ok'],r);values=[a['attempt']['sourceFrameSequence'] for a in r['value']['attempts'] if a['attempt']['sourceFrameSequence'] is not None];self.assertTrue(all(isinstance(v,str) and int(v)>9007199254740991 for v in values));self.assertTrue(set(values)<=set(mapping.values()));self.assertTrue(any(ref['id']=='9007199254740993' for c in r['value']['comparisons'] for ref in c['refs'] if ref['kind']=='Frame'))
 def test_18_published_response_schema_accepts_original_projection_and_refuses_extra_fields(self):
  value=self.one()['value'];path=self.work/'schema-value.json';path.write_text(json.dumps(value))
  code="const fs=require('node:fs'),m=require(process.argv[1]),v=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),validator=new m.Validator();const good=validator.validate(v,m.ocpp201JournalDocument);v.cores[0].core.wireTransactionId='forbidden';console.log(JSON.stringify({errors:good.errors.map(e=>e.stack),extra:validator.validate(v,m.ocpp201JournalDocument).valid}));"
  done=subprocess.run(['node','-e',code,str(self.bundle),str(path)],cwd=ROOT,capture_output=True,text=True,check=True);result=json.loads(done.stdout);self.assertEqual(result['errors'],[]);self.assertFalse(result['extra'])
if __name__=='__main__':unittest.main(verbosity=2)
