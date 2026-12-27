#!/usr/bin/env python3
"""Reproduce DEV-010 capacity, mixed-admission and recovery qualification."""
import argparse
from datetime import datetime,timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import qualify_targets
from build_artifacts import verify_native
from qualification_results import test_count
ROOT=Path(__file__).resolve().parents[1]
sha=qualify_targets.sha
def sources():
    result=qualify_targets.sources()
    for name in ['scripts/qualify_capacity.py','tests/capacity_reservations_test.py','tests/capacity_identity_test.py','apps/console/operations.ts']:
        result[name]=sha(ROOT/name)
    return result
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-build',action='store_true');args=parser.parse_args()
    if not args.no_build:
        for command in [['npm','run','api:build'],['npm','run','cli:build'],[sys.executable,'scripts/build_native.py','--source','apps/api/ocpp-qualification.ts','--output','.local/native/ocpp-qualification'],['npm','run','build'],['npm','run','clients:generate'],['npm','run','clients:build']]:subprocess.run(command,cwd=ROOT,check=True)
    builds={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab','ocpp-qualification']}
    before=sources();checks=[]
    steps=[('types',['npm','run','typecheck'],None),('capacity',[sys.executable,'tests/capacity_reservations_test.py'],7),('mixed-admission',[sys.executable,'tests/capacity_identity_test.py'],1),
      ('targets',[sys.executable,'tests/targets_policy_test.py'],6),('upgrade',[sys.executable,'tests/authority_upgrade_test.py'],2),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),('assistant',[sys.executable,'tests/assistant_api_test.py'],7),
      ('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],36),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev010-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Capacity qualification inputs changed during execution.')
    report={'task':'DEV-010','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'migration':'024_workload_reservations.sql',
      'coverage':['Two actual native API/runner processes race twelve admissions without exceeding two executing reservations.','Concurrent retry preserves one logical run and one station reservation.',
        'Queued cancellation/retry and two-minute queue expiry release exactly once.','Full synthetic unknown-owner online occupancy rejects a new transport before any frame; reconciliation restores capacity.',
        'Actual SIGKILL of both owned runner processes leaves a blocked uncertain run and bounded online quarantine; restart/reconciliation releases it.',
        'Lost online reservation denies subsequent normal MeterValues while allowing run-owned StopTransaction cleanup.','Observed operational reservation durations and peaks remain after successful runs.',
        'Actual verified-MFA Keycloak API and service-scheduled ticks share one workspace ledger and two-run cap.','Native target, role, client, event, database, ADK, source and viewer regressions remain passing.'],
      'limitations':['Current supported local macOS ARM64 native runtime and owned PostgreSQL/Keycloak only.','Ten-online exhaustion uses explicitly synthetic unknown-owner reservations; no claim of ten observed charger connections or physical interoperability.',
        'Only owned disposable API/database processes are killed. The application cluster is never faulted.','Operational reserved time includes conservative unknown ownership; it is not continuous charger uptime or commercial billing.',
        'Local migration requires no active application work. Historical data is marked Legacy rather than inventing missing transport facts.','The capacity health panel still requires interactive keyboard/mobile/zoom review; DEV-010 remains Partial.',
        'SCN/AC/DX whole-release acceptance, commercial policies, external providers and deployment remain separate.']}
    path=ROOT/'docs/planning/evidence/dev010-capacity-reservations.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
