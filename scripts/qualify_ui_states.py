#!/usr/bin/env python3
"""Record affected UI regressions separately from manual rendered observations."""
import hashlib,json,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
from qualification_results import test_count,catalog_revision
from build_artifacts import verify_native,verify_site
ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
 native={name:verify_native(ROOT/'.local/native'/name) for name in ('control-api','lab')}
 prior=ROOT/'docs/planning/evidence/dev031-enquiry-delivery.json'
 assert native==json.loads(prior.read_text())['nativeBuilds'],'Native artifacts changed since enquiry qualification.'
 verify_site(ROOT/'dist')
 subprocess.run([sys.executable,'scripts/specs.py'],cwd=ROOT,check=True)
 subprocess.run([sys.executable,'scripts/plan.py'],cwd=ROOT,check=True)
 subprocess.run([sys.executable,'docs/_viewer/build.py'],cwd=ROOT,check=True)
 names=['packages/ui/form_submission.ts','packages/ui/tokens.css','apps/console/client.ts','apps/console/loading_watchdog.ts','apps/website/src/enquiries.ts','apps/website/public/site.css','scripts/pages.py','scripts/build.py','scripts/workspace_lab.py','tests/test_ui_contrast.py','tests/test_public_website.py','scripts/qualify_ui_states.py']
 sources={name:sha(ROOT/name) for name in names};checks=[]
 for name,command,minimum in [('types',['node_modules/.bin/tsc','--noEmit'],None),('public-links',[sys.executable,'scripts/check.py'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],61),('workflow',[sys.executable,'tests/console_workflow_test.py'],13),('enquiries',[sys.executable,'tests/enquiry_delivery_test.py'],18),('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]:
  log=ROOT/'.local'/('dev033-qualification-'+name+'.log')
  with log.open('w') as f:result=subprocess.run(command,cwd=ROOT,stdout=f,stderr=subprocess.STDOUT,timeout=240)
  if result.returncode:raise RuntimeError('Failed '+str(log.relative_to(ROOT)))
  checks.append({'name':name,'command':command,'tests':test_count(log.read_text(),minimum),'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)});print(name+' passed',flush=True)
 assert sources=={name:sha(ROOT/name) for name in names},'Affected source changed during checks.'
 report={'task':'DEV-033','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':sources,'nativeBuilds':native,'siteManifestSha256':sha(ROOT/'dist/site-manifest.json'),'catalogRevision':catalog_revision(ROOT),'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'historicalNativeCheckpoint':{'path':str(prior.relative_to(ROOT)),'sha256':sha(prior)},'coverage':['61 unit tests include original generated HTTP publication/preview boundaries and four shared-token contrast calculations. Seven inherited duplicate HTTP executions were removed; historical totals are unchanged.','13 real native console workflow and 18 native enquiry tests cover scoped real data, uncertainty, same-key recovery and receiver/privacy boundaries.','11 documentation viewer tests remain distinct from actual browser review. Rendered observations and incomplete rows are recorded separately.'],'limitations':['This is an affected checkpoint, not complete WCAG or release acceptance.','Actual 200-percent browser zoom, assistive technology, browser motion preferences, account enrollment and remaining state/role interactions stay open.','No external enquiry provider, identity provider, model or deployment is activated.']}
 path=ROOT/'docs/planning/evidence/dev033-ui-states.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)),flush=True)
if __name__=='__main__':
 try:main()
 except (RuntimeError,AssertionError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
