#!/usr/bin/env python3
"""Reproduce bounded DEV-026 coherent included-evidence inspection, versioned artifact manifests and preparation guards qualification."""
import argparse
from datetime import datetime,timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import os
from workspace_lab import free_port
import qualify_termination
from build_artifacts import verify_native
from qualification_results import test_count,catalog_revision
ROOT=Path(__file__).resolve().parents[1]
sha=qualify_termination.sha
def sources():
    result=qualify_termination.sources()
    for name in ['scripts/qualify_artifacts.py','scripts/qualify_health.py','scripts/qualify_traces.py','tests/report_manifest_test.py','apps/console/report_view.ts','packages/contracts/artifacts.ts','scripts/qualify_results.py','apps/api/health_observations.ts','apps/console/health_view.ts','tests/health_observations_test.py','tests/trace_investigation_test.py','tests/result_consistency_test.py','apps/console/trace_view.ts','apps/console/auth.ts','apps/console/loading_watchdog.ts','scripts/pages.py','scripts/dev.py','apps/website/public/site.css','packages/contracts/results.ts','apps/api/reports.ts','apps/cli/main.ts','apps/api/classification-qualification.ts','apps/api/comparison_store.ts','apps/api/assertion_results.ts','packages/contracts/assertions.ts','apps/console/runs.ts','apps/console/client.ts']:result[name]=sha(ROOT/name)
    return result
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--no-build',action='store_true');args=parser.parse_args()
    if not args.no_build:
        commands=[['npm','run','api:build'],['npm','run','cli:build']]
        commands += [[sys.executable,'scripts/build_native.py','--source','apps/api/'+name+'.ts','--output','.local/native/'+name] for name in ['ocpp-qualification','job-qualification','redaction-qualification','ocpp-action-qualification','ocpp-server-qualification','websocket-compatibility','reference-qualification','station-qualification','lifecycle-qualification','lifecycle-storage-qualification','authoring-qualification','classification-qualification','cleanup-qualification']]
        commands += [['npm','run','build'],['npm','run','clients:generate'],['npm','run','clients:build']]
        for command in commands:subprocess.run(command,cwd=ROOT,check=True)
    builds={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab','ocpp-qualification','job-qualification','redaction-qualification','ocpp-action-qualification','ocpp-server-qualification','websocket-compatibility','reference-qualification','station-qualification','lifecycle-qualification','lifecycle-storage-qualification','authoring-qualification','classification-qualification','cleanup-qualification']}
    before=sources();checks=[]
    steps=[('types',['npm','run','typecheck'],None),('charging',[sys.executable,'tests/charging_lifecycle_test.py'],16),('authoring',[sys.executable,'tests/suite_authoring_test.py'],21),('classification',[sys.executable,'tests/assertion_classification_test.py'],16),('termination',[sys.executable,'tests/run_termination_test.py'],16),('results',[sys.executable,'tests/result_consistency_test.py'],20),('traces',[sys.executable,'tests/trace_investigation_test.py'],23),('health',[sys.executable,'tests/health_observations_test.py'],21),('artifacts',[sys.executable,'tests/report_manifest_test.py'],22),('connections',[sys.executable,'tests/station_connections_test.py'],12),('reference',[sys.executable,'tests/reference_fixtures_test.py'],12),('provenance',[sys.executable,'tests/wire_provenance_test.py'],6),('models',[sys.executable,'tests/model_revisions_test.py'],10),('retention',[sys.executable,'tests/retention_recovery_test.py'],5),('privacy',[sys.executable,'tests/evidence_redaction_test.py'],9),('jobs',[sys.executable,'tests/job_recovery_test.py'],12),
      ('capacity',[sys.executable,'tests/capacity_reservations_test.py'],7),('mixed-admission',[sys.executable,'tests/capacity_identity_test.py'],1),
      ('targets',[sys.executable,'tests/targets_policy_test.py'],6),('upgrade',[sys.executable,'tests/authority_upgrade_test.py'],2),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),('assistant',[sys.executable,'tests/assistant_api_test.py'],8),
      ('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],45),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev026-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Evidence qualification inputs changed during execution.')
    native_log=ROOT/'.local/dev026-qualification-reference-native.log'
    with native_log.open('w') as stream:native_result=subprocess.run([sys.executable,'tests/reference_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if native_result.returncode:raise RuntimeError('Failed: '+str(native_log.relative_to(ROOT)))
    reference_native=json.loads((ROOT/'.local/qualification/dev016-reference-native.json').read_text())
    if not reference_native['passed'] or reference_native['checks']!=89 or not reference_native['completeSelection']:raise RuntimeError('Incomplete native reference selection.')
    station_log=ROOT/'.local/dev026-qualification-station-native.log'
    with station_log.open('w') as stream:station_result=subprocess.run([sys.executable,'tests/station_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if station_result.returncode:raise RuntimeError('Failed: '+str(station_log.relative_to(ROOT)))
    station_native=json.loads((ROOT/'.local/qualification/dev017-station-native.json').read_text())
    if not station_native['passed'] or station_native['checks']!=8 or not station_native['completeSelection']:raise RuntimeError('Incomplete native station selection.')
    lifecycle_log=ROOT/'.local/dev026-qualification-lifecycle-native.log'
    with lifecycle_log.open('w') as stream:lifecycle_result=subprocess.run([sys.executable,'tests/lifecycle_native.py'],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if lifecycle_result.returncode:raise RuntimeError('Failed: '+str(lifecycle_log.relative_to(ROOT)))
    lifecycle_native=json.loads((ROOT/'.local/qualification/dev018-lifecycle-native.json').read_text())
    if not lifecycle_native['passed'] or lifecycle_native['checks']!=38 or not lifecycle_native['completeSelection']:raise RuntimeError('Incomplete native lifecycle selection.')
    authoring_log=ROOT/'.local/dev026-qualification-authoring-native.log'
    with authoring_log.open('w') as stream:authoring_result=subprocess.run([str(ROOT/'.local/native/authoring-qualification')],cwd=ROOT,env=dict(os.environ,LAB_MODE='local'),stdout=stream,stderr=subprocess.STDOUT,timeout=30)
    if authoring_result.returncode:raise RuntimeError('Failed: '+str(authoring_log.relative_to(ROOT)))
    authoring_native=json.loads(authoring_log.read_text())
    if not authoring_native['passed'] or authoring_native['checks']!=19 or authoring_native['actualNativeExchanges']!=4 or authoring_native['persistedRunResults']:raise RuntimeError('Incomplete native authoring selection.')
    cleanup_log=ROOT/'.local/dev026-qualification-cleanup-native.log'
    with cleanup_log.open('w') as stream:cleanup_result=subprocess.run([str(ROOT/'.local/native/cleanup-qualification')],cwd=ROOT,env=dict(os.environ,LAB_MODE='local'),stdout=stream,stderr=subprocess.STDOUT,timeout=15)
    if cleanup_result.returncode:raise RuntimeError('Failed: '+str(cleanup_log.relative_to(ROOT)))
    cleanup_native=json.loads(cleanup_log.read_text())
    if not cleanup_native['passed'] or cleanup_native['checks']!=6 or cleanup_native['persistedRunResults']:raise RuntimeError('Incomplete cleanup transport selection.')
    wire=[]
    wire_env=dict(os.environ,LAB_WS_PORT=str(free_port()));wire_env.pop('LAB_PROTOCOL_CASES',None)
    for name,script,result_file,expected in [('actions','tests/ocpp_actions_native.mjs','dev015-actions.json',59),('transport-client','tests/ocpp_native.mjs','dev002-client.json',35),('transport-server','tests/ocpp_server_native.mjs','dev002-server.json',11),('transport-smoke','tests/websocket_native.mjs',None,1)]:
        log=ROOT/'.local'/('dev026-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(['node',script],cwd=ROOT,env=wire_env,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        record=json.loads((ROOT/'.local/qualification'/result_file).read_text()) if result_file else None
        if record and (not record['passed'] or len(record['cases'])!=expected or record.get('completeSelection',True) is not True):raise RuntimeError('Incomplete native matrix: '+name)
        wire.append({'name':name,'cases':expected,'log':str(log.relative_to(ROOT)),'logSha256':sha(log),'result':record})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Reference qualification inputs changed during execution.')
    report={'task':'DEV-026','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),
      'wireMatrices':wire,'wireCases':sum(c['cases'] for c in wire),'referenceNative':reference_native,'referenceChecks':89,'cleanupNative':cleanup_native,'cleanupNativeChecks':6,'stationNative':station_native,'stationChecks':8,'migrations':['031_station_connections.sql','032_cancelled_connection_readiness.sql','033_assertion_classification.sql','034_run_termination.sql','035_trace_snapshots.sql'],'catalogRevision':catalog_revision(ROOT),'artifactPolicy':'local-evidence-manifest@1','healthPolicy':'local-health-observation@1','traceQueryPolicy':'local-trace-query@1','resultPolicy':'local-result-verification@1','terminationPolicy':'local-run-termination@1','assertionPolicy':'local-assertion-policy@1','classificationNativeCases':{'modes':['inconclusive','late','cleanup-late'],'includedInEngineeringTests':True},'authoringNative':authoring_native,'authoringNativeChecks':19,'lifecycleNative':lifecycle_native,'lifecycleChecks':38,'meteringRevision':'local-energy-register@1',
      'releasedOperations':len(json.loads((ROOT/'packages/clients/parity.json').read_text())),
      'coverage':['Optional declared run inspection includes comparisons, frame inventory, original retained captures and a source manifest from one SQL observation, with current scope locking and real-clock expiry refusal.',
        'Compatible JSON schemaVersion 1 and parsed JUnit carry explicit source/revision/inventory/preparation metadata. Successful server preparation is audited only after redaction and response-contract validation; this does not claim a browser save.',
        'Actual native inspection/export handles final comparison failures with complete evidence, interrupted required work, missing frames/checks, no selection, active snapshots, expiry, current entitlement and foreign/revoked access.',
        'An owned deterministic pruning interleaving cannot combine an older passing summary with newer missing frames. A guarded duplicated legacy-row fixture returns a bounded truncated incomplete artifact rather than a false passing report.',
        'Actual native CLI obtains declared included evidence and compatible exports. The exact compiled browser source validator accepts a real native artifact and rejects eight mutated source/manifest variants; those variants are included in one engineering test.',
        'Independent source, worker, current station and retained original reference-response observations carry explicit timestamps and freshness. Current registration/owner/epoch is separate from a recently valid reply and from interface availability.',
        'The original supported sixty-second heartbeat retains a 150-second window; missing request/response provenance and expired evidence cannot yield a qualified response-health source link.',
        'Scoped original problem projections keep the first cause separate from cleanup/recovery, deduplicate repeated reads and explicitly record NotConfigured delivery with zero external attempts.',
        'Persisted bounded committed trace identity sets survive restart, retain exact same-filter/principal/revision/page-size binding, exclude late lower-identity commits and expose current retention gaps.',
        'A guarded negative duplicated-legacy-row fixture exercises the 4,096 selected-identity truncation and exact pagination bound while its corrupted original run remains Blocked; these added rows are not claimed as native exchanges.',
        'Metadata allocation is serialized and bounded; concurrent allocation at the ceiling returns one retryable capacity error without silent eviction. Raw query text is excluded from preview access logs and query metadata.',
        'Only unique original same-run/epoch request provenance permits related links and latency; ambiguous and legacy correlations withhold both.',
        'One SQL observation keeps run gate, required comparisons, inventory and diagnostics consistent; an actual paused read racing a required-check deletion cannot combine old qualification with new missing work.',
        'A repeatable report transaction keeps run/frames and export authorization/audit consistent across an actual frame-pruning interleaving, with an additional real-wall expiry guard.',
        'Actual native API/JSON/parsed JUnit/native CLI cover Passed, Failed, Skipped, Cancelled, TimedOut, InfrastructureError, Inconclusive, cleanup uncertainty and current evidence loss/expiry. Exit 0 qualifies; 1 is an obtained blocked result; 2 is retrieval/contract/watch failure.',
        'Six malformed/unqualified success responses from a disposable loopback producer are rejected by the actual native CLI; no product passing run is persisted by that negative fixture.',
        'Export scope/Viewer denial, owned API outage, audit rollback, XML escaping and compatible catalog/schema metadata are qualified.',
        'First durable termination state/reason/time is retained across late cleanup cancellation and actual owned worker loss, with separate cleanup/recovery observations.',
        'Eight actual pending protocol boundaries, assertion-store cancellation, owner/scope/Viewer denial and repeat cancellation preserve committed comparisons and prevent further normal dispatch.',
        'Two real elapsed thirty-second cleanup tests enforce a single budget across stop, status and closure; missing acknowledgment cannot pass, uncertain stop is not replayed and capacity is reclaimed.',
        'Owned held-capture native transport fixture closes under its remaining deadline, prevents late request transmission and reuses the same failed closure result without persisting any passing product run.',
        'Additive migration preserves original legacy fields and leaves unavailable termination metadata null. API, native CLI, reports and events agree on the first cause and separate worker-loss recovery.',
        'Immutable required assertion IDs, expected comparisons, authored steps and exact retained step evidence are sealed in admission and validated against committed case records.',
        'Observed mismatches are Failed. An actual native empty optional Stop response is Inconclusive through the production comparison store, with four unexecuted planned checks remaining explicit and the fixture run InfrastructureError/Blocked.',
        'Explicit empty selection is durably Skipped/Blocked with no socket, no executing/online reservation, no invented comparison and consistent JSON/JUnit/native CLI/events.',
        'Missing required rows, substituted identities with unchanged counts, duplicate identities and wrong-step/foreign evidence cannot satisfy current qualification. Historical execution/verdicts remain unchanged.',
        'Cancellation preserves committed comparisons and projects missing required work. Bounded owned cleanup is distinguished from authored stop evidence.',
        'The database and coordinator both enforce the approved run wall budget. Controlled aging at active work and after the final action/comparison cannot produce a passing run, even when all comparisons passed.',
        'Actual production capture/comparison helpers reject late writes against an already terminal owned run; terminal cancellation cannot rewrite its original result/time.',
        'Migration 033 retains legacy snapshot/boolean values and leaves missing typed identities/applicability explicitly unavailable. Expiry blocks current evidence without retroactively failing the original comparisons.',
        'Complete suite authoring, charging, reference, station, wire, retention, privacy, authority, isolation, client and documentation regressions.'],
      'limitations':['Health freshness and owner-loss boundaries use controlled metadata ages only in disposable databases; they do not claim a real 150-second benchmark. The separate station regression exercises the real supported sixty-second heartbeat.',
        'The internal reference still validates the fixed sixty-second boot interval; no arbitrary external heartbeat negotiation or physical uptime is enabled.',
        'External operational alert routing/provider credentials remain deferred under D11. No configured external delivery or retry/receipt qualification is claimed.',
        'Owned local native macOS ARM64/Perry/PostgreSQL and the selected internal OCPP 1.6 subset only.',
        'Run-deadline boundary tests age only disposable recorded start times; they do not claim a real five-minute elapsed benchmark. The separate station regression still exercises a real sixty-second interval.',
        'The inconclusive fixture uses an owned native peer emitting a legitimate empty optional response and the production capture/comparison store; it does not claim a complete passing authored workflow.',
        'Two private native classification modes are included in the engineering tests, not added again to the standalone native assertion count.',
        'The two cleanup timeout cases observe real thirty-second wall time. Controlled run/lease aging is limited to disposable fixture rows. Focused rendered review and whole-release accessibility/SCN/AC/DX acceptance remain separate.']}
    path=ROOT/'docs/planning/evidence/dev026-report-manifests.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
