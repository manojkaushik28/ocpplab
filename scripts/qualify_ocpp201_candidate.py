#!/usr/bin/env python3
"""Qualify candidate inventory and publication exclusions without protocol activation."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,subprocess,sys
from ocpp201_candidate import verify_candidate
from build_artifacts import verify_native,verify_site
from qualification_results import test_count
ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
 output=ROOT/'.local/dev044';output.mkdir(parents=True,exist_ok=True)
 names=['scripts/qualify_ocpp201_candidate.py','scripts/ocpp201_candidate.py','scripts/standards_guard.py','docs/standards/ocpp201-baseline-candidate.json','tests/ocpp201_candidate_test.py']
 sources={name:sha(ROOT/name) for name in names};candidate=verify_candidate(ROOT);native=verify_native(ROOT/'.local/native/control-api');prior=json.loads((ROOT/'docs/planning/evidence/dev043-case-catalog.json').read_text());assert native==prior['nativeBuilds']['control-api']
 subprocess.run([sys.executable,'scripts/build.py'],cwd=ROOT,check=True);verify_site(ROOT/'dist');checks=[]
 commands=[('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],79),('candidate',[sys.executable,'tests/ocpp201_candidate_test.py'],11),('clients',[sys.executable,'scripts/generate_clients.py','--check'],None),('publication',[sys.executable,'scripts/check.py','--http'],None),('docs',['npm','exec','--ignore-scripts','--yes','--package=npm@10.8.2','--','npm','run','docs:build'],None),('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
 for name,command,minimum in commands:
  path=output/('qualification-'+name+'.log')
  with path.open('w') as log:result=subprocess.run(command,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,timeout=180)
  if result.returncode:raise RuntimeError('Failed '+str(path.relative_to(ROOT)))
  checks.append({'name':name,'command':command,'tests':test_count(path.read_text(),minimum),'log':str(path.relative_to(ROOT)),'logSha256':sha(path),'exitCode':result.returncode});print(name+' passed',flush=True)
 assert sources=={name:sha(ROOT/name) for name in names},'Candidate qualification sources changed.'
 assert candidate==verify_candidate(ROOT),'Candidate inventory changed.'
 assert native==verify_native(ROOT/'.local/native/control-api'),'Native API changed.'
 report={'task':'DEV-044','status':'Read-only candidate preparation; baseline selection and complete task acceptance pending','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':sources,'candidate':candidate,'unchangedNativeApi':native,'siteManifestSha256':sha(ROOT/'dist/site-manifest.json'),'checks':checks,'totalTests':sum(x['tests'] or 0 for x in checks),'coverage':['Exact three official archives and sixteen top-level / 142 nested artifact identities, 128 unique draft-06 schemas and sixty-four request/response pairs verified without selecting or loading runtime schemas.','Owned fault tests reject changed archive bytes, changed schema identity, omitted members, unsafe/duplicate/symlink paths, size overflow, changed standalone comparisons and broadened usage.','Renamed, reformatted, embedded or repacked candidate schema/PDF originals are rejected from publication; original product examples and hash/identity metadata remain allowed.','Current 1.6 publication/artifact/source/unit/HTTP/viewer boundaries still pass; native API is unchanged from qualified DEV-043.'],'limitations':['No OCPP 2.0.1 baseline selected, validator loaded, adapter executed or supported capability advertised.','Complete per-action behavior/errata clause-to-fixture mapping and owner exact-baseline decision under D02 remain required before DEV-045.','Only five initial action pairs are proposed. Inventorying sixty-four schema pairs is not implementation or normative/certification coverage.','The publication guard checks known originals, names, schema markers and bounded archives; arbitrary transformed derivatives still require code review.','Local notice inspection is not redistribution permission; official schemas/documents and derived normative assets remain excluded.']}
 fresh=output/'fresh-fetch-result.json'
 if fresh.is_file():
  observed=json.loads(fresh.read_text());assert observed['candidateSha256']==candidate['candidateSha256'] and observed['freshOfficialDownload'] and observed['disposableCacheRemovedAfterVerification'];report['freshOfficialDownloadDrill']={'summary':observed,'log':'.local/dev044/fresh-fetch.log','logSha256':sha(output/'fresh-fetch.log')}
 (ROOT/'docs/planning/evidence/dev044-candidate-preparation.json').write_text(json.dumps(report,indent=2)+'\n');print('Recorded read-only DEV-044 candidate checkpoint; protocol remains unavailable.',flush=True)
if __name__=='__main__':
 try:main()
 except (ValueError,RuntimeError,AssertionError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
