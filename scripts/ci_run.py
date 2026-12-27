#!/usr/bin/env python3
"""Provider-neutral local CI example: one explicit native admission and verified watch."""
import json,os,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
REQUIRED=['EVLAB_TOKEN','EVLAB_WORKSPACE_ID','EVLAB_ENVIRONMENT_ID','EVLAB_STATION_ID','EVLAB_SUITE_REVISION_ID','EVLAB_CI_PROVIDER','EVLAB_CI_PIPELINE_ID','EVLAB_CI_EXECUTION_ID','EVLAB_CI_COMMIT_SHA','EVLAB_CI_REQUEST_KEY']
def fail(code,message):
 print(json.dumps({'error':{'code':code,'message':message}}),file=sys.stderr);return 2

def main():
 if any(not os.environ.get(name) for name in REQUIRED):return fail('CI_CONFIG','Configure explicit context, input, trigger, original request key and a dedicated EVLAB_TOKEN in the CI secret environment. No keyring fallback was attempted.')
 try:seed=int(os.environ.get('EVLAB_CI_SEED','123'));seconds=int(os.environ.get('EVLAB_CI_TIMEOUT','120'))
 except ValueError:return fail('CI_CONFIG','Seed and timeout must be bounded integers.')
 if seed<0 or seed>2147483647 or seconds<1 or seconds>480:return fail('CI_CONFIG','Use seed 0–2147483647 and watch timeout 1–480 seconds.')
 body={'stationId':os.environ['EVLAB_STATION_ID'],'suiteRevisionId':os.environ['EVLAB_SUITE_REVISION_ID'],'seed':seed,'trigger':{'kind':'ci','provider':os.environ['EVLAB_CI_PROVIDER'],'pipelineId':os.environ['EVLAB_CI_PIPELINE_ID'],'executionId':os.environ['EVLAB_CI_EXECUTION_ID'],'commitSha':os.environ['EVLAB_CI_COMMIT_SHA']}}
 command=[str(ROOT/'.local/native/lab'),'runs','create','--workspace',os.environ['EVLAB_WORKSPACE_ID'],'--environment',os.environ['EVLAB_ENVIRONMENT_ID'],'--port',os.environ.get('EVLAB_API_PORT','8792'),'--file','-','--key',os.environ['EVLAB_CI_REQUEST_KEY'],'--wait','--timeout',str(seconds),'--output','json']
 try:
  result=subprocess.run(command,cwd=ROOT,input=json.dumps(body),text=True,capture_output=True,timeout=seconds+20)
 except subprocess.TimeoutExpired:return fail('CI_WAIT_UNCONFIRMED','The client wait stopped. The server run was not cancelled; inspect the original execution before retrying.')
 except OSError:return fail('CI_CLIENT_UNAVAILABLE','Build the native Perry CLI in this checkout before running this example.')
 sys.stdout.write(result.stdout);sys.stderr.write(result.stderr)
 return result.returncode if result.returncode in (0,1,2) else fail('CI_CLIENT_UNCONFIRMED','The native client stopped unexpectedly. Inspect the original execution before retrying.')
if __name__=='__main__':sys.exit(main())
