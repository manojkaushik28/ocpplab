#!/usr/bin/env python3
"""Apply the approved30-day/50 admitted-job history policy; never enables AI."""
import argparse,datetime as dt,fcntl,hashlib,json,os,re,stat,sys,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];DAYS=30;JOBS=50;SECONDS=DAYS*86400
class PolicyError(Exception):pass

def instant(raw):
 if not isinstance(raw,str)or not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z',raw):raise PolicyError('EXACT_UTC_START_REQUIRED')
 try:value=dt.datetime.strptime(raw,'%Y-%m-%dT%H:%M:%S.%fZ').replace(tzinfo=dt.timezone.utc)
 except ValueError:raise PolicyError('EXACT_UTC_START_REQUIRED')
 return value

def text(value):return value.isoformat(timespec='milliseconds').replace('+00:00','Z')
def policy(start):return{'revision':'history-30d-'+start.strftime('%Y%m%dT%H%M%S')+f'{start.microsecond//1000:03d}Z','retentionSeconds':SECONDS,'periodStart':text(start),'periodEnd':text(start+dt.timedelta(days=DAYS)),'callLimit':JOBS,'unit':'admittedAssistantJobs'}
def read(path):
 fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW)
 try:
  s=os.fstat(fd)
  if not stat.S_ISREG(s.st_mode)or s.st_uid!=os.getuid()or stat.S_IMODE(s.st_mode)!=0o600 or s.st_size>16384:raise PolicyError('PROTECTED_POLICY_REQUIRED')
  raw=os.read(fd,16385)
  if len(raw)>16384:raise PolicyError('POLICY_BOUND')
  value=json.loads(raw)
  if value!=policy(instant(value.get('periodStart'))):raise PolicyError('EXACT_APPROVED_POLICY_REQUIRED')
  return raw,value
 finally:os.close(fd)
def write_new(path,data):
 fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
 try:
  with os.fdopen(fd,'wb')as f:f.write(data);f.flush();os.fsync(f.fileno())
 except BaseException:path.unlink(missing_ok=True);raise

def apply(path,start=None,successor=False):
 path=path.absolute()
 if not path.is_relative_to(ROOT/'.local')or path.is_symlink():raise PolicyError('OWNED_LOCAL_POLICY_PATH_REQUIRED')
 path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
 if path.parent.resolve()!=path.parent:raise PolicyError('SYMLINK_PARENT_REFUSED')
 lock=path.parent/(path.name+'.lock');fd=os.open(lock,os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW,0o600)
 try:
  s=os.fstat(fd)
  if not stat.S_ISREG(s.st_mode)or s.st_uid!=os.getuid()or stat.S_IMODE(s.st_mode)!=0o600:raise PolicyError('PROTECTED_LOCK_REQUIRED')
  fcntl.flock(fd,fcntl.LOCK_EX)
  now=dt.datetime.now(dt.timezone.utc);previous=None
  if successor:
   if start is not None:raise PolicyError('SUCCESSOR_HAS_NO_CALLER_START')
   raw,previous=read(path);begin=instant(previous['periodEnd'])
   if begin>now:raise PolicyError('CURRENT_PERIOD_NOT_ELAPSED')
   archive=path.parent/(path.name+'.history');archive.mkdir(exist_ok=True,mode=0o700)
   if archive.is_symlink()or archive.stat().st_uid!=os.getuid()or stat.S_IMODE(archive.stat().st_mode)!=0o700:raise PolicyError('PROTECTED_ARCHIVE_REQUIRED')
   entry=archive/(hashlib.sha256(raw).hexdigest()+'.json')
   if entry.exists():
    saved,_=read(entry)
    if saved!=raw:raise PolicyError('PREVIOUS_RECEIPT_MISMATCH')
   else:write_new(entry,raw)
  else:
   if path.exists():raise PolicyError('EXISTING_POLICY_NOT_RESET')
   begin=instant(start)
   if begin>now:raise PolicyError('INITIAL_START_IN_FUTURE')
  value=policy(begin);data=(json.dumps(value,indent=2)+'\n').encode();pending=None
  try:
   tmp,pending_raw=tempfile.mkstemp(prefix='history-policy-',dir=path.parent);pending=Path(pending_raw)
   with os.fdopen(tmp,'wb')as f:os.fchmod(f.fileno(),0o600);f.write(data);f.flush();os.fsync(f.fileno())
   os.replace(pending,path);pending=None
   directory=os.open(path.parent,os.O_RDONLY)
   try:os.fsync(directory)
   finally:os.close(directory)
  finally:
   if pending is not None:pending.unlink(missing_ok=True)
  return{'status':'Applied','revision':value['revision'],'periodStart':value['periodStart'],'periodEnd':value['periodEnd'],'unit':value['unit'],'limit':JOBS,'retentionDays':DAYS,'successor':successor,'previousReceiptRetained':previous is not None,'providerEnabled':False,'sha256':hashlib.sha256(data).hexdigest()}
 finally:os.close(fd)
def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--path',type=Path,default=ROOT/'.local/assistant/history-policy.json');group=parser.add_mutually_exclusive_group(required=True);group.add_argument('--start',help='Explicit first-window UTC timestamp with milliseconds');group.add_argument('--successor',action='store_true',help='Advance exactly one elapsed contiguous window; no quota reset');a=parser.parse_args()
 try:print(json.dumps(apply(a.path,a.start,a.successor),sort_keys=True));return 0
 except(PolicyError,OSError,ValueError,TypeError):print(json.dumps({'status':'Refused','code':'POLICY_SETUP_REFUSED','providerEnabled':False}));return 2
if __name__=='__main__':sys.exit(main())
