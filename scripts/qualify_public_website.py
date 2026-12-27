#!/usr/bin/env python3
"""Qualify actual public routes, local capability claims and published real-identity SDK examples."""
import argparse,hashlib,json,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[1]
from qualification_results import test_count,catalog_revision
from build_artifacts import verify_native,verify_site
from pages import public_pages

def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def sources():
 names=['scripts/qualify_public_website.py','scripts/pages.py','scripts/website_content.py','scripts/build.py','scripts/dev.py','apps/website/src/bridge.ts','apps/website/src/demo.ts','apps/website/public/site.css','packages/ui/tokens.css','packages/contracts/catalog.ts','tests/test_public_website.py','tests/website_examples_test.py','packages/clients/python/evcharginglab/__init__.py','packages/clients/typescript/src/index.ts']
 return {name:sha(ROOT/name) for name in names}
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--no-build',action='store_true');args=p.parse_args()
 if not args.no_build:subprocess.run(['npm','run','build'],cwd=ROOT,check=True)
 priorpath=ROOT/'docs/planning/evidence/dev028-console-workflow.json';prior=json.loads(priorpath.read_text());native={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab']}
 assert native==prior['nativeBuilds'],'Native binaries must remain the qualified DEV-028 API and CLI.'
 verify_site(ROOT/'dist');before=sources();checks=[]
 for name,command,count in [('types',['npm','run','typecheck'],None),('public-links',[sys.executable,'scripts/check.py'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],60),('published-examples',[sys.executable,'tests/website_examples_test.py'],1),('docs',['npm','run','docs:build'],None),('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]:
  log=ROOT/'.local'/('dev029-qualification-'+name+'.log')
  with log.open('w') as f:r=subprocess.run(command,cwd=ROOT,stdout=f,stderr=subprocess.STDOUT,timeout=180)
  if r.returncode:raise RuntimeError('Failed '+str(log.relative_to(ROOT)))
  checks.append({'name':name,'command':command,'tests':test_count(log.read_text(),count),'exitCode':r.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)});print(name+' passed',flush=True)
 if sources()!=before:raise RuntimeError('Website qualification sources changed.')
 report={'task':'DEV-029','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':native,'siteManifestSha256':sha(ROOT/'dist/site-manifest.json'),'catalogRevision':catalog_revision(ROOT),'publicAccountRoutes':len(public_pages()),'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'historicalCheckpoint':{'path':str(priorpath.relative_to(ROOT)),'sha256':sha(priorpath),'sameSources':False},'coverage':['Actual HTTP crawl of all 31 public/account routes, every generated customer link/fragment, unique heading IDs and meaningful metadata; negative repository/normative/API/module publication probes remain in the 60 unit tests.','Six current-product guides, four developer-tool guides, first-run/API/troubleshooting/changelog pages distinguish actual local functionality, synthetic samples and unfinished distribution/providers/protocols.','The exact published Python and compiled TypeScript station-list examples run with a real Keycloak MFA account, newly created tenant/station and native read-only machine grant. Only disposable API origin and checkout module import location are substituted. Native API confirms 37 catalog operations, 28 offline forms and seven execution actions; the read credential cannot create a station.','Private authentication/API/CLI binaries are unchanged from DEV-028; native run/transport scenarios are not rerun or cumulatively recounted here.'],'limitations':['Browser observations are recorded separately. Full screen-reader/contrast/200-percent zoom and complete release acceptance remain unexecuted.','No hosted deployment, public indexing/domain, booking/delivery, commercial rates, approved security/legal publication or external provider activation is performed.','Repository package installation/distribution across all runtimes remains unfinished; examples are exercised from the current built checkout.']}
 path=ROOT/'docs/planning/evidence/dev029-public-website.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)),flush=True)
if __name__=='__main__':
 try:main()
 except (RuntimeError,subprocess.SubprocessError,AssertionError) as e:print(str(e),file=sys.stderr);sys.exit(1)
