#!/usr/bin/env python3
"""Qualify isolated compiled preview, shipped preference/failure bridge and unaffected public/client boundaries."""
import argparse,hashlib,json,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[1]
from qualification_results import test_count,catalog_revision
from build_artifacts import verify_native,verify_site
from pages import public_pages

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def sources():
 names=['scripts/qualify_public_preview.py','scripts/pages.py','scripts/website_content.py','scripts/build.py','scripts/dev.py','apps/website/src/bridge.ts','apps/website/src/demo.ts','apps/website/public/site.css','packages/ui/tokens.css','packages/contracts/catalog.ts','tests/test_public_website.py','tests/website_examples_test.py','tests/workflow.mjs','tests/preview_bridge.mjs','tests/test_preview_bridge.py','packages/clients/python/evcharginglab/__init__.py','packages/clients/typescript/src/index.ts']
 return {name:sha(ROOT/name) for name in names}
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--no-build',action='store_true');args=p.parse_args()
 if not args.no_build:subprocess.run(['npm','run','build'],cwd=ROOT,check=True)
 priorpath=ROOT/'docs/planning/evidence/dev029-public-website.json';prior=json.loads(priorpath.read_text());native={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab']}
 assert native==prior['nativeBuilds'],'Native binaries must remain the qualified unchanged API and CLI.'
 verify_site(ROOT/'dist');before=sources();checks=[]
 for name,command,count in [('types',['npm','run','typecheck'],None),('public-links',[sys.executable,'scripts/check.py'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],61),('published-examples',[sys.executable,'tests/website_examples_test.py'],1),('docs',['npm','run','docs:build'],None),('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]:
  log=ROOT/'.local'/('dev030-qualification-'+name+'.log')
  with log.open('w') as f:r=subprocess.run(command,cwd=ROOT,stdout=f,stderr=subprocess.STDOUT,timeout=180)
  if r.returncode:raise RuntimeError('Failed '+str(log.relative_to(ROOT)))
  checks.append({'name':name,'command':command,'tests':test_count(log.read_text(),count),'exitCode':r.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)});print(name+' passed',flush=True)
 if sources()!=before:raise RuntimeError('Website qualification sources changed.')
 report={'task':'DEV-030','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':native,'siteManifestSha256':sha(ROOT/'dist/site-manifest.json'),'catalogRevision':catalog_revision(ROOT),'publicAccountRoutes':len(public_pages()),'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'historicalCheckpoint':{'path':str(priorpath.relative_to(ROOT)),'sha256':sha(priorpath),'sameSources':False}, 'coverage':['Actual Perry-compiled WASM exercises reduced-motion completed entry, playback, pause, completion, reset, direct stage bounds and repeated failure toggles with network/WebSocket/HTTP constructors denied.','The shipped ESM DOM bridge executes nine controlled host checks: reduced-motion/manual controls, timeout/late recovery, immediate missing-engine failure, preference/visibility priority pause, failure/report/reset agreement, dialog/trigger focus, bounded action queue and clipboard success/rejection. These are controlled-host cases, not real browser preference or assistive-technology coverage.','Generated no-JavaScript preview controls begin disabled and findings Pending, with an independent static report path. Actual HTTP publication/link/anchor and real-credential published SDK regressions remain exercised.','Real isolated browser observations and local request-log boundary evidence are recorded separately. Native API and CLI binaries remain unchanged.'], 'limitations':['74 affected tests are a separate checkpoint; the nine controlled bridge cases are inside one unittest and are not separately inflated into the total.','Actual browser reduced-motion preference, complete cross-origin browser network instrumentation, assistive-technology/contrast/200-percent zoom and whole release/publication acceptance remain open.','Local request logs establish the observed same-origin paths only. The denied-transport execution host and import boundary supplement rather than replace full browser network inspection.','No external target, identity provider, hosted deployment or model activation occurred.']}
 path=ROOT/'docs/planning/evidence/dev030-public-preview.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)),flush=True)
if __name__=='__main__':
 try:main()
 except (RuntimeError,subprocess.SubprocessError,AssertionError) as e:print(str(e),file=sys.stderr);sys.exit(1)
