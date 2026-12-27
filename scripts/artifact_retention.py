#!/usr/bin/env python3
"""Owned private local rollback artifacts; no platform download/cache is stored."""
import hashlib
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import re
import stat
import time
import uuid

ROOT=Path(__file__).resolve().parents[1]
DAY=86400
NAME=re.compile(r'before-026-[a-f0-9]{32}\.dump')

def directory(root):
    path=root/'.local/rollback'
    if not path.exists():return None
    value=path.lstat()
    if not stat.S_ISDIR(value.st_mode) or value.st_uid!=os.getuid() or value.st_mode & 0o077 or not path.resolve().is_relative_to(root.resolve()) or (root/'.local').is_symlink():
        raise RuntimeError('Rollback retention requires an owned private directory.')
    return path

@contextmanager
def lock(root):
    parent=directory(root)
    if parent is None:raise RuntimeError('Private rollback directory is missing.')
    descriptor=os.open(parent/'.retention.lock',os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW,0o600)
    try:
        value=os.fstat(descriptor)
        if not stat.S_ISREG(value.st_mode) or value.st_uid!=os.getuid() or value.st_mode & 0o077:raise RuntimeError('Unsafe rollback lock.')
        fcntl.flock(descriptor,fcntl.LOCK_EX);yield
    finally:os.close(descriptor)

def private_file(path):
    descriptor=os.open(path,os.O_RDONLY|os.O_NOFOLLOW)
    value=os.fstat(descriptor)
    if not stat.S_ISREG(value.st_mode) or value.st_uid!=os.getuid() or value.st_mode & 0o077 or value.st_nlink!=1:
        os.close(descriptor);raise RuntimeError('Rollback retention refused an unsafe artifact.')
    return descriptor,value

def digest(path):
    descriptor,value=private_file(path);sha=hashlib.sha256()
    with os.fdopen(descriptor,'rb') as stream:
        for block in iter(lambda:stream.read(512*1024),b''):sha.update(block)
    return sha.hexdigest(),value

