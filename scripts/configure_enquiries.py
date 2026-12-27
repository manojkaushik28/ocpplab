#!/usr/bin/env python3
"""Create an owner-only disabled local enquiry template without replacing existing configuration."""
import json,os,secrets
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def main():
 parent=ROOT/'.local/enquiries';parent.mkdir(parents=True,exist_ok=True,mode=0o700)
 if parent.is_symlink():raise SystemExit('Refusing a symlink configuration directory.')
 path=parent/'config.json'
 try:fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
 except FileExistsError:raise SystemExit('Configuration already exists; edit it locally. No file changed.')
 with os.fdopen(fd,'w') as stream:json.dump({'enabled':False,'adapter':'local-callback-v1','receiverUrl':'','secret':secrets.token_urlsafe(32)},stream,indent=2);stream.write('\n')
 print('Created disabled owner-only .local/enquiries/config.json. External delivery remains unavailable.')
if __name__=='__main__':main()
