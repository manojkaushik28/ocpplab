#!/usr/bin/env python3
"""Reproduce bounded DEV-019 typed suite inputs/cases, immutable authoring and capture-backed assertions qualification."""
import argparse
from datetime import datetime,timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import os
from workspace_lab import free_port
import qualify_lifecycle
from build_artifacts import verify_native
from qualification_results import test_count,catalog_revision
ROOT=Path(__file__).resolve().parents[1]
sha=qualify_lifecycle.sha
def sources():
    result=qualify_lifecycle.sources()
    for name in ['scripts/qualify_authoring.py','tests/suite_authoring_test.py','apps/api/authoring-qualification.ts','apps/console/suite_builder.ts','apps/console/runs.ts','apps/console/client.ts','packages/ui/tokens.css']:result[name]=sha(ROOT/name)
    return result
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-build',action='store_true');args=parser.parse_args()
    if not args.no_build:
        commands=[['npm','run','api:build'],['npm','run','cli:build']]
        commands += [[sys.executable,'scripts/build_native.py','--source','apps/api/'+name+'.ts','--output','.local/native/'+name] for name in ['ocpp-qualification','job-qualification','redaction-qualification','ocpp-action-qualification','ocpp-server-qualification','websocket-compatibility','reference-qualification','station-qualification','lifecycle-qualification','lifecycle-storage-qualification','authoring-qualification']]
        commands += [['npm','run','build'],['npm','run','clients:generate'],['npm','run','clients:build']]
        for command in commands:subprocess.run(command,cwd=ROOT,check=True)
    builds={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab','ocpp-qualification','job-qualification','redaction-qualification','ocpp-action-qualification','ocpp-server-qualification','websocket-compatibility','reference-qualification','station-qualification','lifecycle-qualification','lifecycle-storage-qualification','authoring-qualification']}
    before=sources();checks=[]
    steps=[('types',['npm','run','typecheck'],None),('charging',[sys.executable,'tests/charging_lifecycle_test.py'],16),('authoring',[sys.executable,'tests/suite_authoring_test.py'],21),('connections',[sys.executable,'tests/station_connections_test.py'],12),('reference',[sys.executable,'tests/reference_fixtures_test.py'],12),('provenance',[sys.executable,'tests/wire_provenance_test.py'],6),('models',[sys.executable,'tests/model_revisions_test.py'],10),('retention',[sys.executable,'tests/retention_recovery_test.py'],5),('privacy',[sys.executable,'tests/evidence_redaction_test.py'],9),('jobs',[sys.executable,'tests/job_recovery_test.py'],12),
      ('capacity',[sys.executable,'tests/capacity_reservations_test.py'],7),('mixed-admission',[sys.executable,'tests/capacity_identity_test.py'],1),
      ('targets',[sys.executable,'tests/targets_policy_test.py'],6),('upgrade',[sys.executable,'tests/authority_upgrade_test.py'],2),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),('assistant',[sys.executable,'tests/assistant_api_test.py'],8),
      ('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],45),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev019-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Evidence qualification inputs changed during execution.')
    native_log=ROOT/'.local/dev019-qualification-reference-native.log'
    with native_log.open('w') as stream:native_result=subprocess.run([sys.executable,'tests/reference_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if native_result.returncode:raise RuntimeError('Failed: '+str(native_log.relative_to(ROOT)))
    reference_native=json.loads((ROOT/'.local/qualification/dev016-reference-native.json').read_text())
    if not reference_native['passed'] or reference_native['checks']!=89 or not reference_native['completeSelection']:raise RuntimeError('Incomplete native reference selection.')
    station_log=ROOT/'.local/dev019-qualification-station-native.log'
    with station_log.open('w') as stream:station_result=subprocess.run([sys.executable,'tests/station_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if station_result.returncode:raise RuntimeError('Failed: '+str(station_log.relative_to(ROOT)))
    station_native=json.loads((ROOT/'.local/qualification/dev017-station-native.json').read_text())
    if not station_native['passed'] or station_native['checks']!=8 or not station_native['completeSelection']:raise RuntimeError('Incomplete native station selection.')
    lifecycle_log=ROOT/'.local/dev019-qualification-lifecycle-native.log'
    with lifecycle_log.open('w') as stream:lifecycle_result=subprocess.run([sys.executable,'tests/lifecycle_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if lifecycle_result.returncode:raise RuntimeError('Failed: '+str(lifecycle_log.relative_to(ROOT)))
    lifecycle_native=json.loads((ROOT/'.local/qualification/dev018-lifecycle-native.json').read_text())
    if not lifecycle_native['passed'] or lifecycle_native['checks']!=38 or not lifecycle_native['completeSelection']:raise RuntimeError('Incomplete native lifecycle selection.')
    authoring_log=ROOT/'.local/dev019-qualification-authoring-native.log'
    with authoring_log.open('w') as stream:authoring_result=subprocess.run([str(ROOT/'.local/native/authoring-qualification')],cwd=ROOT,env=dict(os.environ,LAB_MODE='local'),stdout=stream,stderr=subprocess.STDOUT,timeout=30)
    if authoring_result.returncode:raise RuntimeError('Failed: '+str(authoring_log.relative_to(ROOT)))
    authoring_native=json.loads(authoring_log.read_text())
    if not authoring_native['passed'] or authoring_native['checks']!=19 or authoring_native['actualNativeExchanges']!=4 or authoring_native['persistedRunResults']:raise RuntimeError('Incomplete native authoring selection.')
    wire=[]
    wire_env=dict(os.environ,LAB_WS_PORT=str(free_port()));wire_env.pop('LAB_PROTOCOL_CASES',None)
    for name,script,result_file,expected in [('actions','tests/ocpp_actions_native.mjs','dev015-actions.json',59),('transport-client','tests/ocpp_native.mjs','dev002-client.json',35),('transport-server','tests/ocpp_server_native.mjs','dev002-server.json',11),('transport-smoke','tests/websocket_native.mjs',None,1)]:
        log=ROOT/'.local'/('dev019-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(['node',script],cwd=ROOT,env=wire_env,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        record=json.loads((ROOT/'.local/qualification'/result_file).read_text()) if result_file else None
        if record and (not record['passed'] or len(record['cases'])!=expected or record.get('completeSelection',True) is not True):raise RuntimeError('Incomplete native matrix: '+name)
        wire.append({'name':name,'cases':expected,'log':str(log.relative_to(ROOT)),'logSha256':sha(log),'result':record})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Reference qualification inputs changed during execution.')
    report={'task':'DEV-019','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),
      'wireMatrices':wire,'wireCases':sum(c['cases'] for c in wire),'referenceNative':reference_native,'referenceChecks':89,'stationNative':station_native,'stationChecks':8,'migrations':['031_station_connections.sql','032_cancelled_connection_readiness.sql'],'catalogRevision':catalog_revision(ROOT),'authoringNative':authoring_native,'authoringNativeChecks':19,'lifecycleNative':lifecycle_native,'lifecycleChecks':38,'meteringRevision':'local-energy-register@1',
      'releasedOperations':len(json.loads((ROOT/'packages/clients/parity.json').read_text())),
      'coverage':['Scoped read-only suite validation performs no persistence or dispatch and is available to authorized read-only actors.',
        'Five typed assertions use actual committed original captures and selected safe fields; explicit negative outcomes require the actual matching RPC error, never silence or an absent capture.',
        'Defaults, exact integer overrides and at most sixteen explicit cases resolve before admission; one selected input set creates exactly one run/reservation.',
        'Unit/range/unknown/future/unsafe-field/order/worst-wait/matrix checks reject unsafe work before save or dispatch. Scope, immutable JSON round-trip, revision history and same-key replay are verified.',
        'Admission seals original and resolved definitions, inputs, selected case and finite expanded cases; changed/missing seals send zero frames.',
        'Wall latency uses original capture timestamps; synthetic logical ticks cannot accelerate it. Actual native CLI and authenticated API share the validation contract.',
        'Nineteen standalone native checks exercise four actual owned exchanges plus explicitly controlled missing/ambiguous/invalid capture-edge variants. They never write a passing run.',
        'All previously qualified charging, reference, station, transport, privacy, retention, authority, isolation, developer and documentation regressions.'],
      'limitations':['Owned native local macOS ARM64/Perry/PostgreSQL with the internal selected OCPP 1.6 counterpart only.',
        'The finite matrix is explicitly enumerated; one admission selects one input set and does not provide automatic batch execution. Schedules retain their default-input contract.',
        'Typed payload fields are allowlisted and exclude private identifiers. Latency is an observed capture/handler interval, not a physical network benchmark.',
        'Original JSON exchange and structured controls are implemented; enhanced visual graph/autosave/concurrency remain DEV-042.',
        'Focused browser review and complete rendered accessibility/release acceptance remain separately recorded.']}
    path=ROOT/'docs/planning/evidence/dev019-typed-suite-authoring.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
