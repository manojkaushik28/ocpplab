#!/usr/bin/env python3
"""Qualify generated discovery, native revisions and existing scoped clients."""
from datetime import datetime,timezone
import hashlib,json,subprocess,sys
from pathlib import Path
from build_artifacts import verify_native
from qualification_results import test_count
ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
 names=['packages/contracts/catalog.ts','packages/contracts/client_dispositions.json','apps/api/control_contracts.ts','scripts/generate_clients.py','scripts/qualify_client_discovery.py','tests/test_client_discovery.py','tests/catalog_discovery_test.py']
 before={name:sha(ROOT/name) for name in names};native={name:verify_native(ROOT/'.local/native'/name) for name in ['control-api','lab']};checks=[]
 for name,command,minimum in [('generated',['python3','scripts/generate_clients.py','--check'],None),('types',['node_modules/.bin/tsc','--noEmit'],None),('unit',[sys.executable,'-m','unittest','discover','-s','tests','-p','test_*.py'],70),('native-discovery',[sys.executable,'tests/catalog_discovery_test.py'],3),('control',[sys.executable,'tests/control_contracts_test.py'],5),('native-api',[sys.executable,'-m','unittest','discover','-s','tests','-p','native_api_test.py'],30),('identity-sdk-mcp',[sys.executable,'tests/identity_integration.py'],8)]:
  log=ROOT/'.local'/('dev036-qualification-'+name+'.log')
  with log.open('w') as stream:result=subprocess.run(command,cwd=ROOT,stdout=stream,stderr=subprocess.STDOUT,timeout=240)
  if result.returncode:raise RuntimeError('Failed '+str(log.relative_to(ROOT)))
  checks.append({'name':name,'command':command,'tests':test_count(log.read_text(),minimum),'exitCode':result.returncode,'log':str(log.relative_to(ROOT)),'logSha256':sha(log)});print(name+' passed',flush=True)
 assert before=={name:sha(ROOT/name) for name in names},'Affected source changed during qualification.'
 report={'task':'DEV-036','qualifiedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuilds':native,'checks':checks,'totalTests':sum(c['tests'] or 0 for c in checks),'catalogRevision':'local-v1.15','operations':37,'generatedArtifacts':{name:sha(ROOT/'packages/clients'/name) for name in ['operations.json','openapi.json','parity.json','typescript/src/operations.ts','python/evcharginglab/operations.py']},'coverage':['Actual generation checks drift without rewriting shipped output; duplicate IDs/routes, lifecycle contradictions and missing/extra reviewed dispositions refuse.','All 37 released operations have explicit UI, CLI, TypeScript, Python, read-only MCP and documentation dispositions.','Native API, unchanged native CLI and generated catalog are equal. Every advertised revision is actually exercised; local-v1.14 rejection was fixed by a shared revision list. Unsupported revision remains a typed 406 with request correlation.','Existing actual native control/status/error/replay and real verified-account/scoped SDK/MCP regressions pass.'],'limitations':['This is a bounded discovery checkpoint, not success/error equivalence for all 37 operations through every client.','Current UI disposition names a shipped renderer/behavior; it does not prove every UI state or accessible interaction.','CLI remains the unchanged qualified binary because its schema output is byte-semantically equal to the generated catalog.','Registry publication, hosted developer OAuth, confirmed MCP writes, new operation grants, model/external target activation and full release remain outside this checkpoint.']}
 path=ROOT/'docs/planning/evidence/dev036-client-discovery.json';path.write_text(json.dumps(report,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)),flush=True)
if __name__=='__main__':
 try:main()
 except (RuntimeError,AssertionError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
