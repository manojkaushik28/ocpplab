"""Driver-only extension; errors remain failures and every started child reaches cleanup."""
from pathlib import Path
import importlib.util,os,subprocess,time,shutil
spec=importlib.util.spec_from_file_location('reviewed_owned_group_v2',Path(__file__).with_name('owned-group-v2.py'));helper=importlib.util.module_from_spec(spec);spec.loader.exec_module(helper)
def run(command,cwd,env,seconds):
 if seconds not in (15,90,360):raise RuntimeError('CLOSED_CHILD_WATCHDOG_REQUIRED')
 if shutil.disk_usage(cwd).free<1073741824:raise RuntimeError('ONE_GIB_DISK_FLOOR_REQUIRED')
 started=time.monotonic();child=None;stdout='';stderr='';timedout=False;disk=False;failure=None;cleanupFailure=None;group={'started':False,'mainExited':True,'gone':True,'termSent':False,'killSent':False}
 try:
  child=subprocess.Popen(command,cwd=cwd,env=env,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
  # No getpgid call here: a fast noarg child may have exited already. Ownership is
  # checked in the guaranteed cleanup helper, which handles ESRCH conservatively.
  while True:
   remaining=seconds-(time.monotonic()-started)
   if remaining<=0:timedout=True;break
   if shutil.disk_usage(cwd).free<1073741824:disk=True;break
   try:stdout,stderr=child.communicate(timeout=min(5,remaining));break
   except subprocess.TimeoutExpired:pass
 except BaseException as error:failure=type(error).__name__
 finally:
  if child is not None:
   try:group=helper.finish_owned_group(child)
   except BaseException as error:
    cleanupFailure=type(error).__name__;group={'started':True,'mainExited':child.poll() is not None,'gone':False,'termSent':False,'killSent':False}
   try:stdout,stderr=child.communicate(timeout=5)
   except subprocess.TimeoutExpired as error:
    cleanupFailure=cleanupFailure or 'PipeDrainTimeout';stdout=error.stdout or '';stderr=error.stderr or ''
   except BaseException as error:cleanupFailure=cleanupFailure or type(error).__name__
 if isinstance(stdout,bytes):stdout=stdout.decode('utf8','replace')
 if isinstance(stderr,bytes):stderr=stderr.decode('utf8','replace')
 gone=group['gone'] is True and group['mainExited'] is True and cleanupFailure is None
 return {'returncode':None if child is None else child.returncode,'stdout':stdout,'stderr':stderr,'stderrBytes':len(stderr.encode()),'timedOut':timedout,'diskFloorAborted':disk,'signals':(['SIGTERM'] if group['termSent'] else [])+(['SIGKILL'] if group['killSent'] else []),'ownedProcessGroupGone':gone,'group':group,'failureClass':failure,'cleanupFailureClass':cleanupFailure,'seconds':round(time.monotonic()-started,3),'watchdogSeconds':seconds}
