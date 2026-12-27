#!/usr/bin/env python3
"""Manage only this repository's isolated synthetic PostgreSQL cluster."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
from contextlib import contextmanager
from contextvars import ContextVar
import fcntl
import socket
import uuid
from local_config import port
from functools import lru_cache

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / '.local/postgres'
# Keep Unix socket names below macOS's limit even in a deeply nested checkout.
SOCKET = Path('/private/tmp') / ('evlab-pg-' + hashlib.sha256(str(ROOT).encode()).hexdigest()[:16])
PORT = str(port('LAB_DB_PORT', 55439))
DATABASE = 'ev_charging_lab'
_MIGRATION_LOCK = ContextVar('evlab_migration_lock', default=None)


@lru_cache(maxsize=8)
def tool(name):
    installed = shutil.which(name)
    candidate = Path('/opt/homebrew/opt/postgresql@18/bin') / name
    for choice in dict.fromkeys([installed, str(candidate)]):
        if not choice or not Path(choice).is_file():
            continue
        version = subprocess.run([choice, '--version'], capture_output=True, text=True, timeout=10)
        if version.returncode == 0 and re.search(r'\b18\.', version.stdout):
            return choice
    raise RuntimeError(f'PostgreSQL 18 tool missing: {name}')


def sql(query, database=DATABASE):
    expected = str(DATA.resolve()).replace("'", "''")
    guard = ("DO $evlab_directory$ BEGIN IF current_setting('data_directory')<>"
             f"'{expected}' THEN RAISE EXCEPTION 'The local port belongs to another PostgreSQL cluster; refusing to modify it.'; "
             "END IF; END $evlab_directory$;\n")
    lock = _MIGRATION_LOCK.get()
    result = subprocess.run([tool('psql'), '-q', '-X', '-w', '-h', '127.0.0.1', '-p', PORT,
                             '-U', 'lab', '-d', database, '-v', 'ON_ERROR_STOP=1', '-A', '-t'],
                            input=guard+query, text=True, capture_output=True,
                            env=dict(os.environ,PGCONNECT_TIMEOUT='3'), timeout=60,
                            pass_fds=() if lock is None else (lock,))
    if result.returncode:
        raise RuntimeError(result.stderr.strip())
    return result.stdout.strip()


def verify_cluster():
    directory = sql('SHOW data_directory;', 'postgres')
    if Path(directory).resolve() != DATA.resolve():
        raise RuntimeError('The local port belongs to another PostgreSQL cluster; refusing to modify it.')


@contextmanager
def migration_lock(database):
    DATA.parent.mkdir(parents=True, exist_ok=True)
    path = DATA.parent / ('.migration-' + database + '.lock')
    fd = os.open(path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    token = None
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        token = _MIGRATION_LOCK.set(fd)
        yield
    finally:
        if token is not None:
            _MIGRATION_LOCK.reset(token)
        fcntl.flock(fd, fcntl.LOCK_UN)
        os.close(fd)


def migration_body(content):
    # Strip only the outer transaction pair, never lines inside a function or
    # dollar-quoted body. The migration and its checksum commit in one wrapper.
    lines = content.splitlines(keepends=True)
    sql_lines = [i for i,line in enumerate(lines) if line.strip() and not line.lstrip().startswith('--')]
    if sql_lines and lines[sql_lines[0]].strip().upper() == 'BEGIN;':
        if lines[sql_lines[-1]].strip().upper() != 'COMMIT;':
            raise RuntimeError('Migration transaction wrapper is incomplete.')
        lines[sql_lines[0]] = ''
        lines[sql_lines[-1]] = ''
    return ''.join(lines)


def migrate(database=DATABASE):
    if database not in (DATABASE, 'ev_charging_lab_test'):
        raise RuntimeError('Only the project development/test database names are permitted.')
    verify_cluster()
    with migration_lock(database):
        _migrate(database)


def _migrate(database):
    verify_cluster()
    exists = sql(f"SELECT 1 FROM pg_database WHERE datname='{database}';", 'postgres')
    if exists != '1':
        sql(f'CREATE DATABASE {database};', 'postgres')
    sql('CREATE SCHEMA IF NOT EXISTS evlab; CREATE TABLE IF NOT EXISTS evlab.schema_migrations '
        '(name text PRIMARY KEY, sha256 text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now());', database)
    for path in sorted((ROOT / 'apps/api/migrations').glob('*.sql')):
        if not re.fullmatch(r'[0-9]{3}_[a-z_]+\.sql', path.name):
            raise RuntimeError('Unexpected migration filename')
        content = path.read_text()
        digest = hashlib.sha256(content.encode()).hexdigest()
        applied = sql(f"SELECT sha256 FROM evlab.schema_migrations WHERE name='{path.name}';", database)
        if applied:
            if applied != digest:
                raise RuntimeError(f'Applied migration changed: {path.name}; add a new migration instead.')
            continue
        if path.name == '026_evidence_redaction.sql' and database == DATABASE:
            backup_before_redaction(database)
        # The migration body and its record commit together.
        body = migration_body(content)
        sql(f"BEGIN;\n{body}\nINSERT INTO evlab.schema_migrations(name,sha256) "
            f"VALUES ('{path.name}','{digest}');\nCOMMIT;", database)
        print(f'Applied {path.name}')
    print(f'Local synthetic database ready on 127.0.0.1:{PORT}/{database}')


def backup_before_redaction(database):
    """Preserve an owner-only rollback copy before changing legacy evidence."""
    verify_cluster()
    if sql('SELECT count(*) FROM evlab.frames;', database) == '0':
        return
    if sql("SELECT count(*) FROM evlab.runs WHERE state IN ('Queued','Running');",database)!='0':
        raise RuntimeError('Stop active local work before creating a migration rollback copy.')
    from artifact_retention import begin,finish,lock
    deadline=rollback_deadline(database)
    directory = ROOT / '.local/rollback'
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    if directory.is_symlink() or directory.stat().st_uid != os.getuid() or directory.stat().st_mode & 0o077:
        raise RuntimeError('Pre-redaction backup requires an owned rollback directory with mode 0700.')
    final=directory/('before-026-'+uuid.uuid4().hex+'.dump')
    with lock(ROOT):
        begin(final,database,deadline,ROOT)
        created=False
        try:
            descriptor=os.open(final,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600);created=True
            with os.fdopen(descriptor,'wb') as stream:
                result=subprocess.run([tool('pg_dump'),'-h','127.0.0.1','-p',PORT,'-U','lab','-d',database,'--format=custom'],
                    stdout=stream,stderr=subprocess.PIPE,env=dict(os.environ,PGCONNECT_TIMEOUT='3'),timeout=60,
                    pass_fds=() if _MIGRATION_LOCK.get() is None else (_MIGRATION_LOCK.get(),))
                if result.returncode:raise RuntimeError('Protected pre-redaction backup failed; no evidence migration was applied.')
                stream.flush();os.fsync(stream.fileno())
            finish(final)
            print('Protected pre-redaction rollback copy: '+str(final.relative_to(ROOT)))
        except BaseException:
            if created:final.unlink(missing_ok=True)
            final.with_suffix('.json').unlink(missing_ok=True)
            raise


def rollback_deadline(database):
    """Earliest expiring payload in a full dump; conservative by design."""
    value=sql("""SELECT extract(epoch FROM least(clock_timestamp()+INTERVAL '7 days',coalesce(min(deadline),'infinity'::timestamptz))) FROM (
     SELECT coalesce(r.evidence_expired_at,r.finished_at+INTERVAL '7 days',r.created_at+INTERVAL '7 days') AS deadline FROM evlab.runs r
      WHERE EXISTS(SELECT 1 FROM evlab.frames f WHERE (f.workspace_id,f.environment_id,f.run_id)=(r.workspace_id,r.environment_id,r.id))
       OR EXISTS(SELECT 1 FROM evlab.run_checks c WHERE (c.workspace_id,c.environment_id,c.run_id)=(r.workspace_id,r.environment_id,r.id) AND (c.expected<>'null'::jsonb OR c.actual<>'null'::jsonb))
     UNION ALL SELECT captured_at+INTERVAL '7 days' FROM evlab.events
     UNION ALL SELECT captured_at+INTERVAL '90 days' FROM evlab.audit
     UNION ALL SELECT expires_at FROM evlab.assistant_jobs WHERE question<>'' OR answer IS NOT NULL OR evidence<>'[]'::jsonb
     ) owned_payloads;""",database)
    return float(value)


def verify_start_port():
    with socket.socket() as probe:
        probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            probe.bind(('127.0.0.1', int(PORT)))
        except OSError:
            try:
                verify_cluster()
            except (RuntimeError, subprocess.SubprocessError) as error:
                raise RuntimeError(f'Loopback database port {PORT} is owned by another service. Select a free LAB_DB_PORT; no service was changed.') from error


def start():
    verify_start_port()
    DATA.parent.mkdir(parents=True, exist_ok=True)
    SOCKET.mkdir(mode=0o700, exist_ok=True)
    if SOCKET.is_symlink() or SOCKET.stat().st_uid != os.getuid() or SOCKET.stat().st_mode & 0o077:
        raise RuntimeError('The PostgreSQL socket directory must be owned by this user with mode 0700.')
    if not (DATA / 'PG_VERSION').exists():
        subprocess.run([tool('initdb'), '-D', str(DATA), '-U', 'lab', '-A', 'trust',
                        '--no-locale', '-E', 'UTF8'], check=True, capture_output=True)
    status = subprocess.run([tool('pg_ctl'), '-D', str(DATA), 'status'], capture_output=True)
    if status.returncode:
        subprocess.run([tool('pg_ctl'), '-D', str(DATA), '-l', str(ROOT / '.local/postgres.log'),
                        '-o', f'-h 127.0.0.1 -p {PORT} -k {SOCKET}', '-w', 'start'], check=True)
    migrate()


def stop():
    if not (DATA / 'PG_VERSION').exists():
        return
    status = subprocess.run([tool('pg_ctl'), '-D', str(DATA), 'status'], capture_output=True)
    if status.returncode == 0:
        verify_cluster()
        subprocess.run([tool('pg_ctl'), '-D', str(DATA), '-m', 'fast', '-w', 'stop'], check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('start', 'migrate', 'stop', 'status'))
    parser.add_argument('--database', default=DATABASE, choices=(DATABASE, 'ev_charging_lab_test'))
    args = parser.parse_args()
    if args.action == 'start':
        start()
    elif args.action == 'migrate':
        migrate(args.database)
    elif args.action == 'stop':
        stop()
    else:
        verify_cluster()
        print('This project\'s local PostgreSQL cluster is running.')
