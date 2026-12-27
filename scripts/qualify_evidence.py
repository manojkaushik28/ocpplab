#!/usr/bin/env python3
"""Reproduce bounded DEV-012 native evidence privacy and regression qualification."""
import argparse
from datetime import datetime,timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import qualify_jobs
from build_artifacts import verify_native
from qualification_results import test_count
ROOT=Path(__file__).resolve().parents[1]
sha=qualify_jobs.sha
def sources():
    result=qualify_jobs.sources()
    for name in ['scripts/qualify_evidence.py','scripts/local_db.py','tests/evidence_redaction_test.py','tests/evidence_peer.mjs','apps/console/runs.ts']:result[name]=sha(ROOT/name)
    return result
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-build',action='store_true');args=parser.parse_args()
    if not args.no_build:
        commands=[['npm','run','api:build'],['npm','run','cli:build']]
        commands += [[sys.executable,'scripts/build_native.py','--source','apps/api/'+name+'.ts','--output','.local/native/'+name] for name in ['ocpp-qualification','job-qualification','redaction-qualification']]
        commands += [['npm','run','build'],['npm','run','clients:generate'],['npm','run','clients:build']]
        for command in commands:subprocess.run(command,cwd=ROOT,check=True)
    builds={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab','ocpp-qualification','job-qualification','redaction-qualification']}
    before=sources();checks=[]
    steps=[('types',['npm','run','typecheck'],None),('privacy',[sys.executable,'tests/evidence_redaction_test.py'],9),('jobs',[sys.executable,'tests/job_recovery_test.py'],11),
      ('capacity',[sys.executable,'tests/capacity_reservations_test.py'],7),('mixed-admission',[sys.executable,'tests/capacity_identity_test.py'],1),
      ('targets',[sys.executable,'tests/targets_policy_test.py'],6),('upgrade',[sys.executable,'tests/authority_upgrade_test.py'],2),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),('assistant',[sys.executable,'tests/assistant_api_test.py'],7),
      ('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],36),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev012-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Evidence qualification inputs changed during execution.')
    report={'task':'DEV-012','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'migration':'026_evidence_redaction.sql',
      'coverage':['Original native wire payload and schema verdict remain unchanged while run-scoped aliases are stored before persistence.',
        'Nested private fields, echoed values, opaque CALLERROR material, invalid payloads, unknown actions and unsafe control-error property paths are scrubbed or omitted.',
        'Malformed and binary traffic produce metadata-only blocking gaps. Duplicate replies produce informational diagnostics. Missing/failed captures cannot pass the integrity gate.',
        'Native redaction capacity fails closed, retains the original schema verdict, and reserves bounded cleanup capacity.',
        'Scoped API/trace/JSON/JUnit/native CLI/database/event/audit/log surfaces contain no fixture sentinels; protected exports retain entitlement checks.',
        'Legacy evidence upgrade preserves original verdict/time and creates a private 0600 rollback dump verified by actual restoration in an owned database.',
        'Assistant broker and persisted question data exclude credential, URL-password and email sentinels; all prior job/identity/capacity/storage/client regressions.'],
      'limitations':['Qualified on the pinned local macOS ARM64/native Perry/PostgreSQL stack and owned loopback peers only.',
        'This is a bounded evidence policy, not universal semantic detection of arbitrary unknown private free text. Opaque protocol errors and invalid bodies are omitted.',
        'Alias dictionaries are volatile and scoped to a run. The system cannot reconstruct values or statuses discarded by older policies; legacy captures identify their scrub revision.',
        'The protected rollback dump intentionally preserves pre-migration data for local recovery and must be treated as private. Its retention policy is tracked by DEV-013.',
        'Canonical identity/configuration data is separately protected and is not an operating-evidence export.',
        'An outbound capture records intent. No absent request, response or successful terminal outcome is reconstructed.',
        'No full SCN/AC/DX release acceptance or unrelated interactive UI qualification is implied.']}
    path=ROOT/'docs/planning/evidence/dev012-evidence-redaction.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
