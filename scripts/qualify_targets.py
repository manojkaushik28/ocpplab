#!/usr/bin/env python3
"""Qualify DEV-009 native target admission, transport and client boundaries."""
import argparse
from datetime import datetime,timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from build_artifacts import verify_native
from qualification_results import test_count,catalog_revision
ROOT=Path(__file__).resolve().parents[1]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def sources():
    names=['scripts/qualification_results.py','scripts/qualify_targets.py','scripts/workspace_lab.py','scripts/build_native.py','scripts/generate_clients.py',
      'tests/targets_policy_test.py','tests/authority_upgrade_test.py','tests/native_api_test.py','tests/identity_integration.py',
      'tests/identity_lifecycle_test.py','tests/control_contracts_test.py','tests/workspace_isolation_test.py','tests/workspace_lifecycle_test.py',
      'tests/assistant_api_test.py','apps/console/client.ts','package.json','package-lock.json']
    names += [str(p.relative_to(ROOT)) for d in ['apps/api','packages/contracts','packages/clients'] for p in (ROOT/d).rglob('*') if p.suffix in ('.ts','.sql','.json','.py') and '__pycache__' not in str(p)]
    return {n:sha(ROOT/n) for n in sorted(set(names))}
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-build',action='store_true');args=parser.parse_args()
    if not args.no_build:
        for command in [['npm','run','api:build'],['npm','run','cli:build'],[sys.executable,'scripts/build_native.py','--source','apps/api/ocpp-qualification.ts','--output','.local/native/ocpp-qualification'],['npm','run','build'],['npm','run','clients:generate'],['npm','run','clients:build']]:
            subprocess.run(command,cwd=ROOT,check=True)
    builds={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab','ocpp-qualification']}
    before=sources();checks=[]
    steps=[('types',['npm','run','typecheck'],None),('targets',[sys.executable,'tests/targets_policy_test.py'],6),
      ('upgrade',[sys.executable,'tests/authority_upgrade_test.py'],2),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),('assistant',[sys.executable,'tests/assistant_api_test.py'],7),
      ('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],36),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev009-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Source changed during target qualification.')
    report={'task':'DEV-009','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),
      'catalogRevision':catalog_revision(ROOT),'releasedOperations':len(json.loads((ROOT/'packages/clients/parity.json').read_text())),
      'coverage':['Scoped immutable internal definitions and target detail/list contract.','Unsupported runtime/protocol/endpoint fields fail before station admission; native CLI uses the same guards.',
        'Queued station target substitution cannot alter the captured revision and sends zero frames.','Active policy corruption stops normal dispatch; only owned transaction cleanup remains possible.',
        'Actual native WebSocket handshake rejects HTTP 302 and never contacts its redirect destination.','Existing native API, real identity/service grants, schedules, ADK, storage, client/OpenAPI and viewer regressions.'],
      'limitations':['Local owned-loopback internal targets only; no external target enrollment, TLS, physical charger or full OCPP conformance qualification.',
        'Policy corruption and migration fixtures use isolated owned databases; no application database fault was injected.',
        'Older queued jobs without a sealed target fail closed; submit fresh work after reviewing current configuration.',
        'The new read-only targets.get operation is available only to newly issued grants that explicitly contain it; existing grants remain frozen.',
        'Target-choice interactive keyboard/mobile/zoom review remains open. DEV-009 stays Partial; full SCN/AC/DX acceptance remains separate.']}
    path=ROOT/'docs/planning/evidence/dev009-internal-targets.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
