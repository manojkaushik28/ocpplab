#!/usr/bin/env python3
"""Qualify native private pipes without accessing an OS credential store."""
import argparse,hashlib,json,subprocess,sys
from pathlib import Path
from datetime import datetime,timezone
from build_artifacts import verify_native
ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-build',action='store_true');args=parser.parse_args()
 sources={name:sha(ROOT/name) for name in ['apps/cli/private_process.ts','tests/cli_private_process_native.ts','scripts/qualify_cli_pipes.py']}
 subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'--noEmit'],cwd=ROOT,check=True)
 if not args.no_build:subprocess.run([sys.executable,'scripts/build_native.py','--source','tests/cli_private_process_native.ts','--output','.local/native/cli-pipes-qualification'],cwd=ROOT,check=True)
 binary=ROOT/'.local/native/cli-pipes-qualification';build=verify_native(binary)
 result=subprocess.run([str(binary)],cwd=ROOT,capture_output=True,text=True,timeout=10)
 if result.returncode:raise RuntimeError('Native pipe qualification failed; no credential store was used.')
 observed=json.loads(result.stdout);expected={'private-stdin-roundtrip','utf8-stream-roundtrip','nonzero-exit-preserved','missing-executable','bounded-timeout','bounded-output'}
 if not observed.get('passed') or {r['name'] for r in observed['results']}!=expected or not all(r['passed'] for r in observed['results']) or observed.get('ownerKeychainAccessed') is not False:raise RuntimeError('Native pipe evidence is incomplete.')
 assert sources=={name:sha(ROOT/name) for name in sources}
 report={'task':'DEV-037','kind':'native-private-pipes-probe@1','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':sources,'nativeBuild':build,'nativeCases':len(expected),'observed':observed,'limitations':['Only bounded native process pipes are qualified. Browser developer authorization, consent, OS keyring roundtrip and credential precedence are not yet implemented or accepted.','The owner login keychain, default keychain/search list and provider credentials were not accessed or modified.','No new production CLI command, grant, provider or model was activated.']}
 path=ROOT/'docs/planning/evidence/dev037-private-pipes.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded six native pipe cases; no credential-store acceptance claimed.')
if __name__=='__main__':
 try:main()
 except (RuntimeError,AssertionError,ValueError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
