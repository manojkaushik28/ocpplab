#!/usr/bin/env python3
"""Exercise the native Perry provider only in an owned temporary macOS keychain."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,os,secrets,subprocess,sys,tempfile
from build_artifacts import verify_native
ROOT=Path(__file__).resolve().parents[1]
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def main():
 subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'--noEmit'],cwd=ROOT,check=True)
 subprocess.run([sys.executable,'scripts/build_native.py','--source','tests/cli_keyring_native.ts','--output','.local/native/keyring-qualification'],cwd=ROOT,check=True)
 binary=ROOT/'.local/native/keyring-qualification';build=verify_native(binary)
 parent=ROOT/'.local/qualification';parent.mkdir(exist_ok=True);owned=Path(tempfile.mkdtemp(prefix='dev037-keyring-',dir=parent));owned.chmod(0o700);keychain=owned/'owned.keychain-db'
 def security(args,input=None):return subprocess.run(['/usr/bin/security',*args],input=input,text=True,capture_output=True,timeout=10)
 before=security(['list-keychains','-d','user']);default=security(['default-keychain','-d','user']);record={'task':'DEV-037','kind':'native-owned-keyring@1','passed':False,'ownedDirectory':str(owned.relative_to(ROOT)),'ownerKeychainAccessed':False,'nativeBuild':build,'sources':{name:sha(ROOT/name) for name in ['apps/cli/private_process.ts','apps/cli/keyring.ts','tests/cli_keyring_native.ts','scripts/qualify_native_keyring.py']}}
 try:
  assert before.returncode==0 and default.returncode==0
  password=secrets.token_hex(32)
  created=security(['-i'],'create-keychain -p "'+password+'" "'+str(keychain)+'"\n');assert created.returncode==0 and keychain.exists(),'Owned keychain creation failed.'
  result=subprocess.run([str(binary)],cwd=ROOT,env=dict(os.environ,EVLAB_KEYCHAIN_PATH=str(keychain)),capture_output=True,text=True,timeout=15)
  assert result.returncode==0,'Native keyring fixture failed; output is retained privately.'
  observed=json.loads(result.stdout);assert observed['passed'] and len(observed['results'])==6
  record.update(observed=observed,nativeCases=6,passed=True)
 except Exception as error:record['failure']=str(error)
 finally:
  if keychain.exists():record['cleanupExit']=security(['delete-keychain',str(keychain)]).returncode
  record['defaultKeychainUnchanged']=security(['default-keychain','-d','user']).stdout==default.stdout
  record['searchListUnchangedAfterCleanup']=security(['list-keychains','-d','user']).stdout==before.stdout
  record['ownedKeychainRemoved']=not keychain.exists();record['passed']=record['passed'] and record['defaultKeychainUnchanged'] and record['searchListUnchangedAfterCleanup'] and record['ownedKeychainRemoved'];record['qualifiedAt']=datetime.now(timezone.utc).isoformat()
  record['limitations']=['Actual isolated macOS store roundtrip only; real owner keychain, locked interactive prompt, browser consent and complete credential/release acceptance are separate.','Test creation may register one owned keychain entry; cleanup removes only that keychain and never replaces the search list.']
  path=ROOT/'docs/planning/evidence/dev037-native-keyring.json';path.write_text(json.dumps(record,indent=2)+'\n');print(json.dumps({'passed':record['passed'],'evidence':str(path.relative_to(ROOT)),'nativeCases':record.get('nativeCases',0)}))
 return 0 if record['passed'] else 1
if __name__=='__main__':raise SystemExit(main())
