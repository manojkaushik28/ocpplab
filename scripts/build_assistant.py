#!/usr/bin/env python3
"""Bundle the pinned official ADK JS SDK, then compile the read-only native worker."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from build_native import build
from build_artifacts import artifact_lock

ROOT=Path(__file__).resolve().parents[1]
def main():
    output=ROOT/'.local/assistant';output.mkdir(parents=True,exist_ok=True)
    env=dict(os.environ);node=shutil.which('node')
    if not node:raise RuntimeError('The project-supported development Node toolchain is required for bundling.')
    env['PATH']=str(Path(node).parent)+os.pathsep+env.get('PATH','')
    for package,version in [('@google/adk','2.7.0'),('esbuild','0.28.2')]:
        manifest=ROOT/'node_modules'/package/'package.json'
        if not manifest.is_file() or json.loads(manifest.read_text())['version']!=version:raise RuntimeError('Run npm ci for the pinned ADK build dependencies.')
    # Preserve all upstream legal comments; no SDK or node_modules patches.
    with artifact_lock(ROOT,'assistant-bundle'):
        subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),'apps/assistant-js/agent.mjs','--bundle','--platform=browser','--format=esm','--target=es2022','--keep-names','--outfile=.local/assistant/agent-bundle.mjs'],cwd=ROOT,env=env,check=True)
        build('apps/assistant-js/worker.ts','.local/native/assistant-worker')
    print('Built optional native ADK JavaScript worker; provider configuration unchanged.')
if __name__=='__main__':
    try:main()
    except (RuntimeError,ValueError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
