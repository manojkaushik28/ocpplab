"""Exact reviewed UI conservative helper; only node changes from global to explicit parameter."""
import os,signal,subprocess,time
def finish_owned_group(node):
 # Popen below creates ONLY this group with start_new_session=True. Never target a caller PID/group.
 if node is None:return {'started':False,'mainExited':True,'gone':True,'termSent':False,'killSent':False}
 pgid=node.pid
 if not isinstance(pgid,int) or pgid<=1 or pgid==os.getpgrp():raise RuntimeError('FOREIGN_PROCESS_GROUP_REFUSED')
 if node.poll() is None:
  try:actual_group=os.getpgid(node.pid)
  except ProcessLookupError:actual_group=None
  if actual_group is not None and actual_group!=pgid:raise RuntimeError('OWNED_NEW_SESSION_GROUP_REQUIRED')
 def exists():
  node.poll() # Reap the exact main child before checking whole-group disappearance.
  try:os.killpg(pgid,0);return True
  except ProcessLookupError:return False
  except PermissionError:return True # Not evidence of disappearance; keep bounded reaping/checking.
 def wait_gone(seconds):
  until=time.monotonic()+seconds
  while exists() and time.monotonic()<until:time.sleep(.02)
  return not exists()
 term=kill=False
 if exists():
  try:os.killpg(pgid,signal.SIGTERM);term=True
  except (ProcessLookupError,PermissionError):pass
  if not wait_gone(2):
   try:os.killpg(pgid,signal.SIGKILL);kill=True
   except (ProcessLookupError,PermissionError):pass
   wait_gone(2)
 return {'started':True,'mainExited':node.poll() is not None,'gone':not exists(),'termSent':term,'killSent':kill}
