#!/usr/bin/env python3
"""Create a disabled owner-only AI configuration without replacing existing data."""
import os
from pathlib import Path
import sys
ROOT=Path(__file__).resolve().parents[1]
def main():
    directory=ROOT/'.local/assistant'
    if directory.is_symlink() or (ROOT/'.local').is_symlink():raise RuntimeError('Refusing a symbolic-link configuration directory.')
    directory.mkdir(parents=True,exist_ok=True)
    if directory.stat().st_uid!=os.getuid():raise RuntimeError('Configuration directory must belong to the current user.')
    target=directory/'config.json'
    # O_EXCL also refuses a dangling symlink; mode is protected before writing.
    try:fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    except FileExistsError:
        print('Existing AI configuration preserved. Edit .local/assistant/config.json locally when ready.');return
    with os.fdopen(fd,'wb') as stream:stream.write((ROOT/'apps/assistant-js/config.example.json').read_bytes())
    print('Created disabled owner-only .local/assistant/config.json. No provider was activated.')
if __name__=='__main__':
    try:main()
    except (RuntimeError,OSError) as error:print(str(error),file=sys.stderr);sys.exit(1)
