#!/usr/bin/env python3
"""Reproduce bounded DEV-015 native selected-action adapter and provenance qualification."""
import argparse
from datetime import datetime,timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import os
from workspace_lab import free_port
import qualify_retention
from build_artifacts import verify_native
from qualification_results import test_count,catalog_revision
ROOT=Path(__file__).resolve().parents[1]
sha=qualify_retention.sha
def sources():
    result=qualify_retention.sources()
    for name in ['scripts/qualify_adapter.py','tests/model_revisions_test.py','tests/wire_provenance_test.py','tests/ocpp_actions_native.mjs','tests/ocpp_native.mjs','tests/ocpp_server_native.mjs','tests/websocket_native.mjs','apps/console/evidence_view.ts','apps/console/operations.ts','apps/console/catalog.ts','apps/console/client.ts','scripts/qualification_results.py']:result[name]=sha(ROOT/name)
    return result
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-build',action='store_true');args=parser.parse_args()
    if not args.no_build:
        commands=[['npm','run','api:build'],['npm','run','cli:build']]
        commands += [[sys.executable,'scripts/build_native.py','--source','apps/api/'+name+'.ts','--output','.local/native/'+name] for name in ['ocpp-qualification','job-qualification','redaction-qualification','ocpp-action-qualification','ocpp-server-qualification','websocket-compatibility']]
        commands += [['npm','run','build'],['npm','run','clients:generate'],['npm','run','clients:build']]
        for command in commands:subprocess.run(command,cwd=ROOT,check=True)
    builds={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab','ocpp-qualification','job-qualification','redaction-qualification','ocpp-action-qualification','ocpp-server-qualification','websocket-compatibility']}
    before=sources();checks=[]
    steps=[('types',['npm','run','typecheck'],None),('provenance',[sys.executable,'tests/wire_provenance_test.py'],6),('models',[sys.executable,'tests/model_revisions_test.py'],10),('retention',[sys.executable,'tests/retention_recovery_test.py'],5),('privacy',[sys.executable,'tests/evidence_redaction_test.py'],9),('jobs',[sys.executable,'tests/job_recovery_test.py'],12),
      ('capacity',[sys.executable,'tests/capacity_reservations_test.py'],7),('mixed-admission',[sys.executable,'tests/capacity_identity_test.py'],1),
      ('targets',[sys.executable,'tests/targets_policy_test.py'],6),('upgrade',[sys.executable,'tests/authority_upgrade_test.py'],2),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),('assistant',[sys.executable,'tests/assistant_api_test.py'],8),
      ('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],45),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev015-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Evidence qualification inputs changed during execution.')
    wire=[]
    wire_env=dict(os.environ,LAB_WS_PORT=str(free_port()));wire_env.pop('LAB_PROTOCOL_CASES',None)
    for name,script,result_file,expected in [('actions','tests/ocpp_actions_native.mjs','dev015-actions.json',59),('transport-client','tests/ocpp_native.mjs','dev002-client.json',35),('transport-server','tests/ocpp_server_native.mjs','dev002-server.json',11),('transport-smoke','tests/websocket_native.mjs',None,1)]:
        log=ROOT/'.local'/('dev015-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(['node',script],cwd=ROOT,env=wire_env,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        record=json.loads((ROOT/'.local/qualification'/result_file).read_text()) if result_file else None
        if record and (not record['passed'] or len(record['cases'])!=expected or record.get('completeSelection',True) is not True):raise RuntimeError('Incomplete native matrix: '+name)
        wire.append({'name':name,'cases':expected,'log':str(log.relative_to(ROOT)),'logSha256':sha(log),'result':record})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Adapter qualification inputs changed during execution.')
    report={'task':'DEV-015','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),
      'wireMatrices':wire,'wireCases':sum(c['cases'] for c in wire),'migration':'029_wire_provenance.sql','catalogRevision':catalog_revision(ROOT),
      'releasedOperations':len(json.loads((ROOT/'packages/clients/parity.json').read_text())),
      'coverage':['Seven selected actions execute natively in both adapter roles against owned loopback peers, including invalid input, invalid replies, business rejection and explicit recovery.',
        'Exact approved request/response schema IDs, paths, SHA256 and validation revision accompany original verdicts; CALLERROR is explicitly RPC-envelope validation.',
        'Capture-attempt order is local to a connection epoch, distinct from database sequence, response order and delivery confirmation. Reconnect creates a new epoch without replaying uncertain commands.',
        'Original payload values are not exposed in schema faults. Missing required properties, wrong types, additional properties and invalid values retain distinct wire error categories; approved OccurenceConstraintViolation spelling is preserved.',
        'Empty MeterValues arrays remain schema-valid because the approved artifact has no minItems; duplicate starts receive a business occurrence error.',
        'Close waits for in-flight capture completion; bounded drain timeout remains explicit and cannot produce passing evidence.',
        'Native API, traces in both directions, JSON report and CLI share provenance; metadata holes, duplicates and inconsistent shapes fail closed.',
        'Legacy migration leaves original verdict/time unchanged and provenance unavailable, without inventing historic schema identity or order.',
        'Complete transport, model, privacy, retention, identity, isolation, capacity, durable job, client and documentation regressions.'],
      'limitations':['Pinned local macOS ARM64/native Perry/PostgreSQL and owned loopback peers only.',
        'Only seven selected actions are live; offline validation of the 56 pinned schemas is not behavioral support for every action.',
        'Capture order records attempts, not proof of socket delivery, remote execution or full network byte order.',
        'No TLS, compression, external/physical charger interoperability, OCPP certification or whole SCN/AC/DX release acceptance.',
        'Existing run/trace accessibility carry-forward remains separately tracked.']}
    path=ROOT/'docs/planning/evidence/dev015-wire-adapter.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
