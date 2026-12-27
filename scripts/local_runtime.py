#!/usr/bin/env python3
"""Inspect or stop only the recorded application processes of this checkout."""
import argparse
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import shlex
import signal
import stat
import subprocess
import sys
import time
import uuid

ROOT=Path(__file__).resolve().parents[1]

def directory(root):
 local=root/'.local';local.mkdir(exist_ok=True)
 if local.is_symlink() or not local.is_dir() or local.stat().st_uid!=os.getuid():raise RuntimeError('Unsafe local runtime parent.')
 path=local/'runtime'
 try:path.mkdir(mode=0o700)
 except FileExistsError:pass
 value=path.lstat()
 if not stat.S_ISDIR(value.st_mode) or value.st_uid!=os.getuid() or value.st_mode & 0o077:raise RuntimeError('Runtime directory must be owned and private (0700).')
 return path

def private_open(path,flags):
 fd=os.open(path,flags|os.O_NOFOLLOW,0o600);value=os.fstat(fd)
 if not stat.S_ISREG(value.st_mode) or value.st_uid!=os.getuid() or value.st_mode & 0o077 or value.st_nlink!=1:
  os.close(fd);raise RuntimeError('Unsafe runtime file; no process was changed.')
 return fd

@contextmanager
def exclusive(root):
 fd=private_open(directory(root)/'owner.lock',os.O_RDWR|os.O_CREAT)
 try:
  try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
  except BlockingIOError:raise RuntimeError('This checkout has an active local coordinator. Run npm run local:status.')
  yield
 finally:os.close(fd)

def identity(pid):
 if not isinstance(pid,int) or isinstance(pid,bool) or pid<=1:return None
 result=subprocess.run(['ps','-p',str(pid),'-o','uid=','-o','lstart=','-o','command='],capture_output=True,text=True,timeout=3)
 if result.returncode or not result.stdout.strip():return None
 parts=result.stdout.strip().split(None,6)
 if len(parts)!=7:return None
 cwd=subprocess.run(['lsof','-a','-p',str(pid),'-d','cwd','-Fn'],capture_output=True,text=True,timeout=3)
 paths=[line[1:] for line in cwd.stdout.splitlines() if line.startswith('n')]
 if len(paths)!=1:return None
 return {'pid':pid,'uid':int(parts[0]),'started':' '.join(parts[1:6]),'command':parts[6],'cwd':paths[0]}

def expected(value,role,root):
 if not isinstance(value,dict) or value.get('uid')!=os.getuid() or value.get('cwd')!=str(root.resolve()):return False
 try:args=shlex.split(value.get('command',''))
 except ValueError:return False
 if role=='api':return args==[str(root/'.local/native/control-api')]
 if role not in ('coordinator','preview') or len(args)<2:return False
 if not Path(args[0]).name.lower().startswith(('python','python3')):return False
 entry=Path(args[1]);entry=entry if entry.is_absolute() else root/entry
 return entry==root/'scripts'/('dev_local.py' if role=='coordinator' else 'dev.py')

def matches(value,role,root):
 return expected(value,role,root) and identity(value.get('pid'))==value

def read(root):
 path=directory(root)/'state.json'
 if not path.exists() and not path.is_symlink():return None
 fd=private_open(path,os.O_RDONLY)
 with os.fdopen(fd) as stream:text=stream.read(32769)
 if len(text)>32768:raise RuntimeError('Runtime journal exceeds its metadata bound.')
 value=json.loads(text)
 if (value.get('version')!=1 or value.get('root')!=str(root.resolve()) or value.get('phase') not in ('starting','ready','stopping','stopped') or not isinstance(value.get('children'),dict) or set(value['children'])-{'api','preview'}):raise RuntimeError('Invalid runtime journal; no process was changed.')
 for role,process in [('coordinator',value.get('coordinator')), *value['children'].items()]:
  if not expected(process,role,root):raise RuntimeError('Foreign runtime process record; no process was changed.')
 return value

