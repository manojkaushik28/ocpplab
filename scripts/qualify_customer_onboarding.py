#!/usr/bin/env python3
"""Run published customer setup and actual account/charging recovery in a clean owned snapshot."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,sys,signal,os
from qualify_local_tooling import Qualification
from build_artifacts import verify_native,verify_site
from qualification_results import test_count
ROOT=Path(__file__).resolve().parents[1]
class CustomerQualification(Qualification):
 def __init__(self):
  super().__init__();destination=self.output.with_name(self.output.name.replace('dev005-','dev032-',1));self.output.rename(destination);self.output=destination;self.snapshot=destination/'source';self.record.update(task='DEV-032',completeQualification=False)
  self.env.update(LAB_CUSTOMER_OWNED_SNAPSHOT=str(self.snapshot),LAB_CUSTOMER_API_PORT=str(self.api_port))
  self.record['limitations']+=['Backend OIDC/HTML verification/recovery/enrollment is not interactive browser enrollment, screen-reader, contrast or zoom coverage.','The source snapshot receives its own real local Keycloak/Mailpit/PostgreSQL services and actual application database; no owner runtime/configuration is copied.']
 def execute(self):
  selected=self.run('published-scoped-npm-selection',['npm','exec','--ignore-scripts','--yes','--package=npm@10.8.2','--','which','npm'])
  candidates=[Path(line.strip()) for line in selected.splitlines() if line.startswith('/') and Path(line.strip()).name=='npm']
  if len(candidates)!=1 or not candidates[0].is_file():raise RuntimeError('Scoped npm executable was not identified.')
  executable=candidates[0].resolve();metadata=executable.parent.parent/'package.json'
  if json.loads(metadata.read_text()).get('version')!='10.8.2':raise RuntimeError('Scoped package manager differs from the project pin.')
  self.env['PATH']=str(candidates[0].parent)+os.pathsep+self.env.get('PATH','')
  self.python('published-pre-install-doctor','scripts/doctor.py','--before-install','--json');self.run('published-locked-install',['npm','ci','--ignore-scripts']);self.record['hostTools']=json.loads(self.python('published-installed-doctor','scripts/doctor.py','--json'));self.run('published-approved-artifacts',['npm','run','standards:fetch'])
  self.start(no_build=False)  # Exact documented Python entry, with automatic native/browser builds.
  self.run('published-optional-cli-build',['npm','run','cli:build'])
  create=self.python('real-account-first-result-and-investigation','tests/customer_onboarding_test.py');self.record['createTests']=test_count(create,3)
  self.stop(signal.SIGINT);self.start();self.env['LAB_CUSTOMER_PHASE']='verify'
  verify=self.python('real-application-restart-evidence-and-new-run','tests/customer_onboarding_test.py');self.record['restartTests']=test_count(verify,1)
  self.record['journey']=json.loads((self.snapshot/'.local/customer-journey.json').read_text());assert self.record['journey']['restartVerified'];assert 'token' not in self.record['journey']
  self.stop();self.run('public-link-and-claim-checks',['npm','run','lint']);unit=self.run('public-browser-and-publication-regressions',['npm','test']);self.record['unitTests']=test_count(unit,61);self.run('generated-specification-checks',['npm','run','docs:check'])
  self.record['builds']={name:verify_native(self.snapshot/'.local/native'/name) for name in ('control-api','lab')};verify_site(self.snapshot/'dist')
  if {name:hashlib.sha256((self.snapshot/name).read_bytes()).hexdigest() for name in self.inventory}!=self.inventory:raise RuntimeError('Customer qualification source changed.')
  self.record.update(sourceInventoryUnchanged=True,passed=True,completeQualification=True,totalTests=self.record['createTests']+self.record['restartTests']+self.record['unitTests'])
def main():
 q=CustomerQualification()
 try:q.execute()
 except (Exception,KeyboardInterrupt) as error:q.record['failure']=str(error);print(str(error),file=sys.stderr)
 finally:
  q.cleanup();q.record['finishedAt']=datetime.now(timezone.utc).isoformat();q.save();(ROOT/'.local/qualification/latest-dev032.json').write_text(json.dumps({'result':str((q.output/'result.json').relative_to(ROOT)),'passed':q.record['passed']})+'\n');print('Evidence: '+str((q.output/'result.json').relative_to(ROOT)),flush=True)
 return 0 if q.record['passed'] else 1
if __name__=='__main__':raise SystemExit(main())
