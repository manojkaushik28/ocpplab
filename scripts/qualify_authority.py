#!/usr/bin/env python3
"""Reproduce local DEV-008 authority lifecycle and cross-path regressions.

Integration groups run sequentially: human dispatch authority is intentionally
process-local, so independent runners must not compete on the shared test DB.
"""
from datetime import datetime,timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from qualification_results import test_count
from build_artifacts import verify_native

ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def sources():
    names=['scripts/qualification_results.py','package.json','package-lock.json','scripts/qualify_authority.py','scripts/identity.py','scripts/build_native.py','scripts/local_db.py',
           'tests/identity_lifecycle_test.py','tests/identity_integration.py','tests/assistant_api_test.py','tests/native_api_test.py',
           'tests/control_contracts_test.py','tests/workspace_lifecycle_test.py','tests/workspace_isolation_test.py','scripts/workspace_lab.py',
           'apps/console/team.ts']
    names += [str(p.relative_to(ROOT)) for directory in ['apps/api','packages/contracts'] for p in (ROOT/directory).rglob('*') if p.suffix in ('.ts','.sql')]
    return {name:sha(ROOT/name) for name in sorted(set(names))}
def main():
    before=sources();checks=[]
    steps=[('types',['npm','run','typecheck'],None),('native-build',['npm','run','api:build'],None),('web-build',['npm','run','build'],None),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('assistant',[sys.executable,'tests/assistant_api_test.py'],7),('workspace',[sys.executable,'tests/workspace_lifecycle_test.py'],4),
      ('replay',[sys.executable,'tests/control_contracts_test.py'],5),('isolated-workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),
      ('unit-http',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],36),
      ('docs-build',['npm','run','docs:build'],None),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev008-qualification-'+name+'.log')
        log.parent.mkdir(exist_ok=True)
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        output=log.read_text()
        if result.returncode:
            raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(output,count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Qualification source changed; repeat against stable inputs.')
    verify_native(ROOT/'.local/native/control-api')
    report={'task':'DEV-008','checkpoint':'Local identity lifecycle and dispatch qualification; interactive team/credential accessibility remains open',
      'qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),
      'nativeBuild':json.loads((ROOT/'.local/native/control-api.build.json').read_text()),'migration':'022_authority_lifecycle.sql',
      'coverage':['Real local OIDC/PKCE and verified MFA accounts; explicit development fixture isolation and role mapping regressions.',
        'Queued role removal/restoration, service revocation/rotation/expiry/operation restriction and zero outgoing protocol frames after authority loss.',
        'Active authority loss, real Keycloak disable/logout, no subsequent MeterValues, run-owned StopTransaction cleanup and blocked terminal result.',
        'MFA policy ABA and refreshed-token application logout cannot revive old queued/active work; new API authority is independent.',
        'Membership and MFA changes durably revoke prior service credentials with audit, including read/event/export/MCP access.',
        'Recipient/membership-bound invitation consumption, concurrent duplicate acceptance, stale invitation refusal, expiry/reissue/revocation and last-administrator races.',
        'Scoped schedule ticks disable on invalid authority without admitting a run; active and queued native ADK turns fail after remove/restore, with no queued provider call.',
        'Dedicated read-only Keycloak client denies account writes; deleted owner access fails; a separate misconfigured-status process fails bounded with 503 and preserves valid grants.',
        'Existing API/CLI, identity, replay, workspace, isolated database fault/recovery, source and viewer regressions.'],
      'limitations':['Local macOS ARM64/Perry/PostgreSQL/Keycloak only; real identity services and the owned test database must already be available.',
        'Normal application services are not faulted. Identity fixtures are synthetic and removed; only test-database records remain.',
        'The status client has realm-wide view-users read permission, never manage-users or bootstrap/master credentials in the API; only exact-owner status is queried by product code.',
        'Owner status is checked at new request/dispatch boundaries; no claim of retroactively recalling an already transmitted command or detecting a disable/re-enable transition that no check observed.',
        'Old unversioned queued jobs fail closed. Migration revokes pending pre-versioned invitation links; accepted history and issued expiry timestamps remain unchanged.',
        'Local invitation expiry remains the existing seven days; proposed 72-hour hosted policy is not selected by this checkpoint.',
        'Interactive team/credential keyboard, mobile and actual 200-percent zoom qualification remains Not run; DEV-008 stays Partial.',
        'The full SCN/AC/DX registers, external identity/SMTP/provider activation, cloud deployment and later product features remain separate.']}
    path=ROOT/'docs/planning/evidence/dev008-authority-lifecycle.json';path.write_text(json.dumps(report,indent=2)+'\n')
    print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
