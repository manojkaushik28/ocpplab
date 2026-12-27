"""Disposable synthetic credential-store fixture; never replace OS search lists."""
import json,os,secrets,subprocess,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class OwnedKeychain:
 def __init__(self):
  self.root=Path(tempfile.mkdtemp(prefix='dev037-keyring-',dir=ROOT/'.local/qualification'));self.root.chmod(0o700);self.path=self.root/'owned.keychain-db';self.created=False;self.closed=False
  self.before=self.security(['list-keychains','-d','user']).stdout;self.default=self.security(['default-keychain','-d','user']).stdout
  secret=secrets.token_hex(32);result=self.security(['-i'],'create-keychain -p "'+secret+'" "'+str(self.path)+'"\n')
  if result.returncode or not self.path.is_file():raise RuntimeError('Owned test keychain could not be created.')
  self.created=True
 def security(self,args,input=None):return subprocess.run(['/usr/bin/security',*args],input=input,text=True,capture_output=True,timeout=10)
 def close(self):
  if self.closed:return
  assert self.root.parent==ROOT/'.local/qualification' and self.root.name.startswith('dev037-keyring-') and self.root.stat().st_uid==os.getuid() and not self.path.is_symlink()
  if self.path.exists():
   if self.security(['delete-keychain',str(self.path)]).returncode:raise RuntimeError('Owned keychain cleanup failed.')
  result={'defaultUnchanged':self.security(['default-keychain','-d','user']).stdout==self.default,'searchListUnchanged':self.security(['list-keychains','-d','user']).stdout==self.before,'ownedFileRemoved':not self.path.exists()}
  (self.root/'cleanup.json').write_text(json.dumps(result)+'\n');self.closed=True
  if not all(result.values()):raise RuntimeError('OS keychain state changed during the owned test; no search list was replaced.')
