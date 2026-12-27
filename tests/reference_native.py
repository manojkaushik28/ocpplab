"""Execute all original owned native reference modes; no external endpoints."""
from datetime import datetime,timezone
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from build_artifacts import verify_native
MODES={'profiles':6,'errors':70,'delays':7,'atomic':1,'isolation':1,'clocks':1,'close-delay':1,'timeout':1,'unsupported':1}
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def sources():return {name:sha(ROOT/name) for name in ['apps/api/reference_csms.ts','apps/api/reference-qualification.ts','apps/api/ocpp16.ts','packages/contracts/reference.ts','tests/reference_native.py','docs/standards/ocpp16-baseline-candidate.json']}
def main():
    before=sources();build=verify_native(ROOT/'.local/native/reference-qualification');checks=[]
    report={'task':'DEV-016','passed':False,'startedAt':datetime.now(timezone.utc).isoformat(),'sources':before,'nativeBuild':build,'modes':checks}
    try:
        for mode,count in MODES.items():
            result=subprocess.run([str(ROOT/'.local/native/reference-qualification')],cwd=ROOT,env=dict(os.environ,LAB_MODE='local',LAB_REFERENCE_CASE=mode),capture_output=True,text=True,timeout=35)
            if result.returncode:raise RuntimeError('Native reference case failed: '+mode)
            value=json.loads(result.stdout)
            if value['passed'] is not True or value['mode']!=mode or len(value['checks'])!=count:raise RuntimeError('Incomplete reference case: '+mode)
            checks.append(value);print(mode+': '+str(count)+' native checks passed',flush=True)
        if sources()!=before:raise RuntimeError('Reference source changed during execution.')
        report.update(passed=True,checks=sum(len(r['checks']) for r in checks),completeSelection=True)
    finally:
        report['finishedAt']=datetime.now(timezone.utc).isoformat();path=ROOT/'.local/qualification/dev016-reference-native.json';path.parent.mkdir(exist_ok=True,parents=True);path.write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__':main()