def write_manifest(path,value):
    temporary=path.parent/('.retention-'+uuid.uuid4().hex+'.partial')
    descriptor=os.open(temporary,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    try:
        with os.fdopen(descriptor,'w') as stream:
            json.dump(value,stream,sort_keys=True);stream.write('\n');stream.flush();os.fsync(stream.fileno())
        os.replace(temporary,path)
        descriptor=os.open(path.parent,os.O_RDONLY)
        try:os.fsync(descriptor)
        finally:os.close(descriptor)
    finally:temporary.unlink(missing_ok=True)

def register(path,database,data_deadline,root=ROOT,now=None):
    """Called only for the exact dump just created by the owned migration tool."""
    now=time.time() if now is None else now
    parent=directory(root)
    if parent is None or path.parent!=parent or not NAME.fullmatch(path.name) or database not in ('ev_charging_lab','ev_charging_lab_test'):
        raise RuntimeError('Rollback registration refused a foreign artifact.')
    sha,value=digest(path);manifest=path.with_suffix('.json')
    if manifest.exists() or manifest.is_symlink():raise RuntimeError('Rollback manifest already exists.')
    deadline=min(now+7*DAY,float(data_deadline))
    if not 0<=deadline<=now+7*DAY:raise RuntimeError('Invalid rollback retention deadline.')
    write_manifest(manifest,{'version':1,'kind':'pre-redaction-rollback','file':path.name,'database':database,'sha256':sha,'bytes':value.st_size,
        'createdAt':now,'expiresAt':deadline,'state':'retained','policy':'local-r0@1'})
    return manifest

def begin(path,database,data_deadline,root=ROOT,now=None):
    """Caller holds the artifact lock; journal before creating private bytes."""
    now=time.time() if now is None else now
    parent=directory(root)
    if parent is None or path.parent!=parent or not NAME.fullmatch(path.name) or path.exists() or path.is_symlink() or path.with_suffix('.json').exists():
        raise RuntimeError('Unsafe rollback creation path.')
    write_manifest(path.with_suffix('.json'),{'version':1,'kind':'pre-redaction-rollback','file':path.name,'database':database,'sha256':'','bytes':0,
        'createdAt':now,'expiresAt':min(now+7*DAY,float(data_deadline)),'state':'creating','policy':'local-r0@1'})

def finish(path):
    value=read_manifest(path.with_suffix('.json'))
    if value['state']!='creating':raise RuntimeError('Rollback creation journal is invalid.')
    sha,observed=digest(path);value.update(state='retained',sha256=sha,bytes=observed.st_size)
    write_manifest(path.with_suffix('.json'),value)

def read_manifest(path):
    descriptor,_=private_file(path)
    with os.fdopen(descriptor,'r') as stream:
        text=stream.read(16385)
    if len(text)>16384:raise RuntimeError('Rollback manifest exceeds its metadata bound.')
    value=json.loads(text)
    if (value.get('version')!=1 or value.get('kind')!='pre-redaction-rollback' or value.get('policy')!='local-r0@1'
        or value.get('state') not in ('creating','retained','purged') or not NAME.fullmatch(value.get('file','')) or path.name!=Path(value['file']).with_suffix('.json').name
        or value.get('database') not in ('ev_charging_lab','ev_charging_lab_test') or not (re.fullmatch(r'[a-f0-9]{64}',value.get('sha256','')) or value.get('state')=='creating' and value.get('sha256')=='')
        or not isinstance(value.get('bytes'),int) or value['bytes']<0 or not isinstance(value.get('createdAt'),(int,float))
        or not isinstance(value.get('expiresAt'),(int,float)) or not 0<=value['expiresAt']<=value['createdAt']+7*DAY):
        raise RuntimeError('Rollback manifest is invalid; no artifact was removed.')
    return value

def restore_source(manifest,root=ROOT,now=None):
    """Authorize a private recovery input; never modifies a live database."""
    now=time.time() if now is None else now
    if directory(root)!=manifest.parent:raise RuntimeError('Foreign rollback recovery source.')
    with lock(root):
        value=read_manifest(manifest)
        if value['state']!='retained' or value['expiresAt']<=now:raise RuntimeError('Rollback copy is incomplete or expired; recovery is blocked.')
        path=manifest.parent/value['file'];sha,observed=digest(path)
        if sha!=value['sha256'] or observed.st_size!=value['bytes']:raise RuntimeError('Rollback recovery source changed.')
        return path

def _sweep(root=ROOT,now=None):
    now=time.time() if now is None else now
    parent=directory(root);result={'removed':0,'recovered':0,'tombstonesRemoved':0,'unmanaged':0}
    if parent is None:return result
    cursor=parent/'.retention-cursor.json';after=''
    if cursor.exists() or cursor.is_symlink():
        descriptor,_=private_file(cursor)
        with os.fdopen(descriptor,'r') as stream:position=json.loads(stream.read(1024))
        after=position.get('after','')
        if after and not re.fullmatch(r'before-026-[a-f0-9]{32}\.json',after):raise RuntimeError('Invalid rollback sweep cursor.')
    all_manifests=sorted(parent.glob('before-026-*.json'))
    remaining=[p for p in all_manifests if p.name>after]
    if not remaining:remaining=all_manifests
    manifests=remaining[:100]
    known=set()
    for manifest in manifests:
        value=read_manifest(manifest);path=parent/value['file'];known.add(path.name)
        if value['state']=='purged':
            if path.exists() or path.is_symlink():raise RuntimeError('A purged rollback artifact reappeared; manual recovery review is required.')
            if not isinstance(value.get('purgedAt'),(int,float)):raise RuntimeError('Invalid rollback tombstone.')
            if value['purgedAt']<=now-90*DAY:manifest.unlink();result['tombstonesRemoved']+=1
            continue
        if value['state']!='creating' and value['expiresAt']>now:continue
        if path.exists() or path.is_symlink():
            sha,observed=digest(path)
            if value['state']!='creating' and (sha!=value['sha256'] or observed.st_size!=value['bytes']):raise RuntimeError('Rollback artifact changed; retention refused deletion.')
            current=path.lstat()
            if (current.st_dev,current.st_ino)!=(observed.st_dev,observed.st_ino):raise RuntimeError('Rollback artifact changed during retention.')
            path.unlink();result['removed']+=1
        else:result['recovered']+=1
        # If interrupted after unlink, a retry reaches this same tombstone write.
        value.update(state='purged',purgedAt=now,sha256=value['sha256'] or '0'*64);write_manifest(manifest,value)
    if manifests:write_manifest(cursor,{'version':1,'after':manifests[-1].name if len(remaining)>100 else ''})
    result['unmanaged']=sum(1 for path in parent.glob('*.dump') if path.name not in known and not path.with_suffix('.json').exists())
    return result

def sweep(root=ROOT,now=None):
    if directory(root) is None:return {'removed':0,'recovered':0,'tombstonesRemoved':0,'unmanaged':0}
    with lock(root):return _sweep(root,now)

if __name__=='__main__':
    try:print(json.dumps(sweep()))
    except (RuntimeError,OSError,ValueError):raise SystemExit('Protected rollback cleanup failed; inspect owned artifact permissions/manifests. No foreign artifact was deleted.')
