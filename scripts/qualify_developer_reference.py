#!/usr/bin/env python3
"""Qualify current generated customer contracts and executable repository examples."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,subprocess,sys
from build_artifacts import verify_native,verify_site
from qualification_results import test_count,catalog_revision
from developer_reference import load_catalog,SOURCES
ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
 output=ROOT/'.local/dev041';output.mkdir(exist_ok=True)
 priorpath=ROOT/'docs/planning/evidence/dev040-result-webhooks.json';prior=json.loads(priorpath.read_text())
 native={name:verify_native(ROOT/'.local/native'/name) for name in ('control-api','lab')}
 assert native==prior['nativeBuilds'],'Native API/CLI must remain the qualified DEV-040 builds.'
 subprocess.run([sys.executable,'scripts/build.py'],cwd=ROOT,check=True);verify_site(ROOT/'dist');catalog=load_catalog()
 names=sorted(SOURCES|{'scripts/developer_reference.py','scripts/qualify_developer_reference.py','scripts/website_content.py','apps/website/src/bridge.ts','apps/website/public/site.css','tests/test_developer_reference.py','tests/test_client_discovery.py','tests/website_examples_test.py','packages/clients/catalog-provenance.json','packages/clients/operations.json'})
 sources={name:sha(ROOT/name) for name in names};checks=[]
 commands=[('types',['node_modules/.bin/tsc','--noEmit'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],74),('published-examples',[sys.executable,'tests/website_examples_test.py'],1),('catalog',[sys.executable,'tests/catalog_discovery_test.py'],3),('client-generation',[sys.executable,'scripts/generate_clients.py','--check'],None),('publication',[sys.executable,'scripts/check.py','--http'],None),('docs',['npm','exec','--ignore-scripts','--yes','--package=npm@10.8.2','--','npm','run','docs:build'],None),('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
 for name,command,minimum in commands:
  path=output/('qualification-'+name+'.log')
  with path.open('w') as log:result=subprocess.run(command,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,timeout=240)
  if result.returncode:raise RuntimeError('Failed '+str(path.relative_to(ROOT)))
  checks.append({'name':name,'command':command,'tests':test_count(path.read_text(),minimum),'log':str(path.relative_to(ROOT)),'logSha256':sha(path),'exitCode':result.returncode});print(name+' passed',flush=True)
 assert sources=={name:sha(ROOT/name) for name in names},'Qualification sources changed.'
 assert native=={name:verify_native(ROOT/'.local/native'/name) for name in native},'Native builds changed.'
 assert catalog_revision(ROOT)==catalog['revision'],'Native and published catalog revisions disagree.'
 report={'task':'DEV-041','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':sources,'nativeBuilds':native,'siteManifestSha256':sha(ROOT/'dist/site-manifest.json'),'catalogRevision':catalog['revision'],'operations':len(catalog['operations']),'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'historicalCheckpoint':{'path':str(priorpath.relative_to(ROOT)),'sha256':sha(priorpath),'sameNativeBuilds':True},'coverage':['All 37 current operation anchors and exact query/body/response contracts, administrative exclusions and compatibility boundaries are generated from original reviewed control DTOs.','Source/catalog drift and unreviewed provenance paths refuse publication; six generated outputs are checked without silently rewriting drift.','Actual published Python and TypeScript station-list examples use disposable real-account/MFA scopes and the qualified current native API; actual native catalog discovery remains consistent.','Current public routes, assets, fragments, publication boundary, documentation and viewer checks pass. Native transport/result mutations are unchanged and not recounted.'],'limitations':['Focused browser observations are recorded separately; complete screen-reader, actual browser zoom, motion and every-role/state acceptance remain open.','These are incremental current-checkout examples; clean package installation, every operation/client, additional OS, installers and full SCN/AC/release acceptance remain unqualified.','No registry publication, hosted deployment, external destination/provider activation, owner credential access or paid model call occurred.']}
 path=ROOT/'docs/planning/evidence/dev041-developer-reference.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded DEV-041 generated reference checkpoint.',flush=True)
if __name__=='__main__':
 try:main()
 except (RuntimeError,AssertionError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