def write(root,value):
 parent=directory(root);path=parent/('.state-'+uuid.uuid4().hex)
 try:
  fd=private_open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL)
  with os.fdopen(fd,'w') as stream:json.dump(value,stream);stream.write('\n');stream.flush();os.fsync(stream.fileno())
  os.replace(path,parent/'state.json')
 finally:path.unlink(missing_ok=True)

class Journal:
 def __init__(self,root,ports):
  self.root=root;previous=read(root)
  if previous and any(identity(p['pid']) is not None for p in previous['children'].values()):raise RuntimeError('Previous local children require inspection: npm run local:status; npm run local:stop -- --recover-orphans.')
  own=identity(os.getpid())
  if not expected(own,'coordinator',root):raise RuntimeError('Local coordinator process identity could not be verified.')
  self.value={'version':1,'root':str(root.resolve()),'phase':'starting','ports':ports,'coordinator':own,'children':{}}
  write(root,self.value)
 def child(self,role,process):
  value=None
  for _ in range(20):
   value=identity(process.pid)
   if expected(value,role,self.root):break
   if process.poll() is not None:break
   time.sleep(.01)
  if not expected(value,role,self.root):raise RuntimeError('Spawned local child identity could not be recorded.')
  self.value['children'][role]=value;write(self.root,self.value)
 def phase(self,value):self.value['phase']=value;write(self.root,self.value)

def status(root):
 value=read(root)
 if value is None:return {'state':'not-recorded','message':'No managed runtime journal. Existing listeners are not adopted.'}
 coordinator=matches(value['coordinator'],'coordinator',root)
 children={role:('owned-live' if matches(p,role,root) else 'identity-changed' if identity(p['pid']) else 'stopped') for role,p in value['children'].items()}
 state=value['phase'] if coordinator else 'recovery-required' if any(v!='stopped' for v in children.values()) else 'stopped'
 if state=='ready' and (set(children)!={'api','preview'} or any(v!='owned-live' for v in children.values())):state='child-unavailable'
 return {'state':state,'coordinatorLive':coordinator,'children':children,'ports':value.get('ports',{}),'data':'PostgreSQL and identity data retained; service shutdown is separate.'}

def terminate(value,role,root):
 live=identity(value['pid'])
 if live is None:return
 if not expected(value,role,root) or live!=value:raise RuntimeError('Recorded process identity changed; refusing to signal it.')
 os.kill(value['pid'],signal.SIGTERM)

def stop(root,recover=False):
 value=read(root)
 if value is None:raise RuntimeError('No managed runtime journal; existing processes were not changed.')
 if matches(value['coordinator'],'coordinator',root):
  terminate(value['coordinator'],'coordinator',root)
  for _ in range(60):
   if not matches(value['coordinator'],'coordinator',root):break
   time.sleep(.2)
  else:raise RuntimeError('Coordinator did not stop within 12 seconds; inspect logs. No forced termination was sent.')
 if recover:
  with exclusive(root):
   current=read(root)
   if current['coordinator']!=value['coordinator']:raise RuntimeError('Runtime changed during recovery; retry status.')
   # Validate every live child before signaling any of them.
   for role,p in current['children'].items():
    if identity(p['pid']) is not None and not matches(p,role,root):raise RuntimeError('A recorded child identity changed; no orphan was signaled.')
   for role,p in current['children'].items():terminate(p,role,root)
   for _ in range(40):
    if all(identity(p['pid']) is None for p in current['children'].values()):break
    time.sleep(.2)
   else:raise RuntimeError('Recorded children did not stop; inspect them manually. No forced termination was sent.')
   current['phase']='stopped';write(root,current)
 result=status(root)
 if result['state']!='stopped':raise RuntimeError('Unconfirmed child shutdown. Inspect local:status; orphan recovery is explicit.')
 return result

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('action',choices=('status','stop'));p.add_argument('--recover-orphans',action='store_true');args=p.parse_args()
 if args.action=='status' and args.recover_orphans:p.error('--recover-orphans is only valid with stop.')
 print(json.dumps(status(ROOT) if args.action=='status' else stop(ROOT,args.recover_orphans),indent=2))
if __name__=='__main__':
 try:main()
 except (RuntimeError,OSError,ValueError,subprocess.SubprocessError) as error:print(str(error),file=sys.stderr);sys.exit(1)
