#!/usr/bin/env python3
"""Reproduce bounded DEV-014 native model contracts and history qualification."""
import argparse
from datetime import datetime,timezone
import json
from pathlib import Path
import re
import subprocess
import sys
import qualify_retention
from build_artifacts import verify_native
from qualification_results import test_count,catalog_revision
ROOT=Path(__file__).resolve().parents[1]
sha=qualify_retention.sha
def sources():
    result=qualify_retention.sources()
    for name in ['scripts/qualify_models.py','tests/model_revisions_test.py','apps/console/catalog.ts','apps/console/client.ts','scripts/qualification_results.py']:result[name]=sha(ROOT/name)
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
    steps=[('types',['npm','run','typecheck'],None),('models',[sys.executable,'tests/model_revisions_test.py'],10),('retention',[sys.executable,'tests/retention_recovery_test.py'],5),('privacy',[sys.executable,'tests/evidence_redaction_test.py'],9),('jobs',[sys.executable,'tests/job_recovery_test.py'],12),
      ('capacity',[sys.executable,'tests/capacity_reservations_test.py'],7),('mixed-admission',[sys.executable,'tests/capacity_identity_test.py'],1),
      ('targets',[sys.executable,'tests/targets_policy_test.py'],6),('upgrade',[sys.executable,'tests/authority_upgrade_test.py'],2),
      ('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py','-v'],30),
      ('authority',[sys.executable,'tests/identity_lifecycle_test.py'],13),('identity',[sys.executable,'tests/identity_integration.py'],8),
      ('workspace',[sys.executable,'tests/workspace_isolation_test.py'],7),('replay',[sys.executable,'tests/control_contracts_test.py'],5),
      ('lifecycle',[sys.executable,'tests/workspace_lifecycle_test.py'],4),('assistant',[sys.executable,'tests/assistant_api_test.py'],8),
      ('docs',['npm','run','docs:build'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],45),
      ('viewer',[sys.executable,'-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,count in steps:
        log=ROOT/'.local'/('dev014-qualification-'+name+'.log')
        with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=300)
        if result.returncode:raise RuntimeError('Failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),count)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)})
        print(name+' passed',flush=True)
    if sources()!=before:raise RuntimeError('Evidence qualification inputs changed during execution.')
    report={'task':'DEV-014','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':builds,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'migration':'028_model_revisions.sql',
      'catalogRevision':catalog_revision(ROOT),'releasedOperations':len(json.loads((ROOT/'packages/clients/parity.json').read_text())),
      'coverage':['Explicit one-EVSE/one-connector mapping and kW units, local AC/DC/Custom compatibility and bounded vendor/model/firmware metadata.',
        'Actual native internal OCPP runs exercise valid AC/DC/custom profiles and original validated boot metadata; no physical electrical interoperability claim.',
        'Invalid/duplicate topology, incompatible local connector profiles, mixed units/power and invalid metadata cause zero revision/transport side effects.',
        'Database update immutability, serialized family revisions, original parent lineage and same-key retry prevent silent revision changes.',
        'Admission seals original configuration and scoped fingerprint; a new family revision leaves station references and actual run/report snapshots unchanged.',
        'Queued model substitution, altered admitted model content/metadata and unsealed old queues send zero frames. Active corruption stops normal dispatch but permits only owned transaction cleanup.',
        'Migration preserves legacy configuration/snapshots and frozen flat request keys; unchanged legacy requests resolve their original committed response.',
        'Native CLI shares model DTOs; generated clients compile current catalog source directly; historical client revisions remain explicit and tested.',
        'Existing retention/privacy/job/capacity/identity/assistant/event/client/storage/documentation regressions.'],
      'limitations':['Pinned native macOS ARM64/local PostgreSQL stack and owned internal reference only.',
        'The connector compatibility matrix describes selected local simulator profiles, not universal physical connector interoperability or OCPP certification.',
        'Only one EVSE and connector mapping are enabled. Electrical dynamics, fleet topology, external/physical devices and other protocol profiles belong to later tasks.',
        'Legacy runtime normalization is labeled and does not rewrite original configuration or invent historical parent lineage. Missing/unsafe model snapshots require fresh admission.',
        'Complete model create/revise/detail/select accessibility, actual zoom and whole-release SCN/AC/DX acceptance retain their separate review status.']}
    path=ROOT/'docs/planning/evidence/dev014-model-revisions.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
