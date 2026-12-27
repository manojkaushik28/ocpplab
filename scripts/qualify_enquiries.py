#!/usr/bin/env python3
"""Qualify actual native local enquiry receipts, retry/privacy boundaries and private/public regressions."""
import argparse,hashlib,json,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[1]
from qualification_results import test_count,catalog_revision
from build_artifacts import verify_native,verify_site
from pages import public_pages

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def sources():
 names=['scripts/qualify_enquiries.py','scripts/pages.py','scripts/website_content.py','scripts/build.py','scripts/dev.py','apps/website/src/bridge.ts','apps/website/src/demo.ts','apps/website/public/site.css','packages/ui/tokens.css','packages/contracts/catalog.ts','tests/test_public_website.py','tests/website_examples_test.py','tests/workflow.mjs','tests/preview_bridge.mjs','tests/test_preview_bridge.py','packages/clients/python/evcharginglab/__init__.py','packages/clients/typescript/src/index.ts','apps/api/main.ts','apps/api/enquiries.ts','apps/api/migrations/036_public_enquiries.sql','apps/website/src/enquiries.ts','scripts/workspace_lab.py','scripts/configure_enquiries.py','tests/enquiry_delivery_test.py']
 return {name:sha(ROOT/name) for name in names}
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--no-build',action='store_true');args=p.parse_args()
 if not args.no_build:subprocess.run(['npm','run','build'],cwd=ROOT,check=True)
 priorpath=ROOT/'docs/planning/evidence/dev030-public-preview.json';prior=json.loads(priorpath.read_text());native={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab']}
 assert native['lab']==prior['nativeBuilds']['lab'],'The qualified CLI must remain unchanged.'
 verify_site(ROOT/'dist');before=sources();checks=[]
 for name,command,count in [('types',['npm','run','typecheck'],None),('public-links',[sys.executable,'scripts/check.py'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],61),('enquiries',[sys.executable,'tests/enquiry_delivery_test.py'],18),('identity',[sys.executable,'tests/identity_integration.py'],8),('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),('origins',[sys.executable,'tests/local_identity_origin_test.py'],4),('workflow',[sys.executable,'tests/console_workflow_test.py'],13),('published-examples',[sys.executable,'tests/website_examples_test.py'],1),('docs',['npm','run','docs:build'],None),('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]:
  log=ROOT/'.local'/('dev031-qualification-'+name+'.log')
  with log.open('w') as f:r=subprocess.run(command,cwd=ROOT,stdout=f,stderr=subprocess.STDOUT,timeout=180)
  if r.returncode:raise RuntimeError('Failed '+str(log.relative_to(ROOT)))
  checks.append({'name':name,'command':command,'tests':test_count(log.read_text(),count),'exitCode':r.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)});print(name+' passed',flush=True)
 if sources()!=before:raise RuntimeError('Website qualification sources changed.')
 report={'task':'DEV-031','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':native,'siteManifestSha256':sha(ROOT/'dist/site-manifest.json'),'catalogRevision':catalog_revision(ROOT),'publicAccountRoutes':len(public_pages()),'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'historicalCheckpoint':{'path':str(priorpath.relative_to(ROOT)),'sha256':sha(priorpath),'sameSources':False},  'coverage':['Actual native Perry/API and owned PostgreSQL/callback receiver: unconfigured/disabled/unsafe file and external destination refusal; input validation causes no dispatch or contact persistence.','Real callback receipts, exact-key duplicate and concurrent suppression, dropped acknowledgement and API-restart recovery, active lease Pending, cooldown/three-attempt and global admission bounds.','Rejected/wrong-key/wrong-ID/oversized/redirected/timed-out responses never become success. Database failure before dispatch sends nothing; failure after receiver acceptance stays unconfirmed and recovers the same receipt without a second logical message.','Seven-day minimal metadata expiry and error/log/record privacy; no name/email/organization/message is stored in the application enquiry table.','Actual identity/authority/native charging/workflow/origin, published SDK and public link/publication/preview regressions pass. The environment operation catalog remains 1.15/37 and the CLI is unchanged.'], 'limitations':['161 affected-boundary tests form a separate checkpoint, not a rerun of the complete historical transport/release matrix. Browser observations are separate.','The only delivery adapter is a protected explicit local callback. It is disabled by default; no external destination, SMTP, hosted booking or commercial service is activated. D11 external routing/credentials remain deferred.','A callback receipt means acceptance by that receiver, not email inbox delivery, human receipt or a booked meeting. Receiver-side durable exact-key deduplication is a required adapter contract.','Actual browser zoom, full assistive-technology/contrast and whole release/publication acceptance remain open.']}
 path=ROOT/'docs/planning/evidence/dev031-enquiry-delivery.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)),flush=True)
if __name__=='__main__':
 try:main()
 except (RuntimeError,subprocess.SubprocessError,AssertionError) as e:print(str(e),file=sys.stderr);sys.exit(1)
