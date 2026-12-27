#!/usr/bin/env python3
"""Reproduce bounded DEV-018 native charging lifecycle, exact energy and acknowledgment qualification."""
import argparse
from datetime import datetime,timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import os
from workspace_lab import free_port
import qualify_connections
from build_artifacts import verify_native
from qualification_results import test_count,catalog_revision
ROOT=Path(__file__).resolve().parents[1]
sha=qualify_connections.sha
def sources():
    result=qualify_connections.sources()
    for name in ['scripts/qualify_lifecycle.py','tests/charging_lifecycle_test.py','tests/lifecycle_native.py','packages/contracts/energy.ts','apps/api/session_evidence.ts','apps/api/lifecycle-qualification.ts','apps/api/lifecycle-storage-qualification.ts','apps/console/insights.ts']:result[name]=sha(ROOT/name)
    return result
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-build',action='store_true');args=parser.parse_args()
    if not args.no_build:
        commands=[['npm','run','api:build'],['npm','run','cli:build']]
        commands += [[sys.executable,'scripts/build_native.py','--source','apps/api/'+name+'.ts','--output','.local/native/'+name] for name in ['ocpp-qualification','job-qualification','redaction-qualification','ocpp-action-qualification','ocpp-server-qualification','websocket-compatibility','reference-qualification','station-qualification','lifecycle-qualification','lifecycle-storage-qualification']]
        commands += [['npm','run','build'],['npm','run','clients:generate'],['npm','run','clients:build']]
        for command in commands:subprocess.run(command,cwd=ROOT,check=True)
    builds={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab','ocpp-qualification','job-qualification','redaction-qualification','ocpp-action-qualification','ocpp-server-qualification','websocket-compatibility','reference-qualification','station-qualification','lifecycle-qualification','lifecycle-storage-qualification']}
    before=sources();checks=[]
    steps=[('types',['npm','run','typecheck'],None),('charging',[sys.executable,'tests/charging_lifecycle_test.py'],16),('connections',[sys.executable,'tests/station_connections_test.py'],12),('reference',[sys.executable,'tests/reference_fixtures_test.py'],12),('provenance',[sys.executable,'tests/wire_provenance_test.py'],6),('models',[sys.executable,'tests/model_revisions_test.py'],10),('retention',[sys.executable,'tests/retention_recovery_test.py'],5),('privacy',[sys.executable,'tests/evidence_redaction_test.py'],9),('jobs',[sys.executable,'tests/job_recovery_test.py'],12),
      ('capacity',[sys.executable,'tests/capacity_reservations_test.py'],7),('mixed-admission',[sys.executable,'tests/capacity_identity_test.py'],1),
      ('targets',[sys.executable,'tests/targets_policy_test.py'],6),('upgrade',[sys.executable,'tests/authority_upgrade_test.py'],2),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),('assistant',[sys.executable,'tests/assistant_api_test.py'],8),
      ('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],45),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev018-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Evidence qualification inputs changed during execution.')
    native_log=ROOT/'.local/dev018-qualification-reference-native.log'
    with native_log.open('w') as stream:native_result=subprocess.run([sys.executable,'tests/reference_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if native_result.returncode:raise RuntimeError('Failed: '+str(native_log.relative_to(ROOT)))
    reference_native=json.loads((ROOT/'.local/qualification/dev016-reference-native.json').read_text())
    if not reference_native['passed'] or reference_native['checks']!=89 or not reference_native['completeSelection']:raise RuntimeError('Incomplete native reference selection.')
    station_log=ROOT/'.local/dev018-qualification-station-native.log'
    with station_log.open('w') as stream:station_result=subprocess.run([sys.executable,'tests/station_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if station_result.returncode:raise RuntimeError('Failed: '+str(station_log.relative_to(ROOT)))
    station_native=json.loads((ROOT/'.local/qualification/dev017-station-native.json').read_text())
    if not station_native['passed'] or station_native['checks']!=8 or not station_native['completeSelection']:raise RuntimeError('Incomplete native station selection.')
    lifecycle_log=ROOT/'.local/dev018-qualification-lifecycle-native.log'
    with lifecycle_log.open('w') as stream:lifecycle_result=subprocess.run([sys.executable,'tests/lifecycle_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if lifecycle_result.returncode:raise RuntimeError('Failed: '+str(lifecycle_log.relative_to(ROOT)))
    lifecycle_native=json.loads((ROOT/'.local/qualification/dev018-lifecycle-native.json').read_text())
    if not lifecycle_native['passed'] or lifecycle_native['checks']!=38 or not lifecycle_native['completeSelection']:raise RuntimeError('Incomplete native lifecycle selection.')
    wire=[]
    wire_env=dict(os.environ,LAB_WS_PORT=str(free_port()));wire_env.pop('LAB_PROTOCOL_CASES',None)
    for name,script,result_file,expected in [('actions','tests/ocpp_actions_native.mjs','dev015-actions.json',59),('transport-client','tests/ocpp_native.mjs','dev002-client.json',35),('transport-server','tests/ocpp_server_native.mjs','dev002-server.json',11),('transport-smoke','tests/websocket_native.mjs',None,1)]:
        log=ROOT/'.local'/('dev018-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(['node',script],cwd=ROOT,env=wire_env,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        record=json.loads((ROOT/'.local/qualification'/result_file).read_text()) if result_file else None
        if record and (not record['passed'] or len(record['cases'])!=expected or record.get('completeSelection',True) is not True):raise RuntimeError('Incomplete native matrix: '+name)
        wire.append({'name':name,'cases':expected,'log':str(log.relative_to(ROOT)),'logSha256':sha(log),'result':record})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Reference qualification inputs changed during execution.')
    report={'task':'DEV-018','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),
      'wireMatrices':wire,'wireCases':sum(c['cases'] for c in wire),'referenceNative':reference_native,'referenceChecks':89,'stationNative':station_native,'stationChecks':8,'migrations':['031_station_connections.sql','032_cancelled_connection_readiness.sql'],'catalogRevision':catalog_revision(ROOT),'lifecycleNative':lifecycle_native,'lifecycleChecks':38,'meteringRevision':'local-energy-register@1',
      'releasedOperations':len(json.loads((ROOT/'packages/clients/parity.json').read_text())),
      'coverage':['Actual native accepted/rejected charging, explicit plug/unplug and bounded transaction cleanup preserve original captures and terminal causes.',
        'Session acknowledgments require unique matching original normal response, run/epoch/identifier/direction/order and local-redaction@2 provenance. Errors, gaps, wrong epochs and legacy scrub never establish success.',
        'Nonzero absolute registers produce delivered-energy deltas. Native decimal Wh/kWh conversion, default aggregate samples, fractions, safe limits, atomic batches and same-instance transaction concurrency are exercised.',
        'Actual production persistCapture stores native 1.1 Wh converted from kWh; the authenticated API observes 0.1 Wh delivered before stop and the original stop proof afterward. This fixture remains InfrastructureError/Blocked, never a synthetic passed run.',
        'Failed assertion persistence does not hide observed sessions, failed energy assertions retain evidence, expiry hides before deletion, native CLI/read-only parity and foreign-scope denial are verified.',
        'Definitive persisted protocol errors allow bounded cleanup only with positively known owned state; missing replies/capture failures remain uncertain and never replay unknown transaction commands.',
        'Complete station, reference, transport, model, privacy, retention, authority, isolation, client and documentation regressions.'],
      'limitations':['Owned native macOS ARM64/Perry/PostgreSQL and internal OCPP 1.6 counterpart only; no physical charging, billing, certification or external interoperability claim.',
        'Virtual plug/unplug reports protocol states and does not control physical hardware. Signed/phase-specific/non-energy values do not invent aggregate energy.',
        'Decimal values beyond exactly representable safe canonical API numbers are rejected. StopTransaction uses OCPP integer Wh; fractional preceding readings require a valid later whole register.',
        'Rendered charging/editor/session accessibility remains a separate pending browser review. Full SCN/AC/DX release acceptance is separate.']}
    path=ROOT/'docs/planning/evidence/dev018-charging-lifecycle.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
