"""Qualify a frozen private native validator build without activating OCPP actions."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,platform,subprocess,sys
from urllib.request import urlopen
from build_artifacts import verify_native,verify_site
from qualification_results import test_count
import ocpp201_schema_guard as guard

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'.local/ocpp201-runtime'
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()

def source_pins():
    names={'package.json','package-lock.json','tsconfig.json'}
    for directory in ['apps','packages','scripts','tests','tools']:
        for path in (ROOT/directory).rglob('*'):
            if path.is_file() and path.suffix in ['.ts','.js','.mjs','.json','.py','.sql','.css','.txt'] and 'node_modules' not in path.parts and '__pycache__' not in path.parts:
                names.add(str(path.relative_to(ROOT)))
    return {name:sha(ROOT/name) for name in sorted(names)}

def main():
    guard.inspect(ROOT,ROOT/'tools/ocpp201-validator/package-lock.json')
    build=json.loads((BASE/'work/build-inputs.json').read_text())
    native=verify_native(BASE/'native-validator')
    assert build.get('freshDependenciesInstalled') is True,'Qualify a clean --install-deps --native build.'
    assert native['binary_sha256']==build['nativeSha256'] and native['entrypoint']=='apps/api/ocpp201-validator-qualification.ts'
    assert all(sha(ROOT/name)==digest for name,digest in {**build['sourcePins'],**build['nativeInputPins']}.items()),'Validator build inputs changed.'
    protected=json.loads((ROOT/'.local/dev039/protected-after-model-selection.json').read_text())
    assert all((sha(Path(path)) if Path(path).exists() else None)==digest for path,digest in protected.items()),'Protected owner configuration changed; preserve and review.'
    previous=json.loads((ROOT/'docs/planning/evidence/dev053-test-tariffs.json').read_text())
    normal={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab','reference-qualification']}
    assert all(record==previous['nativeBuilds'][name] for name,record in normal.items()),'The qualified normal binaries changed.'
    verify_site(ROOT/'dist');site=sha(ROOT/'dist/site-manifest.json');assert site==previous['siteManifestSha256']
    sources=source_pins();checks=[]
    commands=[
        ('types',['node_modules/.bin/tsc','--noEmit'],None),
        ('unit',['python3','-m','unittest','discover','-s','tests','-p','test_*.py'],79),
        ('private-corpus',['python3','scripts/ocpp201_validator_corpus.py'],None),
        ('source-and-startup',['python3','tests/ocpp201_validator_guard_test.py'],28),
        ('typed-validation',['python3','tests/ocpp201_validation_test.py'],8),
        ('publication-boundary',['python3','tests/ocpp201_publication_test.py'],14),
        ('candidate-inventory',['python3','tests/ocpp201_candidate_test.py'],11),
        ('legacy-charging',['python3','tests/charging_lifecycle_test.py'],16),
        ('client-generation',['python3','scripts/generate_clients.py','--check'],None),
        ('site-and-routes',['python3','scripts/check.py','--http'],None),
        ('documentation',['npm','exec','--ignore-scripts','--yes','--package=npm@10.8.2','--','npm','run','docs:build'],None),
        ('viewer',['python3','-m','unittest','discover','-s','docs/_viewer','-p','test_*.py'],11)]
    for name,command,minimum in commands:
        path=BASE/'work'/('qualification-'+name+'.log')
        with path.open('w') as log:completed=subprocess.run(command,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,timeout=300)
        if completed.returncode:raise RuntimeError('Failed '+str(path.relative_to(ROOT)))
        text=path.read_text();count=test_count(text,minimum)
        if 'skipped=' in text:raise RuntimeError('A required qualification skipped checks: '+name)
        checks.append({'name':name,'command':command,'tests':count,'exitCode':0,'log':str(path.relative_to(ROOT)),'logSha256':sha(path)});print(name+' passed',flush=True)
    assert sources==source_pins(),'Qualification sources changed.'
    assert native==verify_native(BASE/'native-validator') and normal=={name:verify_native(ROOT/'.local/native'/name) for name in normal},'Native binaries changed.'
    verify_site(ROOT/'dist');assert site==sha(ROOT/'dist/site-manifest.json')
    assert all(sha(ROOT/name)==digest for name,digest in {**build['sourcePins'],**build['nativeInputPins']}.items()),'Validator inputs changed.'
    assert all((sha(Path(path)) if Path(path).exists() else None)==digest for path,digest in protected.items())
    guard.inspect(ROOT,ROOT/'tools/ocpp201-validator/package-lock.json')
    # Deterministic generation tests reproduce the same bytes but write a shorter
    # summary. Keep the actual clean native build's provenance, never infer it.
    (BASE/'work/build-inputs.json').write_bytes(guard.canonical(build))
    corpus=json.loads((BASE/'corpus/manifest.json').read_text());assert corpus['cases']==1844 and corpus['selectedPairCases']==858
    events=json.loads((BASE/'test-events.json').read_text());cold=[row for row in events if row['kind']=='native-cold-start'];refusals=[row for row in cold if row['exitCode']==2]
    assert all(row['validationInvoked'] is False for row in refusals)
    manifest=json.loads((BASE/'artifacts/build-manifest.json').read_text());assert manifest['phase']=='validator-only' and manifest['protocolActionsEnabled'] is False
    health=None
    with urlopen('http://127.0.0.1:8792/health/live',timeout=10) as response:health=json.load(response)
    assert health['protocolExecution']=='Internal OCPP 1.6J subset'
    report={'task':'DEV-044','qualifiedAt':datetime.now(timezone.utc).isoformat(),'status':'Passed tracked independent native validator qualification','scope':'Private pinned-baseline validator and typed context/diagnostic boundary only; no protocol action execution or API adapter integration.',
        'host':{'os':platform.system(),'architecture':platform.machine()},'sources':sources,'nativeBuild':native,'buildId':build['buildId'],'manifestSha256':build['manifestSha256'],'privateBundleSha256':build['bundleSha256'],'dependencyLockSha256':guard.LOCK_SHA,'cleanDependenciesInstalled':True,'baselineId':guard.BASELINE,'approvedActionNames':guard.ACTIONS,'guardedSchemas':128,'guardedLocalReferences':667,'checks':checks,'totalTests':sum(row['tests'] or 0 for row in checks),'nativePinnedSchemaChecks':1844,'selectedPairSchemaChecks':858,'guardTestNativeColdStarts':len(cold),'guardTestNativeBoundaryRefusals':len(refusals),'allGuardStartupRefusalsBeforeValidation':True,'trackedBuildIntegration':'Passed','apiAdapterIntegration':'Not run','protocolActionsExecuted':False,'fullDraft06Support':False,'fullProtocolSupport':False,'privateCorpusMetadata':corpus,'privateCorpusEvidenceSha256':sha(BASE/'corpus/manifest.json'),'artifactFiles':len(manifest['files']),'normalBinariesUnchanged':True,'normalSiteManifestSha256':site,'normalLiveHealth':health,'protectedConfigurationUnchanged':True,
        'limitations':['Finite pinned-schema vocabulary only; the historical general draft-06 reference-sibling semantic discrepancy remains outside the guarded vocabulary. No general draft-06/full RFC 3339/full protocol/certification claim.','Generated normative code and originals remain private; publication guard is finite and cannot recognize every arbitrary transformation or unsupported encoding. No public redistribution approval.','Trusted native binary and owned local filesystem assumed. Concurrent filesystem replacement races and full dependency supply-chain attestation are not established.','Native class verifies anchored artifacts at construction/explicit recheck; service admission/dispatch lifetime, policy revocation, baseline-qualified persistence/capture/authoring and five-action execution still require DEV-045 integration.','Schema-valid payload overlap does not infer a negotiated version. Typed explicit context checks are distinct from an actual network/subprotocol lifetime test.','Generic native compression feasibility is separate: fragmentation, invalid UTF-8/queue/backpressure/connection lifetime and full OCPP role qualification remain pending.','Normal API stays the qualified DEV-053 OCPP 1.6J subset; owner/provider/physical/external/hosted activation and full release/accessibility acceptance remain separate.']}
    (ROOT/'docs/planning/evidence/dev044-native-validator.json').write_text(json.dumps(report,indent=2)+'\n');print('Recorded tracked DEV-044 validator: '+str(report['totalTests'])+' tests; 1844 separate native schema checks.',flush=True)

if __name__=='__main__':
    try:main()
    except (RuntimeError,AssertionError,OSError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
