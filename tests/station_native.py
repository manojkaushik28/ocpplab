"""Complete native safe-boot retry matrix using actual owned loopback sockets."""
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
MODES=['retry','failure','cancel','deny-after-open','deadline','pending','rejected','closed-idle']
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def sources():return {name:sha(ROOT/name) for name in ['apps/api/station_connection.ts','apps/api/station-qualification.ts','apps/api/reference_csms.ts','apps/api/ocpp16.ts','tests/station_native.py']}
def main():
    before=sources();report={'task':'DEV-017','startedAt':datetime.now(timezone.utc).isoformat(),'passed':False,'sources':before,'nativeBuild':verify_native(ROOT/'.local/native/station-qualification'),'cases':[]}
    try:
        for mode in MODES:
            r=subprocess.run([str(ROOT/'.local/native/station-qualification')],cwd=ROOT,env=dict(os.environ,LAB_MODE='local',LAB_STATION_CASE=mode),capture_output=True,text=True,timeout=10)
            if r.returncode:raise RuntimeError('Native station case failed: '+mode)
            value=json.loads(r.stdout)
            if not value['passed'] or value['mode']!=mode or not value['closed'] or not value['noTransactionReplay']:raise RuntimeError('Incomplete native station evidence: '+mode)
            report['cases'].append(value);print(mode+' passed',flush=True)
        if sources()!=before:raise RuntimeError('Native station sources changed during execution.')
        report.update(passed=True,completeSelection=True,checks=len(MODES))
    finally:
        report['finishedAt']=datetime.now(timezone.utc).isoformat();(ROOT/'.local/qualification/dev017-station-native.json').write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__':main()
