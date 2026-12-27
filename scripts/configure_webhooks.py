#!/usr/bin/env python3
"""Create a disabled protected result-webhook configuration without replacing data."""
import json,os,stat,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def bootstrap(root=ROOT):
 local=root/'.local';directory=local/'integrations';target=directory/'webhooks.json'
 if local.is_symlink() or directory.is_symlink():raise RuntimeError('Refusing a symbolic-link integration directory.')
 directory.mkdir(parents=True,exist_ok=True,mode=0o700)
 info=directory.stat()
 if info.st_uid!=os.getuid() or info.st_mode&0o077:raise RuntimeError('Integration directory must be owned and private (0700).')
 try:fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
 except FileExistsError:return {'created':False,'preservedExisting':True,'activated':False}
 with os.fdopen(fd,'w') as stream:json.dump({'version':1,'enabled':False,'adapter':'local-result-webhook-v1','destinations':[]},stream,indent=2);stream.write('\n');stream.flush();os.fsync(stream.fileno())
 return {'created':True,'activated':False,'path':'.local/integrations/webhooks.json'}
if __name__=='__main__':
 try:print(json.dumps(bootstrap()))
 except (RuntimeError,OSError):print('Protected result-webhook configuration could not be created. Existing data was preserved.',file=sys.stderr);sys.exit(1)
