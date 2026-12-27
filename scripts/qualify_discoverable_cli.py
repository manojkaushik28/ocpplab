#!/usr/bin/env python3
"""Qualify current-host native CLI inputs, presentation and unchanged authority."""
from pathlib import Path
from datetime import datetime,timezone
import argparse,hashlib,json,platform,subprocess,sys
from build_artifacts import verify_native,verify_site
from qualification_results import test_count
ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-native-build',action='store_true');args=parser.parse_args();output=ROOT/'.local/dev038';output.mkdir(exist_ok=True)
 if not args.no_native_build:subprocess.run([sys.executable,'scripts/build_native.py','--source','apps/cli/main.ts','--output','.local/native/lab'],cwd=ROOT,check=True)
 subprocess.run([sys.executable,'scripts/build.py'],cwd=ROOT,check=True)
 paths=[*sorted((ROOT/'apps/cli').glob('*.ts')),*(ROOT/name for name in ['packages/contracts/catalog.ts','packages/contracts/local.ts','packages/contracts/runs.ts','packages/contracts/results.ts','packages/contracts/operation_schemas.ts','tests/cli_contract_test.py','scripts/qualify_discoverable_cli.py','scripts/website_content.py'])];sources={str(p.relative_to(ROOT)):sha(p) for p in paths};native={name:verify_native(ROOT/'.local/native'/name) for name in ('control-api','lab')};verify_site(ROOT/'dist');checks=[]
 commands=[('types',['node_modules/.bin/tsc','--noEmit'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],70),('native-cli',[sys.executable,'tests/cli_contract_test.py'],12),('developer-login',[sys.executable,'tests/developer_authorization_test.py'],12),('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py'],30),('catalog',[sys.executable,'tests/catalog_discovery_test.py'],3),('client-generation',[sys.executable,'scripts/generate_clients.py','--check'],None),('publication',[sys.executable,'scripts/check.py'],None),('docs',['npm','run','docs:build'],None),('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
 for name,command,minimum in commands:
  path=output/('qualification-'+name+'.log')
  with path.open('w') as log:result=subprocess.run(command,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,timeout=240)
  if result.returncode:raise RuntimeError('Failed '+str(path.relative_to(ROOT)))
  checks.append({'name':name,'command':command,'tests':test_count(path.read_text(),minimum),'log':str(path.relative_to(ROOT)),'logSha256':sha(path),'exitCode':result.returncode});print(name+' passed',flush=True)
 assert sources=={str(p.relative_to(ROOT)):sha(p) for p in paths},'Qualification sources changed.'
 assert native=={name:verify_native(ROOT/'.local/native'/name) for name in native},'Qualification native builds changed.'
 report={'task':'DEV-038','qualifiedAt':datetime.now(timezone.utc).isoformat(),'host':{'os':platform.system(),'architecture':platform.machine()},'sources':sources,'nativeBuilds':native,'siteManifestSha256':sha(ROOT/'dist/site-manifest.json'),'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'coverage':['Exact JSON catalog and human/command help require no credentials; unsupported/duplicate discovery flags fail.','Actual native bounded UTF-8 stdin/file, five-second EOF timeout, symlink/FIFO/device/oversize refusal and generic input validation precede keyring/authentication dispatch. Original keys survive alias/file/stdin replay and conflict safely.','Human/JSON scoped reads and actual passing, failed, missing-capture and queued-timeout runs preserve 0/1/2 exits. A timeout leaves the run queued; cancel remains explicit. JUnit stays XML.','Human summary tables/qualification preserve result distinctions and neutralize terminal control characters; known credential patterns/fields are redacted. Explicit CI/default JSON/keyring/native login regressions remain exercised.'],'limitations':['Only this local macOS architecture is offered for source-built native use; Linux/Windows/installers/signing/download and named client compatibility remain unqualified under D12.','Full every-operation/every-client DX matrix, whole release and accessibility acceptance remain open.','No owner keychain, external provider credentials, physical target, model activation, package publication or deployment was changed.']}
 (ROOT/'docs/planning/evidence/dev038-discoverable-cli.json').write_text(json.dumps(report,indent=2)+'\n');print('Recorded DEV-038 current-host CLI checkpoint.',flush=True)
if __name__=='__main__':
 try:main()
 except (RuntimeError,AssertionError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
