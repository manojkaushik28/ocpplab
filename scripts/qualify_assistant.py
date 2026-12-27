#!/usr/bin/env python3
"""Qualify native ADK JS adapters and scoped API jobs with loopback-only fixtures."""
import argparse
from datetime import datetime,timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from build_artifacts import verify_native
from qualification_results import test_count

ROOT=Path(__file__).resolve().parents[1]
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def inputs():
    paths=[ROOT/'scripts/qualification_results.py',ROOT/'package.json',ROOT/'package-lock.json',Path(__file__).resolve(),ROOT/'scripts/build_assistant.py',ROOT/'tests/assistant_js_native_test.py',ROOT/'tests/assistant_api_test.py',ROOT/'tests/native_api_test.py']
    for directory in ['apps/api','apps/assistant-js','apps/console','packages/contracts']:
        paths += [p for p in (ROOT/directory).rglob('*') if p.suffix in ('.ts','.mjs','.sql')]
    return {str(p.relative_to(ROOT)):digest(p) for p in sorted(set(paths))}
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--build',action='store_true');args=parser.parse_args()
    before=inputs()
    if args.build:
        for command in [['npm','run','api:build'],['npm','run','assistant:build']]:subprocess.run(command,cwd=ROOT,check=True)
    for binary in ['control-api','assistant-worker']:verify_native(ROOT/'.local/native'/binary)
    records=[]
    for name,path in [('native-worker','tests/assistant_js_native_test.py'),('native-api','tests/assistant_api_test.py')]:
        log=ROOT/'.local'/('assistant-qualification-'+name+'.log')
        command=[sys.executable,path]
        with log.open('w') as stream:r=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=180)
        if r.returncode:raise RuntimeError('Qualification failed: '+str(log.relative_to(ROOT)))
        count=test_count(log.read_text(),6)
        records.append({'name':name,'command':command,'tests':count,'exitCode':r.returncode,'log':str(log.relative_to(ROOT)),'logSha256':digest(log)})
        print(name+' passed',flush=True)
    if before!=inputs():raise RuntimeError('Qualification source changed. Repeat against stable inputs.')
    manifests={name:json.loads((ROOT/'.local/native'/f'{name}.build.json').read_text()) for name in ['control-api','assistant-worker']}
    result={'tasks':['DEV-096','DEV-097'],'checkpoint':'Native ADK JS provider adapters and private read-only environment insight jobs',
      'qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'checks':records,'builds':manifests,
      'sdk':'@google/adk 2.7.0','bundleSha256':digest(ROOT/'.local/assistant/agent-bundle.mjs'),
      'providersExercised':['OpenAI-compatible HTTP shape','Gemini generateContent HTTP shape','Anthropic messages HTTP shape'],
      'scope':['Real official ADK orchestration in a native Perry worker.','Protected temporary configurations and original loopback HTTP fixtures; owner configuration untouched.','Response byte bounds with and without Content-Length, redirect denial, timeout, rate-limit and worker termination.','Actual failed local OCPP run -> constrained redacted facts -> model fixture -> validated citations.','Same environment ID in another workspace contains foreign sentinel observations and remains excluded.','Owner-private turns, invalid/foreign references, No data, redaction, expiry, cancellation, membership revocation, local capacity, archive guard and lost-worker restart without model-call replay.'],
      'limitations':['No hosted model/provider credentials or real workspace evidence used.','No claim of hosted provider/model quality, compatibility, latency, cost or retention policy.','API dispatch/revocation fixtures use explicit development identities; broader real Keycloak behavior is separately covered by the core integration suite.','Interactive browser accessibility and full SCN/AC/DX acceptance remain open.','Private human R2 routes are not advertised as SDK/MCP service-credential operations.','Full conversation history/budgets, advanced fleet data and confirmed operator writes remain separate unfinished tasks.']}
    target=ROOT/'docs/planning/evidence/adk-js-worker-and-api.json';target.write_text(json.dumps(result,indent=2)+'\n');print('Recorded '+str(target.relative_to(ROOT)))
if __name__=='__main__':
    try:main()
    except (RuntimeError,ValueError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
