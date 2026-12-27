"""Build the exact selected schemas privately; never activate a protocol adapter."""
from pathlib import Path
import argparse,hashlib,json,os,shutil,subprocess,sys
import ocpp201_schema_guard as guard

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'.local/ocpp201-runtime'
DEPS=ROOT/'.local/ocpp201-build/deps'
TOOL=ROOT/'tools/ocpp201-validator'
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()

def private_directory(path):
    relative=path.relative_to(ROOT)
    for n in range(1,len(relative.parts)+1):
        parent=ROOT/Path(*relative.parts[:n])
        if parent.is_symlink() or parent.exists() and (not parent.is_dir() or parent.stat().st_uid!=os.getuid()):
            raise RuntimeError('Private validator directories must be regular and owned.')
    path.mkdir(parents=True,mode=0o700,exist_ok=True);path.chmod(0o700)

def dependency_context(install):
    private_directory(DEPS)
    for name in ['package.json','package-lock.json']:
        target=DEPS/name
        if target.is_symlink() or target.exists() and not target.is_file():raise RuntimeError('A private dependency input is not regular.')
        target.write_bytes((TOOL/name).read_bytes());target.chmod(0o600)
    modules=DEPS/'node_modules'
    if modules.is_symlink():raise RuntimeError('Private build dependencies cannot resolve through a shared directory.')
    if install:
        cache=ROOT/'.local/ocpp201-build/npm-cache';private_directory(cache)
        with (BASE/'work/npm-ci.log').open('w') as log:
            result=subprocess.run(['npm','ci','--prefix',str(DEPS),'--ignore-scripts','--no-audit','--no-fund','--cache',str(cache)],cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,timeout=180)
        if result.returncode:raise RuntimeError('Pinned private npm ci failed; inspect its owned log.')
    if not modules.is_dir():raise RuntimeError('Run this build with --install-deps to prepare its isolated build-only dependency context.')

