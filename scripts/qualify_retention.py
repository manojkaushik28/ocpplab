#!/usr/bin/env python3
"""Reproduce bounded DEV-013 native retention and recovery qualification."""
import argparse
from datetime import datetime,timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import qualify_evidence
from build_artifacts import verify_native
from qualification_results import test_count
ROOT=Path(__file__).resolve().parents[1]
sha=qualify_evidence.sha
def sources():
    result=qualify_evidence.sources()
    for name in ['scripts/qualify_retention.py','scripts/artifact_retention.py','scripts/dev_local.py','tests/retention_recovery_test.py','tests/test_artifact_retention.py']:result[name]=sha(ROOT/name)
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
    steps=[('types',['npm','run','typecheck'],None),('retention',[sys.executable,'tests/retention_recovery_test.py'],5),('privacy',[sys.executable,'tests/evidence_redaction_test.py'],9),('jobs',[sys.executable,'tests/job_recovery_test.py'],12),
      ('capacity',[sys.executable,'tests/capacity_reservations_test.py'],7),('mixed-admission',[sys.executable,'tests/capacity_identity_test.py'],1),
      ('targets',[sys.executable,'tests/targets_policy_test.py'],6),('upgrade',[sys.executable,'tests/authority_upgrade_test.py'],2),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),('assistant',[sys.executable,'tests/assistant_api_test.py'],8),
      ('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],45),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev013-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Evidence qualification inputs changed during execution.')
    report={'task':'DEV-013','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'migration':'027_retention_artifacts.sql',
      'coverage':['Seven-day expiry denies frames, JSON/JUnit exports, traces, sessions and source-bound AI answers before physical deletion.',
        'Environment-scoped atomic cleanup removes frame/check payloads, diagnostics and protocol references, persists metadata tombstones and purges derived model copies.',
        'Actual native API process kill during deletion rolls the sweep back; restart remains inaccessible to expired evidence and purges once.',
        '105 expired runs are processed in serialized batches of 100 and five; repeated sweeps preserve live/foreign evidence and the ninety-day audit boundary.',
        'Retained event cursors and pruning watermarks preserve explicit gaps; restored frame copies cannot revive expiry markers.',
        'Actual native model call loses its source mid-flight; no answer is published and the retained copy is purged.',
        'Private artifact journals precede dump bytes; bounded resumable cleanup, exact deadlines, ninety-day tombstones, symlink/content/ownership denial and interrupted deletion/creation are tested.',
        'Protected backup recovery validates a fresh manifest/hash and actually restores the old schema in an owned database; all privacy/job/identity/client regressions pass.'],
      'limitations':['Pinned local native runtime and owned disposable fault/provider/transport fixtures only; no application database fault injection.',
        'Metadata run summaries/configuration/check verdicts and tombstones are retained separately from evidence payloads. Historical outcomes never restore a current passing gate.',
        'Local JSON/JUnit exports are generated on request; there is no server-side export blob cache. Copies a user saves outside the platform are beyond service deletion control.',
        'Only journaled owned rollback dumps are automatically removed. Unrelated unmanaged files are counted and preserved; live database restoration remains an explicit recovery operation.',
        'Backup expiry is the earliest retained-data deadline, never later than seven days; expired/incomplete sources fail recovery checks. Automatic local tooling sweeps every sixty seconds.',
        'Full release acceptance and pending interactive UI checks remain separate.']}
    path=ROOT/'docs/planning/evidence/dev013-retention-recovery.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
