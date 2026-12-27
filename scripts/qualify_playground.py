#!/usr/bin/env python3
"""Qualify the DEV-027 affected offline/API/client/browser-source boundaries; retain DEV-026 as historical full regression evidence."""
import argparse,json,subprocess,sys,hashlib
from pathlib import Path
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[1]
from qualification_results import test_count,catalog_revision
from build_artifacts import verify_native,verify_site
import qualify_artifacts

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def sources():
 result=qualify_artifacts.sources()
 for name in ['scripts/qualify_playground.py','tests/offline_playground_test.py','apps/console/playground.ts','apps/api/offline_forms.ts','apps/api/ocpp16.ts','apps/api/main.ts','scripts/build.py']:result[name]=sha(ROOT/name)
 return result

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-build',action='store_true');args=parser.parse_args()
 if not args.no_build:
  for cmd in [['npm','run','api:build'],['npm','run','cli:build'],['npm','run','build']]:subprocess.run(cmd,cwd=ROOT,check=True)
 base=json.loads((ROOT/'docs/planning/evidence/dev026-report-manifests.json').read_text());assert base['totalTests']==368
 builds={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab']};site=verify_site(ROOT/'dist');before=sources();checks=[]
 for name,cmd,count in [('types',['npm','run','typecheck'],None),('offline',[sys.executable,'tests/offline_playground_test.py'],19),('results',[sys.executable,'tests/result_consistency_test.py'],20),('contracts',[sys.executable,'tests/control_contracts_test.py'],5),('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],45),('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]:
  log=ROOT/'.local'/('dev027-qualification-'+name+'.log')
  with log.open('w') as stream:r=subprocess.run(cmd,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=180)
  if r.returncode:raise RuntimeError('Failed '+str(log.relative_to(ROOT)))
  n=test_count(log.read_text(),count);checks.append({'name':name,'command':cmd,'tests':n,'exitCode':r.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)});print(name+' passed',flush=True)
 if sources()!=before:raise RuntimeError('Offline qualification inputs changed.')
 report={'task':'DEV-027','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'siteManifestSha256':sha(ROOT/'dist/site-manifest.json'),'catalogRevision':catalog_revision(ROOT),'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'formPolicy':'local-offline-form@1','examplePolicy':'local-synthetic-example@1','offlineRequestActions':28,'examplePositiveSubcases':28,'requiredMissingSubcases':41,'executionActionSubset':7,'historicalFullCheckpoint':{'path':'docs/planning/evidence/dev026-report-manifests.json','sha256':sha(ROOT/'docs/planning/evidence/dev026-report-manifests.json'),'tests':base['totalTests'],'sameSources':False},'coverage':['All 28 original generated examples and 41 missing-required-field subcases use the actual pinned native validator, not a Node provider or substituted normative schema.','Private field metadata excludes raw normative bodies/titles/descriptions. Schema references are checksum-bound and original cache files remain unchanged.','Nested missing/type/enum/format paths, unknown-name/value confidentiality, bounded diagnostics and malformed/unsupported/deep/oversize envelopes are exercised.','A valid roughly sixty-kilobyte frame is accepted through a bounded operation-specific HTTP overhead allowance; other control bodies keep their existing limit.','Read-only validation leaves workspace station/run/frame/comparison/event/audit counts unchanged and does not fetch a payload URL in an owned canary. No send operation exists.','Viewer/foreign/current-revoked access and real local Keycloak-issued narrowed service-operation authority are exercised; a newly added read operation is not inferred from an older saved allowlist.','Actual native CLI discovery and current generated OpenAPI/client/catalog parity, result/report consistency and existing API/charging behavior are checked.'],'limitations':['130 affected-boundary engineering tests are a separate checkpoint; they are not added to the historical 368 or described as a rerun of the full DEV-026/native transport matrix.','Browser save/import/form/error/recovery evidence is recorded separately; actual 200-percent zoom and complete rendered/release accessibility/SCN-23/AC-23 acceptance remain open.','Offline schema availability for 28 requests does not enable behavior outside the seven-action internal execution subset, a Send action, external targets or physical chargers.','Synthetic examples are user-authored reusable input, not captured/redacted evidence. No draft server persistence, public schema redistribution or provider activation is introduced.']}
 path=ROOT/'docs/planning/evidence/dev027-offline-playground.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)),flush=True)
if __name__=='__main__':
 try:main()
 except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