def prepare(workspace=ROOT,guard_only=False,install_deps=False):
    result=guard.inspect(workspace,TOOL/'package-lock.json')
    if guard_only:return {'ok':True,'schemas':128,'generationInvoked':False,'protocolActionsEnabled':False}
    if Path(workspace).resolve()!=ROOT:raise RuntimeError('Generation uses this checkout. Use --guard-only for a separate artifact inventory.')
    source_names=[
        'scripts/ocpp201_schema_guard.py','scripts/ocpp201_candidate.py','scripts/build_ocpp201_validator.py',
        'scripts/build_native.py','scripts/runtime_compat.py','scripts/build_artifacts.py','scripts/standards_guard.py',
        'tools/ocpp201-validator/generate.mjs','tools/ocpp201-validator/package.json',
        'apps/api/ocpp201_validation.ts','apps/api/ocpp201-private.d.ts','apps/api/ocpp201-validator-qualification.ts',
        'package.json','package-lock.json','tsconfig.json']
    source_paths=[ROOT/name for name in source_names]
    if any(path.is_symlink() or not path.is_file() for path in source_paths):raise RuntimeError('Reviewed validator build sources are incomplete or not regular.')
    source_pins={name:sha(ROOT/name) for name in source_names}
    intended={'private-validations.js','dependency-lock.json'}
    intended.update('schemas/'+row['name'] for row in result['schemas'])
    intended.update('sources/'+name.replace('/','__') for name in source_names)
    intended.update('receipts/'+Path(relative).name for relative,_ in result['documents'])
    intended.update('archives/'+row['archive'] for row in result['verifiedArchives'])
    for directory in [BASE,BASE/'work',BASE/'runtime',BASE/'artifacts',*[BASE/'artifacts'/name for name in ['schemas','sources','archives','receipts']]]:private_directory(directory)
    artifacts=BASE/'artifacts'
    if any(path.is_symlink() for path in artifacts.rglob('*')) or any(path.is_symlink() for path in (BASE/'runtime').rglob('*')):raise RuntimeError('A private generated artifact is a symlink.')
    existing={str(path.relative_to(artifacts)) for path in artifacts.rglob('*') if path.is_file() and path.name!='build-manifest.json'}
    if not existing.issubset(intended):raise RuntimeError('Unexpected private build artifacts require review before replacement.')
    dependency_context(install_deps)
    for schema in result['schemas']:
        path=artifacts/'schemas'/schema['name'];path.write_bytes(schema['content']);path.chmod(0o600)
    metadata=[{key:row[key] for key in ['name','bytes','sha256','id','draft']} for row in result['schemas']]
    (BASE/'work/generation-input.json').write_bytes(guard.canonical(metadata))
    with (BASE/'work/generation.log').open('w') as stream:
        generated=subprocess.run(['node',str(TOOL/'generate.mjs')],cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=120)
    if generated.returncode:raise RuntimeError('Private generation failed; inspect its owned log.')
    if source_pins!={name:sha(ROOT/name) for name in source_names}:raise RuntimeError('Reviewed sources changed during private generation.')
    generation=json.loads((BASE/'work/generation.json').read_text())
    shutil.copyfile(TOOL/'package-lock.json',artifacts/'dependency-lock.json')
    for name in source_names:shutil.copyfile(ROOT/name,artifacts/'sources'/name.replace('/','__'))
    for relative,expected in result['documents']:
        target=artifacts/'receipts'/Path(relative).name;target.write_bytes((ROOT/relative).read_bytes())
        if sha(target)!=expected:raise RuntimeError('A selected receipt changed during build.')
    for archive in result['verifiedArchives']:
        source=ROOT/'.local/standards/ocpp201-candidate'/archive['archive'];target=artifacts/'archives'/archive['archive'];shutil.copyfile(source,target)
        if sha(target)!=archive['sha256']:raise RuntimeError('An original archive changed during build.')
    actual={str(path.relative_to(artifacts)) for path in artifacts.rglob('*') if path.is_file() and path.name!='build-manifest.json'}
    if actual!=intended:raise RuntimeError('The private build contains an unexpected or missing artifact.')
    files=[]
    for path in sorted(artifacts.rglob('*')):
        if path.is_file() and path.name!='build-manifest.json':
            path.chmod(0o600);files.append({'path':str(path.relative_to(artifacts)),'bytes':path.stat().st_size,'sha256':sha(path)})
    if len(files)>160:raise RuntimeError('Private artifact inventory exceeds the reviewed runtime bound.')
    body={'revision':'local-ocpp201-private-build@1','phase':'validator-only','baselineId':result['baselineId'],'guardRevision':result['guardRevision'],'candidateManifestSha256':result['candidateManifestSha256'],'baselineReceiptSha256':result['baselineReceiptSha256'],'actionReceiptSha256':result['actionReceiptSha256'],'actions':result['actions'],'schemaCount':128,'localRefs':667,'keywordCounts':result['keywordCounts'],'dependencyLockSha256':result['dependencyLockSha256'],'generatorOptions':generation['options'],'generatorVersions':generation['versions'],'schemaInventory':metadata,'files':files,'sourcePins':source_pins,'protocolActionsEnabled':False,'privateGeneratedCode':True,'runtimeNodeService':False,'runtimeCompiler':False}
    build_id=hashlib.sha256(guard.canonical(body)).hexdigest();manifest={**body,'buildId':build_id};manifest_bytes=guard.canonical(manifest);manifest_sha=hashlib.sha256(manifest_bytes).hexdigest()
    (artifacts/'build-manifest.json').write_bytes(manifest_bytes)
    pins="// Private AOT authority; never read expected authority from runtime configuration.\nexport const EXPECTED_MANIFEST_SHA256="+json.dumps(manifest_sha)+";\nexport const EXPECTED_BUILD_ID="+json.dumps(build_id)+";\nexport const EXPECTED_MANIFEST_BYTES="+str(len(manifest_bytes))+";\n"
    (BASE/'runtime/pinned_build.js').write_text(pins);(BASE/'runtime/pinned_build.js').chmod(0o600)
    summary={'ok':True,'buildId':build_id,'manifestSha256':manifest_sha,'bundleSha256':generation['bundle']['sha256'],'schemaCount':128,'files':len(files),'sourcePins':source_pins,'generationInvoked':True,'protocolActionsEnabled':False,'phase':'validator-only','freshDependenciesInstalled':install_deps}
    (BASE/'work/build-inputs.json').write_bytes(guard.canonical(summary))
    return summary

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--workspace',type=Path,default=ROOT);parser.add_argument('--guard-only',action='store_true');parser.add_argument('--install-deps',action='store_true');parser.add_argument('--native',action='store_true');args=parser.parse_args()
    if args.guard_only and (args.native or args.install_deps):parser.error('Guard-only neither installs dependencies nor compiles.')
    try:
        result=prepare(args.workspace,args.guard_only,args.install_deps)
        if args.native:
            names=['apps/api/ocpp201_validation.ts','apps/api/ocpp201-private.d.ts','apps/api/ocpp201-validator-qualification.ts','.local/ocpp201-runtime/runtime/private-validations.js','.local/ocpp201-runtime/runtime/pinned_build.js','.local/ocpp201-runtime/artifacts/build-manifest.json']
            pins={name:sha(ROOT/name) for name in names}
            command=[sys.executable,str(ROOT/'scripts/build_native.py'),'--source','apps/api/ocpp201-validator-qualification.ts','--output','.local/ocpp201-runtime/native-validator','--ocpp201-private']
            with (BASE/'work/native-build-driver.log').open('w') as stream:done=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=180)
            if done.returncode:raise RuntimeError('Native private validator compilation failed; inspect its owned log.')
            if pins!={name:sha(ROOT/name) for name in names} or result['sourcePins']!={name:sha(ROOT/name) for name in result['sourcePins']}:raise RuntimeError('Native validator inputs changed during compilation.')
            result['nativeSha256']=sha(BASE/'native-validator');result['nativeInputPins']=pins
            (BASE/'work/build-inputs.json').write_bytes(guard.canonical(result))
        print(json.dumps(result))
    except guard.GuardError as error:
        print(json.dumps({'ok':False,'code':error.code,'generationInvoked':False}));sys.exit(2)
    except (RuntimeError,OSError,subprocess.SubprocessError) as error:
        print(str(error),file=sys.stderr);sys.exit(1)
