#!/usr/bin/env python3
"""Reproduce bounded DEV-017 native station readiness, wall heartbeat and reconnect qualification."""
import argparse
from datetime import datetime,timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import os
from workspace_lab import free_port
import qualify_reference
from build_artifacts import verify_native
from qualification_results import test_count,catalog_revision
ROOT=Path(__file__).resolve().parents[1]
sha=qualify_reference.sha
def sources():
    result=qualify_reference.sources()
    for name in ['scripts/qualify_connections.py','tests/station_connections_test.py','tests/station_native.py','scripts/generate_clients.py','apps/console/suite_builder.ts','apps/console/runs.ts']:result[name]=sha(ROOT/name)
    return result
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-build',action='store_true');args=parser.parse_args()
    if not args.no_build:
        commands=[['npm','run','api:build'],['npm','run','cli:build']]
        commands += [[sys.executable,'scripts/build_native.py','--source','apps/api/'+name+'.ts','--output','.local/native/'+name] for name in ['ocpp-qualification','job-qualification','redaction-qualification','ocpp-action-qualification','ocpp-server-qualification','websocket-compatibility','reference-qualification','station-qualification']]
        commands += [['npm','run','build'],['npm','run','clients:generate'],['npm','run','clients:build']]
        for command in commands:subprocess.run(command,cwd=ROOT,check=True)
    builds={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab','ocpp-qualification','job-qualification','redaction-qualification','ocpp-action-qualification','ocpp-server-qualification','websocket-compatibility','reference-qualification','station-qualification']}
    before=sources();checks=[]
    steps=[('types',['npm','run','typecheck'],None),('connections',[sys.executable,'tests/station_connections_test.py'],12),('reference',[sys.executable,'tests/reference_fixtures_test.py'],12),('provenance',[sys.executable,'tests/wire_provenance_test.py'],6),('models',[sys.executable,'tests/model_revisions_test.py'],10),('retention',[sys.executable,'tests/retention_recovery_test.py'],5),('privacy',[sys.executable,'tests/evidence_redaction_test.py'],9),('jobs',[sys.executable,'tests/job_recovery_test.py'],12),
      ('capacity',[sys.executable,'tests/capacity_reservations_test.py'],7),('mixed-admission',[sys.executable,'tests/capacity_identity_test.py'],1),
      ('targets',[sys.executable,'tests/targets_policy_test.py'],6),('upgrade',[sys.executable,'tests/authority_upgrade_test.py'],2),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),('assistant',[sys.executable,'tests/assistant_api_test.py'],8),
      ('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],45),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev017-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Evidence qualification inputs changed during execution.')
    native_log=ROOT/'.local/dev017-qualification-reference-native.log'
    with native_log.open('w') as stream:native_result=subprocess.run([sys.executable,'tests/reference_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if native_result.returncode:raise RuntimeError('Failed: '+str(native_log.relative_to(ROOT)))
    reference_native=json.loads((ROOT/'.local/qualification/dev016-reference-native.json').read_text())
    if not reference_native['passed'] or reference_native['checks']!=89 or not reference_native['completeSelection']:raise RuntimeError('Incomplete native reference selection.')
    station_log=ROOT/'.local/dev017-qualification-station-native.log'
    with station_log.open('w') as stream:station_result=subprocess.run([sys.executable,'tests/station_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if station_result.returncode:raise RuntimeError('Failed: '+str(station_log.relative_to(ROOT)))
    station_native=json.loads((ROOT/'.local/qualification/dev017-station-native.json').read_text())
    if not station_native['passed'] or station_native['checks']!=8 or not station_native['completeSelection']:raise RuntimeError('Incomplete native station selection.')
    wire=[]
    wire_env=dict(os.environ,LAB_WS_PORT=str(free_port()));wire_env.pop('LAB_PROTOCOL_CASES',None)
    for name,script,result_file,expected in [('actions','tests/ocpp_actions_native.mjs','dev015-actions.json',59),('transport-client','tests/ocpp_native.mjs','dev002-client.json',35),('transport-server','tests/ocpp_server_native.mjs','dev002-server.json',11),('transport-smoke','tests/websocket_native.mjs',None,1)]:
        log=ROOT/'.local'/('dev017-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(['node',script],cwd=ROOT,env=wire_env,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        record=json.loads((ROOT/'.local/qualification'/result_file).read_text()) if result_file else None
        if record and (not record['passed'] or len(record['cases'])!=expected or record.get('completeSelection',True) is not True):raise RuntimeError('Incomplete native matrix: '+name)
        wire.append({'name':name,'cases':expected,'log':str(log.relative_to(ROOT)),'logSha256':sha(log),'result':record})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Reference qualification inputs changed during execution.')
    report={'task':'DEV-017','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),
      'wireMatrices':wire,'wireCases':sum(c['cases'] for c in wire),'referenceNative':reference_native,'referenceChecks':89,'stationNative':station_native,'stationChecks':8,'migrations':['031_station_connections.sql','032_cancelled_connection_readiness.sql'],'catalogRevision':catalog_revision(ROOT),
      'releasedOperations':len(json.loads((ROOT/'packages/clients/parity.json').read_text())),
      'coverage':['Only an original accepted boot response establishes Ready for the matching run/epoch, live owner lease, active counterpart and response freshness. Socket admission and Pending/Rejected/error outcomes do not.',
        'Station lists/details and analytics use the same current-state projection; recorded history, current readiness and cancelled/expired ownership remain distinct.',
        'Manual and periodic heartbeats retain wall capture time. A real sixty-second negotiated interval is exercised without accelerating synthetic logical time.',
        'Maintenance is serialized with workflow commands and does not steal assertion references or add authored assertions.',
        'Explicit pre-authorization reconnect drains/closes the old instance, boots on a new epoch and retains exactly one subsequent transaction; unsafe reconnect input never creates a revision.',
        'Actual native socket closure removes live availability; the runner checks it during idle progression. Closed sockets exercise initial plus two safe retries, bounded step deadline/backoff, cancellation and authorization loss; all owned sockets close and no transaction is replayed.',
        'Actual owned API worker kill plus expired fixture lease removes readiness; recovery retains Unknown until fresh admission observes a different epoch.',
        'Legacy connection labels/times remain original without invented boot/epoch/readiness. Additive local-v1.6 DTOs retain explicit older client revisions.',
        'Complete reference, transport, model, evidence, retention, ownership, identity, isolation, client and documentation regressions.'],
      'limitations':['Pinned native local macOS ARM64/PostgreSQL and owned internal counterparts only. No physical/external connection service or certification claim.',
        'Run-owned negative Pending/Rejected fixtures end explicitly; persistent provisioning/TriggerMessage and transaction-bearing reconnect are outside the local subset.',
        'The local reference negotiates sixty seconds. Maintenance uses actual elapsed time and other valid replies reset the idle timer; logical fixture ticks never accelerate it.',
        'Freshness uses two negotiated intervals plus the existing thirty-second step allowance and is also bounded by the live ownership lease.',
        'Rendered station readiness/reconnect/editor accessibility remains pending after the declined browser origin; full SCN/AC/DX release acceptance is separate.']}
    path=ROOT/'docs/planning/evidence/dev017-station-connections.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
