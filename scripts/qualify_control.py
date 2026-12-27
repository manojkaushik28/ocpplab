#!/usr/bin/env python3
"""Build and qualify scoped native API/event contracts against owned local fixtures."""
from datetime import datetime,timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from qualification_results import test_count

ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def sources():
    names=['scripts/qualification_results.py','package.json','package-lock.json','scripts/build_native.py','scripts/generate_clients.py','scripts/dev.py',
      'tests/control_contracts_test.py','tests/workspace_lifecycle_test.py','tests/native_api_test.py','tests/identity_integration.py']
    names+= [str(path.relative_to(ROOT)) for directory in ['apps/api','packages/contracts'] for path in (ROOT/directory).rglob('*') if path.suffix in ('.ts','.sql')]
    return {name:sha(ROOT/name) for name in sorted(names)}
def main():
    before=sources();checks=[]
    commands=[('typecheck',['npm','run','typecheck'],None),('api-build',['npm','run','api:build'],None),
      ('web-build',['npm','run','build'],None),('cli-build',['npm','run','cli:build'],None),
      ('contract-tests',[sys.executable,'tests/control_contracts_test.py'],5),
      ('workspace-tests',[sys.executable,'tests/workspace_lifecycle_test.py'],4),
      ('api-tests',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('identity-tests',[sys.executable,'tests/identity_integration.py'],8)]
    for label,command,count in commands:
        log=ROOT/'.local'/('control-qualification-'+label+'.log');log.parent.mkdir(exist_ok=True)
        with log.open('w') as stream:r=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=600)
        output=log.read_text()
        if r.returncode:
            raise RuntimeError('Qualification failed: '+str(log.relative_to(ROOT)))
        count=test_count(output,count)
        checks.append({'name':label,'command':command,'exitCode':r.returncode,'tests':count,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(label+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Qualification inputs changed; rerun against stable source.')
    result={'task':'DEV-006','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'checks':checks,
      'catalogRevision':json.loads((ROOT/'packages/clients/operations.json').read_text())['revision'],'releasedOperations':len(json.loads((ROOT/'packages/clients/parity.json').read_text())),'migrations':['016_event_replay.sql','017_event_metadata_ownership.sql','018_typed_run_events.sql'],
      'coverage':['Typed body/query/error/response contracts and generated status/schema parity.','Resource Location, idempotent run admission and durable operation states.','Encoded revision identifiers and unsafe path/duplicate query rejection.','Actor/environment/filter-bound durable cursors survive API restart.','Out-of-order cross-run transaction commit cannot skip a lower global identity.','Per-run metadata ordering, retention gaps and snapshot reset.','Bounded SSE batches, Last-Event-ID and revision forwarding through the preview.','Existing native operational and real Keycloak regressions.'],
      'limitations':['Local macOS ARM64 native Perry and isolated ev_charging_lab_test database.','The SSE interface returns a finite batch and reconnects; it is not an infinite live connection.','Per-run ordering is guaranteed; no global transaction commit order is asserted.','Cursors expire after one hour; at most 4096 run heads per checkpoint and 1000 live checkpoints per authority.','Workspace lifecycle tests are additional DEV-007 checkpoint evidence, not complete multi-resource acceptance.','The full 40 SCN/AC and 24 DX acceptance registers remain Not run. No deployment or provider/hardware qualification.']}
    target=ROOT/'docs/planning/evidence/dev006-control-contracts.json';target.write_text(json.dumps(result,indent=2)+'\n');print('Recorded '+str(target.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
