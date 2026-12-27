#!/usr/bin/env python3
"""Exercise real coordinator ownership/recovery in an isolated source and data snapshot."""
import hashlib,json,os,shutil,signal,subprocess,sys,time
from pathlib import Path
from datetime import datetime,timezone
from qualify_local_tooling import Qualification,request,stop_group
from build_artifacts import verify_native,verify_site
ROOT=Path(__file__).resolve().parents[1]

class RuntimeQualification(Qualification):
 def __init__(self):
  super().__init__();destination=self.output.with_name(self.output.name.replace('dev005-','dev034-',1));self.output.rename(destination);self.output=destination;self.snapshot=destination/'source'
  self.record.update(task='DEV-034',tests=0)
  self.record['limitations']+=['Reuses exact verified native API and browser artifacts; clean dependency installation and customer account onboarding remain the separate DEV-032 checkpoint.','Fixture authentication only; no owner identity/configuration/data copied. General destructive reset, live restore and identity backup are not implemented by this checkpoint.']
  self.env.update(LAB_RUNNER='off',LAB_RETENTION='off',LAB_SCHEDULER='off',LAB_ASSISTANT_RUNNER='off')
  native=self.snapshot/'.local/native';native.mkdir(parents=True)
  for name in ('control-api','control-api.build.json'):shutil.copy2(ROOT/'.local/native'/name,native/name)
  shutil.copytree(ROOT/'.local/standards',self.snapshot/'.local/standards');shutil.copytree(ROOT/'dist',self.snapshot/'dist')
  self.record['nativeBuild']=verify_native(native/'control-api');verify_site(self.snapshot/'dist')
 def check(self,name):self.record['tests']+=1;self.record['steps'].append({'name':name,'passed':True});self.save();print(name+' passed',flush=True)
 def start(self,fixtures=True,no_build=True):
  super().start(fixtures=fixtures,no_build=no_build)
  for _ in range(100):
   value=json.loads((self.snapshot/'.local/runtime/state.json').read_text())
   if value['coordinator']['pid']==self.stack.pid and value['phase']=='ready':break
   if self.stack.poll() is not None:raise RuntimeError('Coordinator exited before ready journal publication.')
   time.sleep(.05)
  else:raise RuntimeError('Coordinator did not publish ready phase.')
 def observed(self):return json.loads(self.python('runtime-status-'+str(self.record['tests']),'scripts/local_runtime.py','status'))
 def local_sql(self,name,query,database='ev_charging_lab'):
  code="import sys;sys.path.insert(0,'scripts');import local_db;print(local_db.sql("+repr(query)+','+repr(database)+'))'
  return self.run(name,[sys.executable,'-c',code]).strip()
 def cleanup(self):
  # Failed drills may have intentionally killed the supervisor. Let the
  # product's exact-identity recovery check its own children before DB stop.
  journal=self.snapshot/'.local/runtime/state.json'
  if self.stack is None and journal.exists():
   try:self.python('cleanup-recorded-owned-children','scripts/local_runtime.py','stop','--recover-orphans',timeout=25)
   except Exception as error:self.record.update(cleanupFailure=str(error),passed=False,completeQualification=False)
  super().cleanup()
 def interrupted_start(self):
  marker=self.snapshot/'.local/startup-held';holder=None;process=None
  code="import sys,time,pathlib;sys.path.insert(0,'scripts');import local_db\nwith local_db.migration_lock(local_db.DATABASE):\n pathlib.Path("+repr(str(marker))+").touch();time.sleep(30)\n"
  try:
   holder=subprocess.Popen([sys.executable,'-c',code],cwd=self.snapshot,env=self.env,start_new_session=True)
   for _ in range(100):
    if marker.exists():break
    time.sleep(.02)
   assert marker.exists()
   log=(self.output/'interrupted-start.log').open('w')
   process=subprocess.Popen([sys.executable,'scripts/dev_local.py','--no-build','--development-identities','--port',str(self.preview_port),'--api-port',str(self.api_port)],cwd=self.snapshot,env=self.env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
   journal=self.snapshot/'.local/runtime/state.json'
   for _ in range(100):
    value=json.loads(journal.read_text())
    if value['coordinator']['pid']==process.pid and value['phase']=='starting':break
    time.sleep(.05)
   else:raise RuntimeError('Interrupted startup never recorded its ownership.')
   process.send_signal(signal.SIGTERM);assert process.wait(timeout=10)==0;log.close()
   assert self.observed()['state']=='stopped'
  finally:stop_group(process);stop_group(holder)
  self.check('interrupt-during-real-migration-lock-wait-stops-cleanly')
 def restore_drill(self):
  path=self.output/'owned-canary.dump';fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600);os.close(fd)
  try:
   self.local_sql('create-isolated-restore-database','CREATE DATABASE ev_charging_lab_test;','postgres')
   code="import sys,subprocess;sys.path.insert(0,'scripts');import local_db\nlocal_db.verify_cluster()\n"
   args=['-h','127.0.0.1','-p',str(self.db_port),'-U','lab']
   code+="subprocess.run([local_db.tool('pg_dump'),"+','.join(repr(s) for s in args)+",'-Fc','-d','ev_charging_lab','-f',"+repr(str(path))+"],check=True)\n"
   code+="subprocess.run([local_db.tool('pg_restore'),"+','.join(repr(s) for s in args)+",'--exit-on-error','-d','ev_charging_lab_test',"+repr(str(path))+"],check=True)\n"
   self.run('real-private-dump-and-isolated-restore',[sys.executable,'-c',code])
   assert self.local_sql('restored-canary',"SELECT value FROM evlab.qual_runtime_canary;",'ev_charging_lab_test')=='committed-runtime-canary'
   query="SELECT string_agg(name || ':' || sha256,',' ORDER BY name) FROM evlab.schema_migrations;"
   assert self.local_sql('original-migration-ledger',query)==self.local_sql('restored-migration-ledger',query,'ev_charging_lab_test')
   self.record['restoredDumpSha256']=hashlib.sha256(path.read_bytes()).hexdigest();self.check('actual-owned-dump-restore-preserves-canary-and-migration-ledger')
  finally:path.unlink(missing_ok=True)
 def execute(self):
  self.start(fixtures=True);assert self.observed()['state']=='ready';self.check('actual-native-and-preview-ready-journal')
  self.python('second-coordinator-refused','scripts/dev_local.py','--no-build','--development-identities','--port',str(self.preview_port),'--api-port',str(self.api_port),expected=1,timeout=10)
  assert request(self.api_port,'/health/ready')[0]==200;self.check('second-coordinator-refusal-preserves-first-owner')
  self.local_sql('write-committed-runtime-canary',"CREATE TABLE evlab.qual_runtime_canary(value text PRIMARY KEY); INSERT INTO evlab.qual_runtime_canary VALUES ('committed-runtime-canary');")
  self.stop(signal.SIGINT);assert self.observed()['state']=='stopped';self.start(fixtures=True)
  assert self.local_sql('read-retained-runtime-canary','SELECT value FROM evlab.qual_runtime_canary;')=='committed-runtime-canary';self.check('sigint-restart-retains-committed-data-and-releases-listeners')
  self.python('explicit-cli-stop','scripts/local_runtime.py','stop',timeout=20);self.stop();assert self.observed()['state']=='stopped';self.check('explicit-cli-stop-confirms-owned-application-shutdown')
  self.interrupted_start();self.start(fixtures=True)
  self.child_failure();self.start(fixtures=True);self.child_failure(preview=True);self.check('failed-api-or-preview-stops-only-owned-sibling')
  self.start(fixtures=True);journal=self.snapshot/'.local/runtime/state.json';original=journal.read_text()
  os.kill(self.stack.pid,signal.SIGKILL);self.stack.wait(timeout=5);self.stack=None;self.stack_log.close();self.stack_log=None
  assert self.observed()['state']=='recovery-required';assert request(self.api_port,'/health/ready')[0]==200
  # A real unrelated same-user process must survive a forged child record.
  canary=subprocess.Popen([sys.executable,'-c','import time;time.sleep(40)'],cwd=self.snapshot,env=self.env,start_new_session=True)
  try:
   code="import json,sys;from pathlib import Path;sys.path.insert(0,'scripts');import local_runtime\np=Path('.local/runtime/state.json');d=json.loads(p.read_text());d['children']['api']=local_runtime.identity("+str(canary.pid)+");p.write_text(json.dumps(d))\n"
   self.run('forge-owned-fixture-child-record',[sys.executable,'-c',code])
   self.python('foreign-child-refused','scripts/local_runtime.py','stop','--recover-orphans',expected=1,timeout=10);assert canary.poll() is None;assert request(self.api_port,'/health/ready')[0]==200
   journal.write_text(original)
   altered=json.loads(original);altered['children']['api']['started']='changed-start-time';journal.write_text(json.dumps(altered))
   self.python('changed-start-refused','scripts/local_runtime.py','stop','--recover-orphans',expected=1,timeout=10);assert canary.poll() is None;assert request(self.api_port,'/health/ready')[0]==200
   journal.write_text(original);self.check('foreign-command-and-changed-start-refuse-before-signals')
   self.python('explicit-owned-orphan-recovery','scripts/local_runtime.py','stop','--recover-orphans',timeout=25);assert self.observed()['state']=='stopped';assert canary.poll() is None;self.check('hard-killed-coordinator-owned-orphans-recovered-canary-untouched')
  finally:
   try:
    current=json.loads(journal.read_text())
    if current['phase']!='stopped':journal.write_text(original)
   finally:stop_group(canary)
  self.start(fixtures=True);assert self.local_sql('post-orphan-recovery-canary','SELECT value FROM evlab.qual_runtime_canary;')=='committed-runtime-canary';self.stop();self.restore_drill()
  self.python('stopped-runtime-status','scripts/local_runtime.py','status')
  current={name:hashlib.sha256((self.snapshot/name).read_bytes()).hexdigest() for name in self.inventory};assert current==self.inventory
  self.record.update(sourceInventoryUnchanged=True,passed=True,completeQualification=True)

def main():
 q=RuntimeQualification()
 try:q.execute()
 except (Exception,KeyboardInterrupt) as error:q.record['failure']=str(error);print(str(error),file=sys.stderr)
 finally:
  q.cleanup();q.record['finishedAt']=datetime.now(timezone.utc).isoformat();q.save();(ROOT/'.local/qualification/latest-dev034.json').write_text(json.dumps({'result':str((q.output/'result.json').relative_to(ROOT)),'passed':q.record['passed']})+'\n');print('Evidence: '+str((q.output/'result.json').relative_to(ROOT)),flush=True)
 return 0 if q.record['passed'] else 1
if __name__=='__main__':raise SystemExit(main())
