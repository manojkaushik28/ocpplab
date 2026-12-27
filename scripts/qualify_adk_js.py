#!/usr/bin/env python3
"""Compile and execute the official ADK JavaScript SDK under native Perry, offline."""
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from build_native import llvm_environment

ROOT=Path(__file__).resolve().parents[1]
PROBE=ROOT/'scripts/qualification/adk-native'

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    env=dict(os.environ)
    node=shutil.which('node')
    if not node:raise RuntimeError('Use the supported project development Node toolchain.')
    env['PATH']=str(Path(node).parent)+os.pathsep+env.get('PATH','')
    generated=PROBE/'.local';generated.mkdir(exist_ok=True)
    local=ROOT/'.local';local.mkdir(exist_ok=True)
    if not (PROBE/'node_modules/.bin/esbuild').is_file():
        raise RuntimeError('Install isolated pinned dependencies with npm ci --ignore-scripts in scripts/qualification/adk-native using the supported Node toolchain.')
    logs=[]
    def execute(label,command,cwd,environment,timeout):
        path=local/('adk-js-'+label+'.log');logs.append(path)
        with path.open('w') as stream:
            result=subprocess.run(command,cwd=cwd,env=environment,stdout=stream,stderr=subprocess.STDOUT,timeout=timeout)
        if result.returncode:raise RuntimeError(f'{label} failed; see {path.relative_to(ROOT)}')
        print(label+' passed',flush=True)
        return path.read_text()
    oracle=execute('oracle',[node,'--input-type=module','-e',"import {offlineRun} from './bridge.mjs';console.log(await offlineRun());"],PROBE,env,60)
    execute('bundle-build',[str(PROBE/'node_modules/.bin/esbuild'),'bridge.mjs','--bundle','--platform=browser','--format=esm','--target=es2022','--keep-names','--outfile=.local/bridge-bundle.mjs'],PROBE,env,60)
    native=local/'native/adk-js-bundle';native.parent.mkdir(exist_ok=True)
    compile_env,llvm=llvm_environment()
    compiler=ROOT/'node_modules/.bin/perry'
    execute('bundle-native-build',[str(compiler),'compile',str(PROBE/'bundle-entry.ts'),'--no-codegen','-o',str(native)],PROBE,compile_env,900)
    actual=execute('bundle-native',[str(native)],ROOT,env,60)
    expected={'framework':'Google ADK JavaScript','answer':'Authorized fixture evidence only.','networkRequests':0}
    for label,value in [('reference',oracle),('native',actual)]:
        if json.loads(value.strip().splitlines()[-1])!=expected:raise RuntimeError(label+' did not satisfy the offline contract.')
    sources=['scripts/qualification/adk-native/'+name for name in ['package.json','package-lock.json','bridge.mjs','bundle-entry.ts']]
    report={'task':'DEV-096','checkpoint':'D01 native JavaScript orchestration compatibility only','qualifiedAt':datetime.now(timezone.utc).isoformat(),
      'sdk':'@google/adk 2.7.0','bundler':'esbuild 0.28.2, browser ESM, no minification, keep names',
      'compiler':subprocess.check_output([str(compiler),'--version'],text=True).strip(),'llvm':llvm,
      'sources':{name:digest(ROOT/name) for name in sources},'bundleSha256':digest(generated/'bridge-bundle.mjs'),'binarySha256':digest(native),
      'result':expected,'logs':{str(path.relative_to(ROOT)):digest(path) for path in logs},
      'limits':['Native macOS ARM64 offline agent/session/runner custom-model path only.','Fetch is prohibited and counted during the fixture run; no provider credentials are used.','Unbundled SDK module layout failed earlier; use the qualified single-bundle layout.','No live provider, evidence broker, fleet UI, cancellation or complete task/release acceptance is implied.','Node runs development bundling/reference checks only; no Python or Node product service.']}
    target=ROOT/'docs/planning/evidence/adk-js-native-compatibility.json'
    target.write_text(json.dumps(report,indent=2)+'\n')
    print('Recorded '+str(target.relative_to(ROOT)))

if __name__=='__main__':
    try:main()
    except (RuntimeError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
