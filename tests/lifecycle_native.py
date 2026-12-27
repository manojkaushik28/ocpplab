"""Native decimal/protocol/session matrix over owned loopback sockets."""
from datetime import datetime,timezone
import hashlib,json,os,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from build_artifacts import verify_native
MODES={'decimal':20,'units':7,'projection':7,'repeat-identities':2,'concurrent':2}
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
    files=['packages/contracts/energy.ts','apps/api/session_evidence.ts','apps/api/reference_csms.ts','apps/api/ocpp16.ts','apps/api/evidence.ts','apps/api/lifecycle-qualification.ts','tests/lifecycle_native.py']
    before={n:sha(ROOT/n) for n in files};report={'task':'DEV-018','startedAt':datetime.now(timezone.utc).isoformat(),'passed':False,'sources':before,'nativeBuild':verify_native(ROOT/'.local/native/lifecycle-qualification'),'cases':[]}
    try:
        for mode,count in MODES.items():
            r=subprocess.run([str(ROOT/'.local/native/lifecycle-qualification')],cwd=ROOT,env=dict(os.environ,LAB_MODE='local',LAB_LIFECYCLE_CASE=mode),capture_output=True,text=True,timeout=15)
            if r.returncode:raise RuntimeError('Native lifecycle case failed: '+mode)
            value=json.loads(r.stdout)
            if not value['passed'] or value['mode']!=mode or value['assertions']!=count or value['meteringRevision']!='local-energy-register@1':raise RuntimeError('Incomplete native lifecycle evidence: '+mode)
            report['cases'].append(value);print(mode+' passed',flush=True)
        if {n:sha(ROOT/n) for n in files}!=before:raise RuntimeError('Native lifecycle sources changed during execution.')
        report.update(passed=True,completeSelection=True,checks=sum(MODES.values()))
    finally:
        report['finishedAt']=datetime.now(timezone.utc).isoformat();(ROOT/'.local/qualification/dev018-lifecycle-native.json').write_text(json.dumps(report,indent=2)+'\n')
if __name__=='__main__':main()
