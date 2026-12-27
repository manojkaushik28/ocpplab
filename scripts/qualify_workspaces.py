#!/usr/bin/env python3
"""Reproduce DEV-007 storage/isolation/recovery qualification with owned fixtures."""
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
    paths=[ROOT/p for p in ['scripts/qualification_results.py','package.json','package-lock.json','scripts/qualify_workspaces.py','scripts/workspace_lab.py','scripts/build_native.py','scripts/build.py','scripts/dev.py','tests/workspace_isolation_test.py','tests/workspace_lifecycle_test.py','tests/identity_integration.py','tests/native_api_test.py','tests/control_contracts_test.py','apps/console/client.ts','apps/console/workspaces.ts']]
    paths += [p for directory in ['apps/api','packages/contracts'] for p in (ROOT/directory).rglob('*') if p.suffix in ('.ts','.sql')]
    return {str(p.relative_to(ROOT)):sha(p) for p in sorted(set(paths))}
def main():
    before=sources();records=[];fixture=None
    steps=[('types',['npm','run','typecheck'],None),('native-build',['npm','run','api:build'],None),('web-build',['npm','run','build'],None),
      ('isolated-workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),
      ('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('unit-http',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],36),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev007-qualification-'+name+'.log')
        with log.open('w') as stream:r=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        content=log.read_text()
        if r.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(content,count)
        if name=='isolated-workspace':
            match=re.search(r'Workspace fixture record: (\.local/qualification/dev007-[^\n]+/result.json)',content)
            if not match:raise RuntimeError('Missing owned fixture inventory.')
            path=ROOT/match[1];fixture=json.loads(path.read_text())
            if not path.resolve().is_relative_to(ROOT/'.local/qualification') or fixture['databasePort']==55439 or not fixture['servicesStopped']:raise RuntimeError('Unsafe/incomplete fixture cleanup.')
        records.append({'name':name,'tests':count,'exitCode':r.returncode,'command':command,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Source changed during qualification. Repeat against stable inputs.')
    verify_native(ROOT/'.local/native/control-api')
    report={'task':'DEV-007','checkpoint':'Backend and exercised UI lifecycle behavior; final browser zoom check remains open','qualifiedAt':datetime.now(timezone.utc).isoformat(),
      'sources':before,'checks':records,'totalTests':sum(r['tests'] or 0 for r in records),'nativeBuild':json.loads((ROOT/'.local/native/control-api.build.json').read_text()),
      'disposableFixture':fixture,'coverage':['Four environment scopes across two workspaces, including identical environment identifiers.','Every implemented environment read family, direct and indirect foreign references, actor/filter-bound cursors and unchanged mutation counts after denial.','Real captured internal charging runs and separately entitled scoped reports.','Current membership on reads/writes and after waiting for the workspace admission lock.','Database-enforced model/site/station/suite/credential scope references.','Actual isolated PostgreSQL crash during environment seeding: no partial environment or idempotency record, safe retry and retained scoped records.','API/database restart, persistent event checkpoint, concurrent duplicate create and discarded response-body recovery.','Real Keycloak MFA, membership revocation and service-credential discovery/lifecycle restrictions.'],
      'limitations':['Local macOS ARM64/Perry/PostgreSQL 18 only.','No application cluster was stopped for fault injection; disposable data/logs retained for inspection.','The browser driver failed during 200-percent zoom review; this check is Not run, not Passed. DEV-007 remains Partial until its remaining UI qualification closes.','Full SCN/AC/DX acceptance, external identities/providers, hosted deployment and later protocol/device behavior remain separate.']}
    target=ROOT/'docs/planning/evidence/dev007-workspace-isolation.json';target.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(target.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
