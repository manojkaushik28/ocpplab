"""Pure export-audit transaction fixtures; actual audit helper, modeled SQL ports.

No real PostgreSQL rollback, OAuth, native HTTP or delivered-download claim.
Only this class's methods are collected; tracked retry/run fixture setup is reused.
"""
from copy import deepcopy
import unittest
import ocpp201_read_retry_test as retry_fixtures
import ocpp201_result_gate_test as terminal_fixtures

class ExportAudit201Pure(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  retry_fixtures.ReadRetry201Pure.setUpClass.__func__(cls)
  source=cls.driver.read_text()
  source=source.replace('const grants=[],oldNow=Date.now;', 'const auditAttempts=[],committedAuditRows=[];let stagedAuditRows=[];const grants=[],oldNow=Date.now;')
  source=source.replace("if(sql.startsWith('SELECT m.role'))return {rows:[{role:scope.role,revision:1}]};", "if(sql.startsWith('SELECT m.role'))return {rows:item.memberMissingAfterAudit&&audits>0?[]:[{role:item.currentRole||scope.role,revision:item.currentRevision||1}]};")
  source=source.replace("if(sql.startsWith('SELECT 1 FROM evlab.export_grants'))return {rows:item.noEntitlement?[]:[{'?column?':1}]};", "if(sql.startsWith('SELECT 1 FROM evlab.export_grants'))return {rows:item.noEntitlement||item.removeEntitlementAfterAudit&&audits>0?[]:[{'?column?':1}]};")
  source=source.replace("if(sql.startsWith('INSERT INTO evlab.audit')){audits++;return {rows:[],rowCount:1};}", "if(sql.startsWith('INSERT INTO evlab.audit')){auditAttempts.push([...args]);if(item.auditFailure)throw Object.assign(new Error('Controlled audit insert failure.'),{code:item.auditFailure});audits++;stagedAuditRows.push([...args]);return {rows:[],rowCount:1};}")
  source=source.replace('held={row:JSON.parse(JSON.stringify(row)),audits,updates};', 'held={row:JSON.parse(JSON.stringify(row)),audits,updates,stagedAuditRows:JSON.parse(JSON.stringify(stagedAuditRows))};')
  source=source.replace("if(sql==='ROLLBACK'){rollbacks++;", "if(sql==='ROLLBACK'){stagedAuditRows=held.stagedAuditRows;rollbacks++;")
  source=source.replace("if(sql==='COMMIT'){commits++;committedAudits=audits;}", "if(sql==='COMMIT'){commits++;committedAudits=audits;committedAuditRows.push(...stagedAuditRows);stagedAuditRows=[];}")
  source=source.replace("if(item.denyAttempt===starts)throw", "if(item.revokeAfterAudit&&audits>0||item.denyAttempt===starts)throw")
  source=source.replace("value=await m.api.report201(client,scope,id,g);", "value=Object.hasOwn(item,'requestId')?await m.api.report201(client,scope,id,g,item.requestId):await m.api.report201(client,scope,id,g);")
  source=source.replace('committedAudits,updateAttempts};', 'committedAudits,updateAttempts,auditAttempts,committedAuditRows,stagedAuditRows};')
  for marker in ['auditAttempts.push','committedAuditRows.push','item.revokeAfterAudit','item.requestId','stagedAuditRows=held.stagedAuditRows']:
   assert marker in source,marker
  cls.driver.write_text(source)
 invoke=retry_fixtures.ReadRetry201Pure.invoke
 def report(self,**values):
  return self.invoke('report',**values)
 def no_committed_audit(self,r):
  self.assertEqual((r['audits'],r['committedAudits'],r['committedAuditRows'],r['stagedAuditRows']),(0,0,[],[]),r)
 def test_01_success_commits_exact_current_scoped_actor_action_and_request(self):
  r=self.report(requestId='http-owned-request-1',currentRole='Viewer',currentRevision=7)
  self.assertTrue(r['ok'],r);self.assertEqual(r['errors'],[]);self.assertEqual((r['starts'],r['commits'],r['rollbacks']),(1,1,0))
  d=terminal_fixtures.complete();expected=[d['scope']['workspaceId'],d['scope']['environmentId'],'engineer','run201.report.exported',d['scope']['runId'],'http-owned-request-1']
  self.assertEqual(r['committedAuditRows'],[expected]);self.assertEqual(r['auditAttempts'],[expected]);self.assertEqual(r['stagedAuditRows'],[])
  self.assertTrue(all(g['scope']['role']=='Viewer' and g['scope']['membershipRevision']==7 for g in r['grants']))
  sql=[q['sql'] for q in r['queries']];insert=next(i for i,v in enumerate(sql) if v.startswith('INSERT INTO evlab.audit'))
  self.assertLess(insert,max(i for i,v in enumerate(sql) if v.startswith('SELECT m.role')));self.assertLess(insert,max(i for i,v in enumerate(sql) if v.startswith('SELECT 1 FROM evlab.export_grants')));self.assertEqual(sql[-1],'COMMIT')
 def test_02_commit_40001_restarts_full_read_commits_one_with_same_explicit_request(self):
  for failures in [1,2]:
   r=self.report(requestId='same-logical-export',failures=failures,failAt='commit');self.assertTrue(r['ok'],r)
   self.assertEqual((r['starts'],r['rollbacks'],r['commits']),(failures+1,failures,1));self.assertEqual((r['audits'],r['committedAudits']),(1,1));self.assertEqual(len(r['auditAttempts']),failures+1);self.assertEqual(len(r['committedAuditRows']),1)
   self.assertEqual({v[5] for v in r['auditAttempts']},{'same-logical-export'});self.assertEqual(r['loaderCalls'],failures+1)
 def test_03_default_server_uuid_is_allocated_once_outside_retry(self):
  r=self.report(failures=1,failAt='expiry');self.assertTrue(r['ok'],r);ids=[v[5] for v in r['auditAttempts']]
  self.assertEqual(len(ids),2);self.assertEqual(ids[0],ids[1]);self.assertRegex(ids[0],r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');self.assertEqual(len(r['committedAuditRows']),1)
 def test_04_exhausted_commit_serialization_leaves_no_committed_export(self):
  r=self.report(failures=5,failAt='commit',requestId='exhausted');self.assertFalse(r['ok']);self.assertEqual(r['code'],'40001');self.assertEqual((r['starts'],r['rollbacks'],r['commits']),(3,3,0));self.assertEqual(len(r['auditAttempts']),3);self.no_committed_audit(r)
 def test_05_current_operation_revoked_after_staged_audit_rolls_back(self):
  r=self.report(revokeAfterAudit=True);self.assertFalse(r['ok']);self.assertEqual(r['code'],'ACCESS_DENIED');self.assertEqual(len(r['auditAttempts']),1);self.no_committed_audit(r);self.assertEqual(r['queries'][-1]['sql'],'ROLLBACK')
 def test_06_export_entitlement_removed_after_staged_audit_rolls_back(self):
  r=self.report(removeEntitlementAfterAudit=True);self.assertFalse(r['ok']);self.assertEqual(r['code'],'ACCESS_DENIED');self.assertEqual(len(r['auditAttempts']),1);self.no_committed_audit(r)
 def test_07_member_removed_after_staged_audit_rolls_back(self):
  r=self.report(memberMissingAfterAudit=True);self.assertFalse(r['ok']);self.assertEqual(r['code'],'NOT_FOUND');self.assertEqual(len(r['auditAttempts']),1);self.no_committed_audit(r)
 def test_08_original_source_expires_after_staged_audit_rolls_back(self):
  r=self.report(endExpired=True);self.assertFalse(r['ok']);self.assertEqual((r['status'],r['code']),(410,'EVIDENCE_EXPIRED'));self.assertEqual(len(r['auditAttempts']),1);self.no_committed_audit(r)
 def test_09_missing_corrupt_or_expired_originals_never_attempt_audit(self):
  for args in [{'fault':'missing'},{'fault':'bad-frame'},{'fault':'foreign-validator'},{'fault':'raw-token'},{'expired':True}]:
   r=self.report(**args);self.assertFalse(r['ok'],r);self.assertEqual(r['auditAttempts'],[]);self.no_committed_audit(r)
 def test_10_denied_foreign_or_invalid_request_never_attempts_audit(self):
  for args in [{'noEntitlement':True},{'revokeAfter':1},{'wrongVersion':True},{'badId':True},{'requestId':''},{'requestId':'bad\r\nrequest'},{'requestId':'x'*129},{'requestId':None}]:
   r=self.report(**args);self.assertFalse(r['ok'],r);self.assertEqual(r['auditAttempts'],[]);self.no_committed_audit(r)
 def test_11_audit_insert_failure_fails_export_and_rolls_back(self):
  r=self.report(auditFailure='XX000');self.assertFalse(r['ok']);self.assertEqual(r['code'],'XX000');self.assertEqual((r['starts'],r['rollbacks'],r['commits']),(1,1,0));self.no_committed_audit(r)
 def test_12_complete_failed_comparison_is_audited_without_upgrading_result(self):
  d=deepcopy(terminal_fixtures.complete());d['admitted']['suite']['assertions'][0]['expected']=not d['admitted']['suite']['assertions'][0]['expected'];d['recorded']={'state':'Failed','gate':'Blocked','cleanup':'Complete'}
  # Invoke's fixed complete fixture is intentionally kept; use its tracked
  # driver directly for this original alternate admitted comparison fixture.
  import json,os,subprocess
  path=self.work/'failed-report.json';path.write_text(json.dumps([{'op':'report','input':d,'requestId':'failed-comparison'}]))
  p=subprocess.run(['node',str(self.driver),str(self.module),str(path),str(retry_fixtures.ROOT/'node_modules/jsonschema')],cwd=retry_fixtures.ROOT,env={**os.environ,'LAB_AUTH_MODE':'development'},capture_output=True,text=True,timeout=15);self.assertEqual(p.returncode,0,p.stderr);self.assertEqual(p.stderr,'');r=json.loads(p.stdout)[0]
  self.assertTrue(r['ok'],r);self.assertEqual(r['value']['run']['result']['current']['gate'],'Blocked');self.assertEqual(len(r['committedAuditRows']),1)

if __name__=='__main__':unittest.main(verbosity=2)
