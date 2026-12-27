#!/usr/bin/env python3
"""Qualify DEV-028 reviewed repeat inputs, account/return context and explicit loopback identity namespaces."""
import argparse,json,subprocess,sys,hashlib
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[1]
from qualification_results import test_count,catalog_revision
from build_artifacts import verify_native,verify_site
import qualify_playground

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def sources():
 result=qualify_playground.sources()
 for name in ['scripts/qualify_console_workflow.py','tests/console_workflow_test.py','tests/local_identity_origin_test.py','packages/contracts/console_workflow.ts','apps/console/onboarding.ts','apps/console/auth.ts','apps/console/runs.ts','apps/console/client.ts','apps/api/auth.ts','apps/api/main.ts','scripts/dev.py','scripts/build.py','.env.example']:result[name]=sha(ROOT/name)
 return result

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--no-build',action='store_true');args=p.parse_args()
 if not args.no_build:
  for command in [['npm','run','api:build'],['npm','run','build']]:subprocess.run(command,cwd=ROOT,check=True)
 previous=ROOT/'docs/planning/evidence/dev027-offline-playground.json';prior=json.loads(previous.read_text());builds={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab']};assert builds['lab']==prior['nativeBuilds']['lab'];verify_site(ROOT/'dist');before=sources();checks=[]
 for name,command,count in [('types',['npm','run','typecheck'],None),('workflow',[sys.executable,'tests/console_workflow_test.py'],13),('origins',[sys.executable,'tests/local_identity_origin_test.py'],4),('identity',[sys.executable,'tests/identity_integration.py'],8),('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],45),('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]:
  log=ROOT/'.local'/('dev028-qualification-'+name+'.log')
  with log.open('w') as stream:r=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=180)
  if r.returncode:raise RuntimeError('Failed '+str(log.relative_to(ROOT)))
  n=test_count(log.read_text(),count);checks.append({'name':name,'command':command,'tests':n,'exitCode':r.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)});print(name+' passed',flush=True)
 if sources()!=before:raise RuntimeError('Console workflow qualification inputs changed.')
 report={'task':'DEV-028','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'siteManifestSha256':sha(ROOT/'dist/site-manifest.json'),'catalogRevision':catalog_revision(ROOT),'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'historicalCheckpoint':{'path':str(previous.relative_to(ROOT)),'sha256':sha(previous),'tests':prior['totalTests'],'sameSources':False},'coverage':['Shipped browser policy derives default, named-case, numeric-override and no-case preparation from actual native admitted snapshots; explicit new admissions retain their inputs and use a new run/connection epoch.','Archived/changed-model/legacy/redacted/active sources refuse inference or substitution. A source station beyond the first fifty configurations is fetched explicitly. Evidence expiry never recreates old captures.','Viewer/current-revoked/foreign access and original API query validation remain enforced. Preparation query parameters are separated from a real opaque native list cursor.','Safe local sign-in return contexts retain implemented route/query/frame state while refusing external/protocol-relative/unknown/duplicate/control-character/excessive values. Account draft keys differ by authenticated principal.','Native startup accepts only localhost or 127.0.0.1 identity hosts and a bounded explicitly configured loopback preview namespace. External hosts and credential/path/fragment/non-HTTP origins fail through the intended guard.','The actual preview host guard allows only its configured unique namespace in addition to ordinary loopback hosts; another namespace is refused.','Existing real local Keycloak/OIDC/MFA/account-authority lifecycle and native API/charging/retention behavior are rechecked. Automatic retention uses its own fresh guarded fixture.'],'limitations':['124 affected-boundary tests are a separate checkpoint, not cumulative with the historical 130 or 368/266 evidence and not a rerun of the complete native transport matrix.','The isolated real-account browser evidence is separate and identifies which email/MFA/onboarding/station/result/repeat/recovery cases actually ran. Preprovisioning a test password/authenticator is not browser signup/password enrollment coverage.','Actual 200-percent browser zoom and full contrast/reduced-motion/screen-reader/whole release acceptance remain open where unexecuted.','No owner configuration, account cookies, external provider, physical device or deployment is used for the isolated browser fixture. Google/GitHub/external SMTP/model activation remains separate.']}
 path=ROOT/'docs/planning/evidence/dev028-console-workflow.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)),flush=True)
if __name__=='__main__':
 try:main()
 except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
