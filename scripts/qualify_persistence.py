#!/usr/bin/env python3
"""DEV-003 native persistence/validation qualification in an owned disposable cluster."""
from __future__ import annotations
import argparse
import concurrent.futures
from datetime import datetime, timezone
import hashlib
import http.client
import json
import math
import os
import re
from pathlib import Path
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time

import build_native
import local_db
ROOT=Path(__file__).resolve().parents[1]
DATABASE='ev_charging_lab_test'
SOURCES=['apps/api/store.ts','apps/api/main.ts','apps/api/run_store.ts','apps/api/persistence-qualification.ts',
 'apps/api/ocpp16.ts','scripts/local_db.py','scripts/build_native.py','scripts/runtime_compat.py',
 'scripts/qualify_persistence.py','package.json','package-lock.json','docs/standards/ocpp16-baseline-candidate.json']


def digest_sources():
    paths=[*SOURCES,*[p.relative_to(ROOT).as_posix() for p in sorted((ROOT/'apps/api/migrations').glob('*.sql'))]]
    return {p:hashlib.sha256((ROOT/p).read_bytes()).hexdigest() for p in paths}


def available_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1',0));return s.getsockname()[1]


def configure(path):
    path=Path(path).resolve();data=json.loads(path.read_text());owner=path.parent
    if not owner.is_relative_to(ROOT/'.local/qualification') or not owner.name.startswith('dev003-'):
        raise RuntimeError('Qualification configuration must be inside its owned project directory.')
    workspace=Path(data['workspace']).resolve();socket_path=Path(data['socket']).resolve()
    if not workspace.is_relative_to(owner) or data['port']==55439 or not 1024<=data['port']<=65535:
        raise RuntimeError('Refusing application/foreign database configuration.')
    if not socket_path.name.startswith('evlab-pg-') or socket_path.parent!=Path('/private/tmp'):
        raise RuntimeError('Unexpected disposable socket directory.')
    local_db.ROOT=workspace;local_db.DATA=workspace/'.local/postgres';local_db.SOCKET=socket_path;local_db.PORT=str(data['port'])
    return data


def worker(path):
    configure(path)
    gate=os.environ.get('EVLAB_MIGRATION_GATE')
    if gate:
        gate=Path(gate).resolve()
        if gate.parent!=Path(path).resolve().parent:raise RuntimeError('Unsafe migration gate.')
        gate.with_name(str(os.getpid())+'.ready').touch()
        deadline=time.monotonic()+10
        while not gate.exists():
            if time.monotonic()>deadline:raise RuntimeError('Migration barrier timeout.')
            time.sleep(.01)
    local_db.migrate(DATABASE)


class Api:
    def __init__(self,output,port,label,db_port,runner=False):
        self.port,self.origin,self.output=port,f'http://127.0.0.1:{port}',output
        self.log=(output/(label+'.log')).open('w')
        env=dict(os.environ,LAB_MODE='local',LAB_AUTH_MODE='development',LAB_DB_PORT=str(db_port),LAB_DB_USER='lab',
                 LAB_DB_NAME=DATABASE,LAB_API_PORT=str(port),LAB_RUNNER='on' if runner else 'off',LAB_RETENTION='off',LAB_SCHEDULER='off')
        self.process=subprocess.Popen([str(ROOT/'.local/native/control-api')],cwd=ROOT,env=env,stdout=self.log,stderr=subprocess.STDOUT)
        for _ in range(80):
            try:
                if self.request('GET','/health/ready')[0]==200:break
            except (OSError,http.client.HTTPException):pass
            if self.process.poll() is not None:raise RuntimeError('Disposable native API exited; inspect '+label+'.log')
            time.sleep(.05)
        else:raise RuntimeError('Disposable native API readiness timeout.')
        self.cookies={identity:self.request('POST','/api/dev/session',{'identity':identity})[1]['Set-Cookie'].split(';')[0]
                      for identity in ('engineer','viewer','admin')}

    def request(self,method,path,body=None,identity='engineer',key=None):
        conn=http.client.HTTPConnection('127.0.0.1',self.port,timeout=9)
        headers={'Origin':self.origin,'Content-Type':'application/json'}
        if hasattr(self,'cookies'):headers['Cookie']=self.cookies[identity]
        if key:headers['Idempotency-Key']=key
        try:
            conn.request(method,path,None if body is None else json.dumps(body),headers)
            response=conn.getresponse();payload=response.read()
            return response.status,dict(response.getheaders()),json.loads(payload)
        finally:conn.close()

    def stop(self):
        if self.process.poll() is None:self.process.terminate()
        try:self.process.wait(timeout=4)
        except subprocess.TimeoutExpired:self.process.kill();self.process.wait(timeout=3)
        self.log.close()


class Qualification:
    def __init__(self,quick):
        self.quick=quick;parent=ROOT/'.local/qualification';parent.mkdir(parents=True,exist_ok=True)
        self.output=Path(tempfile.mkdtemp(prefix='dev003-',dir=parent))
        self.socket=Path(tempfile.mkdtemp(prefix='evlab-pg-',dir='/private/tmp'));self.socket.chmod(0o700)
        self.workspace=self.output/'workspace';migrations=self.workspace/'apps/api/migrations';migrations.mkdir(parents=True)
        for file in (ROOT/'apps/api/migrations').glob('*.sql'):shutil.copy2(file,migrations/file.name)
        self.config=self.output/'cluster.json';self.config.write_text(json.dumps({'workspace':str(self.workspace),'socket':str(self.socket),'port':available_port()},indent=2)+'\n')
        self.generation=0
        configure(self.config);self.port=int(local_db.PORT);self.apis=[]
        self.record={'task':'DEV-003','startedAt':datetime.now(timezone.utc).isoformat(),'passed':False,'completeQualification':not quick,
                     'sources':digest_sources(),'checks':[],'builds':{},'limitations':['Owned disposable PostgreSQL cluster and current supported local host only.',
                     'This bounded workload is not the full ten-minute reference profile or complete NFR/release acceptance.']}
        self.root='/v1/workspaces/pilot/environments/local'

    def check(self,title,action):
        print('DEV-003: '+title,flush=True);started=time.monotonic();value=action()
        self.record['checks'].append({'title':title,'passed':True,'seconds':round(time.monotonic()-started,3),'result':value})
        return value

    def initialize(self):
        local_db.DATA.parent.mkdir(parents=True,exist_ok=True)
        subprocess.run([local_db.tool('initdb'),'-D',str(local_db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],
                       check=True,capture_output=True,text=True,timeout=60)
        self.start_db()
        return {'port':self.port,'dataDirectory':str(local_db.DATA),'fsync':local_db.sql('SHOW fsync;','postgres'),
                'synchronousCommit':local_db.sql('SHOW synchronous_commit;','postgres')}

    def start_db(self):
        subprocess.run([local_db.tool('pg_ctl'),'-D',str(local_db.DATA),'-l',str(self.output/'postgres.log'),'-o',
                        f'-h 127.0.0.1 -p {self.port} -k {self.socket} -c max_connections=60 -c shared_buffers=32MB','-w','start'],
                       check=True,capture_output=True,text=True,timeout=30)
        local_db.verify_cluster()

    def stop_db(self,mode='fast'):
        status=subprocess.run([local_db.tool('pg_ctl'),'-D',str(local_db.DATA),'status'],capture_output=True)
        if status.returncode==0:
            local_db.verify_cluster()
            subprocess.run([local_db.tool('pg_ctl'),'-D',str(local_db.DATA),'-m',mode,'-w','stop'],check=True,capture_output=True,text=True,timeout=30)

    def sql(self,query):return local_db.sql(query,DATABASE)

    def migrate_command(self):return [sys.executable,str(ROOT/'scripts/qualify_persistence.py'),'--migrate-worker',str(self.config)]

    def dependencies(self):
        project=json.loads((ROOT/'package.json').read_text());lock=json.loads((ROOT/'package-lock.json').read_text())
        inventory=[]
        for name in project['perry']['compilePackages']:
            file=ROOT/'node_modules'/name/'package.json'
            actual=json.loads(file.read_text());expected=lock['packages']['node_modules/'+name]
            assert actual['version']==expected['version'],name
            inventory.append({'package':name,'version':actual['version'],'dependencies':actual.get('dependencies',{}),
                              'manifestSha256':hashlib.sha256(file.read_bytes()).hexdigest()})
        library=ROOT/'node_modules/jsonschema/lib';sites=[]
        for file in library.glob('*.js'):
            if re.search(r'\beval\s*\(|\bnew\s+Function\s*\(',file.read_text()):sites.append(file.name)
        assert not sites,sites
        graph=subprocess.run(['npm','ls','--all','--omit=dev','--json'],cwd=ROOT,capture_output=True,text=True,timeout=30)
        assert graph.returncode==0,graph.stderr
        (self.output/'installed-production-dependencies.json').write_text(graph.stdout)
        return {'nativeCompilePackageInventory':inventory,'validator':{'package':'jsonschema','version':'1.5.0',
                'sourceFilesInspected':len(list(library.glob('*.js'))),'evalOrFunctionConstructorSitesMatched':sites,
                'callerSchemasOrRemoteSchemaRetrieval':'Not accepted by the API'},
                'browserOnlyIdentityAdapter':'keycloak-js','nodeRole':'Development tools and controlled test peers only'}

    def migrations(self):
        gate=self.output/'migrate.go';processes=[];logs=[]
        try:
            for index in range(3):
                log=(self.output/f'migrate-{index}.log').open('w');logs.append(log)
                processes.append(subprocess.Popen(self.migrate_command(),cwd=ROOT,env=dict(os.environ,EVLAB_MIGRATION_GATE=str(gate)),stdout=log,stderr=subprocess.STDOUT))
            deadline=time.monotonic()+8
            while len(list(self.output.glob('*.ready')))<3:
                if time.monotonic()>deadline:raise RuntimeError('Migration workers did not reach the barrier.')
                time.sleep(.02)
            gate.touch()
            for process in processes:
                if process.wait(timeout=45)!=0:raise RuntimeError('Concurrent fresh migration failed; inspect migrate-N.log')
        finally:
            for process in processes:
                if process.poll() is None:process.terminate();process.wait(timeout=5)
            for log in logs:log.close()
        files=list((ROOT/'apps/api/migrations').glob('*.sql'))
        assert int(self.sql('SELECT count(*) FROM evlab.schema_migrations;'))==len(files)
        return {'workers':3,'migrations':len(files),'oneRecordPerMigration':True}

    def migration_faults(self):
        directory=self.workspace/'apps/api/migrations';fixture=directory/'998_qualification_failure.sql'
        fixture.write_text('BEGIN;\nCREATE TABLE evlab.qual_migration_failure(id integer PRIMARY KEY);\nINSERT INTO evlab.qual_migration_failure VALUES(1);\nSELECT 1/0;\nCOMMIT;\n')
        failed=subprocess.run(self.migrate_command(),capture_output=True,text=True,timeout=30)
        assert failed.returncode!=0 and self.sql("SELECT to_regclass('evlab.qual_migration_failure') IS NULL;")=='t'
        assert self.sql("SELECT count(*) FROM evlab.schema_migrations WHERE name='998_qualification_failure.sql';")=='0'
        fixture.write_text('BEGIN;\nCREATE TABLE evlab.qual_migration_failure(id integer PRIMARY KEY,note text);\nINSERT INTO evlab.qual_migration_failure VALUES(1,$q$\nBEGIN;\nCOMMIT;\n$q$);\nCOMMIT;\n')
        subprocess.run(self.migrate_command(),check=True,capture_output=True,text=True,timeout=30)
        subprocess.run(self.migrate_command(),check=True,capture_output=True,text=True,timeout=30)
        assert self.sql('SELECT count(*) FROM evlab.qual_migration_failure;')=='1'
        assert self.sql("SELECT note=E'\\nBEGIN;\\nCOMMIT;\\n' FROM evlab.qual_migration_failure;")=='t'
        original=directory/'001_workspace.sql';content=original.read_bytes();original.write_bytes(content+b'\n-- Deliberate checksum fixture\n')
        try:
            changed=subprocess.run(self.migrate_command(),capture_output=True,text=True,timeout=30)
            assert changed.returncode!=0 and 'Applied migration changed' in changed.stdout+changed.stderr
        finally:original.write_bytes(content)
        # Kill only the identified migration backend in this disposable cluster.
        interrupted=directory/'999_qualification_interrupted.sql'
        interrupted.write_text('BEGIN;\nCREATE TABLE evlab.qual_interrupted(id integer);\nSELECT pg_sleep(20);\nCOMMIT;\n')
        app='evlab-migration-interruption';log=(self.output/'migration-interrupted.log').open('w')
        process=subprocess.Popen(self.migrate_command(),env=dict(os.environ,PGAPPNAME=app),stdout=log,stderr=subprocess.STDOUT)
        try:
            deadline=time.monotonic()+10;pid=''
            while not pid:
                pid=self.sql(f"SELECT pid FROM pg_stat_activity WHERE application_name='{app}' AND query LIKE '%pg_sleep(20)%' AND state='active' LIMIT 1;")
                if time.monotonic()>deadline:raise RuntimeError('Interrupted migration boundary not reached.')
                if not pid:time.sleep(.02)
            assert pid.isdigit();self.sql(f'SELECT pg_terminate_backend({pid});')
            assert process.wait(timeout=5)!=0
            assert self.sql("SELECT to_regclass('evlab.qual_interrupted') IS NULL;")=='t'
            assert self.sql("SELECT count(*) FROM evlab.schema_migrations WHERE name='999_qualification_interrupted.sql';")=='0'
        finally:
            if process.poll() is None:process.terminate();process.wait(timeout=5)
            log.close()
        interrupted.write_text('BEGIN;\nCREATE TABLE evlab.qual_interrupted(id integer);\nINSERT INTO evlab.qual_interrupted VALUES(1);\nCOMMIT;\n')
        subprocess.run(self.migrate_command(),check=True,capture_output=True,text=True,timeout=30)
        assert self.sql('SELECT count(*) FROM evlab.qual_interrupted;')=='1'
        # An orphaned psql child must retain the inherited local migration lock
        # until its database transaction has completed or been terminated.
        parent_fixture=directory/'999_qualification_parent.sql'
        parent_fixture.write_text('BEGIN;\nCREATE TABLE evlab.qual_parent_interruption(id integer);\nSELECT pg_sleep(20);\nCOMMIT;\n')
        app='evlab-migration-parent';parent_log=(self.output/'migration-parent.log').open('w')
        parent=subprocess.Popen(self.migrate_command(),env=dict(os.environ,PGAPPNAME=app),stdout=parent_log,stderr=subprocess.STDOUT)
        waiter=None
        try:
            deadline=time.monotonic()+10;backend=''
            while not backend:
                backend=self.sql(f"SELECT pid FROM pg_stat_activity WHERE application_name='{app}' AND query LIKE '%pg_sleep(20)%' AND state='active' LIMIT 1;")
                if time.monotonic()>deadline:raise RuntimeError('Parent-interruption migration boundary not reached.')
                if not backend:time.sleep(.02)
            children=subprocess.check_output(['pgrep','-P',str(parent.pid)],text=True).split()
            assert len(children)==1
            handles=subprocess.check_output(['lsof','-a','-p',children[0],'-Fn'],text=True)
            assert '\nn'+str(local_db.DATA.parent/'.migration-ev_charging_lab_test.lock')+'\n' in handles
            parent.kill();parent.wait(timeout=3)
            parent_fixture.write_text('BEGIN;\nCREATE TABLE evlab.qual_parent_interruption(id integer);\nINSERT INTO evlab.qual_parent_interruption VALUES(1);\nCOMMIT;\n')
            waiter=subprocess.Popen(self.migrate_command(),stdout=parent_log,stderr=subprocess.STDOUT)
            time.sleep(.2);assert waiter.poll() is None
            self.sql(f'SELECT pg_terminate_backend({backend});')
            assert waiter.wait(timeout=10)==0
            assert self.sql('SELECT count(*) FROM evlab.qual_parent_interruption;')=='1'
        finally:
            if parent.poll() is None:parent.terminate();parent.wait(timeout=5)
            if waiter is not None and waiter.poll() is None:waiter.terminate();waiter.wait(timeout=5)
            parent_log.close()
        expected=local_db.DATA
        try:
            local_db.DATA=self.workspace/'unrelated-directory'
            try:local_db.sql('CREATE TABLE evlab.guard_must_not_exist(id integer);',DATABASE)
            except RuntimeError as error:assert 'another PostgreSQL cluster' in str(error)
            else:raise RuntimeError('A wrong data-directory connection was not refused.')
        finally:local_db.DATA=expected
        assert self.sql("SELECT to_regclass('evlab.guard_must_not_exist') IS NULL;")=='t'
        return {'failedDDLAndRecordRolledBack':True,'retryOnce':True,'checksumMutationRefused':True,
                'innerTransactionTextPreserved':True,'wrongDirectoryRefusedBeforeWrites':True,
                'interruptedBackendRolledBackAndRecovered':True,'parentDeathRetainsLockUntilChildTransactionEnds':True}

    def native_transactions(self,mode='transactions'):
        env=dict(os.environ,LAB_MODE='local',LAB_DB_PORT=str(self.port),LAB_DB_USER='lab',LAB_DB_NAME=DATABASE,
                 LAB_QUALIFICATION_DATA_DIR=str(local_db.DATA.resolve()),LAB_PERSISTENCE_CASE=mode)
        result=subprocess.run([str(ROOT/'.local/native/persistence-qualification')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=15)
        if result.returncode:raise RuntimeError(result.stderr.strip())
        return json.loads(result.stdout)

    def start_apis(self,runner=False):
        for api in self.apis:api.stop()
        self.generation+=1
        self.apis=[Api(self.output,available_port(),f'api-{self.generation}-{index}',self.port,runner) for index in range(2)]
        return {'processes':2,'runtime':'Perry','databasePort':self.port}

    def station(self,name,key=None,api=None):
        return (api or self.apis[0]).request('POST',self.root+'/stations',{'identity':name,'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},key=key or name)

    def concurrent_writes(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
            replies=list(pool.map(lambda n:self.station('dev003-shared','dev003-shared',self.apis[n%2]),range(24)))
        assert all(r[0]==201 for r in replies) and len({r[2]['id'] for r in replies})==1
        assert self.sql("SELECT count(*) FROM evlab.stations WHERE identity='dev003-shared';")=='1'
        assert self.sql("SELECT count(*) FROM evlab.audit WHERE action='station.created' AND resource_id=(SELECT id FROM evlab.stations WHERE identity='dev003-shared');")=='1'
        changed=self.apis[0].request('POST',self.root+'/stations',{'identity':'different-input','modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},key='dev003-shared')
        assert changed[0]==409 and changed[2]['error']['code']=='IDEMPOTENCY_CONFLICT'
        denied=self.apis[0].request('GET','/v1/workspaces/foreign/environments/private/stations')
        assert denied[0]==404
        bad=self.apis[0].request('POST',self.root+'/stations',{'identity':'bad-model','modelRevisionId':'missing@1','targetRevisionId':'internal-reference@1'},key='dev003-rollback')
        assert bad[0]==400 and self.sql("SELECT count(*) FROM evlab.idempotency WHERE key='dev003-rollback';")=='0'
        return {'parallelRequests':24,'apiProcesses':2,'oneStationAndAudit':True,'conflictAndForeignScopeRefused':True,'failedCreationRolledBack':True}

    def dependency_faults(self):
        api=self.apis[0]
        log=self.output/'idle-connection.log';stream=log.open('w')
        env=dict(os.environ,LAB_MODE='local',LAB_DB_PORT=str(self.port),LAB_DB_USER='lab',LAB_DB_NAME=DATABASE,
                 LAB_QUALIFICATION_DATA_DIR=str(local_db.DATA.resolve()),LAB_PERSISTENCE_CASE='idle-failure')
        process=subprocess.Popen([str(ROOT/'.local/native/persistence-qualification')],cwd=ROOT,env=env,stdout=stream,stderr=subprocess.STDOUT)
        try:
            deadline=time.monotonic()+3
            while '"idleReady":true' not in log.read_text():
                if time.monotonic()>deadline:raise RuntimeError('Idle native database boundary not reached.')
                if process.poll() is not None:raise RuntimeError('Native idle fixture exited before its boundary.')
                time.sleep(.02)
            self.stop_db('immediate');time.sleep(.2)
            if process.wait(timeout=5)!=0:raise RuntimeError('Database loss crashed the native idle-client operation; inspect idle-connection.log.')
            assert json.loads(log.read_text().splitlines()[-1])['idleConnectionLossSurvived']
            assert api.request('GET','/health/live')[0]==200
            started=time.monotonic();unavailable=api.request('GET','/health/ready')
            assert unavailable[0]==503 and time.monotonic()-started<8
            failed=self.station('dev003-idle-loss','dev003-idle-loss')
            assert failed[0]==503 and failed[2]['error']['retryable'] is True
        finally:
            if process.poll() is None:process.terminate();process.wait(timeout=5)
            stream.close()
        self.start_db();assert api.request('GET','/health/ready')[0]==200
        assert self.sql("SELECT count(*) FROM evlab.stations WHERE identity='dev003-idle-loss';")=='0'
        assert self.station('dev003-idle-loss','dev003-idle-loss')[0]==201
        self.native_transactions('verify')
        return {'idleConnectionLossSurvived':True,'bounded503AndLiveness':True,'noFalseWrite':True,'sameKeyRecovery':True,'committedNativeRecordSurvivedCrash':True}

    def statement_timeout(self):
        script="BEGIN; SELECT id FROM evlab.workspaces WHERE id='pilot' FOR UPDATE; SELECT pg_sleep(20); ROLLBACK;"
        env=dict(os.environ,PGAPPNAME='evlab-dev003-blocker')
        blocker=subprocess.Popen([local_db.tool('psql'),'-X','-h','127.0.0.1','-p',str(self.port),'-U','lab','-d',DATABASE,'-v','ON_ERROR_STOP=1'],
                                 stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,text=True,env=env)
        blocker.stdin.write(script);blocker.stdin.close()
        try:
            deadline=time.monotonic()+3
            while self.sql("SELECT count(*) FROM pg_stat_activity WHERE application_name='evlab-dev003-blocker' AND wait_event='PgSleep';")=='0':
                if time.monotonic()>deadline:raise RuntimeError('Row-lock fixture did not become ready.')
                time.sleep(.02)
            api=self.apis[0];started=time.monotonic()
            result=api.request('POST',self.root+'/suites',{'name':'dev003-timed-out','steps':[{'kind':'connect'}]},key='dev003-timeout')
            elapsed=time.monotonic()-started
            assert result[0]==503 and elapsed<8,result
            assert self.sql("SELECT count(*) FROM evlab.suites WHERE name='dev003-timed-out';")=='0'
        finally:
            pid=self.sql("SELECT pid FROM pg_stat_activity WHERE application_name='evlab-dev003-blocker';")
            if pid.isdigit():self.sql(f'SELECT pg_terminate_backend({pid});')
            if blocker.poll() is None:blocker.terminate()
            blocker.wait(timeout=5)
        retry=self.apis[0].request('POST',self.root+'/suites',{'name':'dev003-timed-out','steps':[{'kind':'connect'}]},key='dev003-timeout')
        assert retry[0]==201
        return {'boundedFailureSeconds':round(elapsed,3),'noPartialSuite':True,'sameKeyRetryAfterLockRelease':True}

    def validation(self):
        t='2026-12-24T00:00:00Z';valid={
          'BootNotification':({'chargePointVendor':'EV Charging Lab','chargePointModel':'Fixture'},{'status':'Accepted','currentTime':t,'interval':60}),
          'Heartbeat':({}, {'currentTime':t}),
          'StatusNotification':({'connectorId':1,'errorCode':'NoError','status':'Available'},{}),
          'Authorize':({'idTag':'fixture'},{'idTagInfo':{'status':'Accepted'}}),
          'StartTransaction':({'connectorId':1,'idTag':'fixture','meterStart':0,'timestamp':t},{'transactionId':1,'idTagInfo':{'status':'Accepted'}}),
          'MeterValues':({'connectorId':1,'meterValue':[{'timestamp':t,'sampledValue':[{'value':'123','unit':'Wh'}]}]},{}),
          'StopTransaction':({'transactionId':1,'meterStop':123,'timestamp':t},{})}
        cases=0;api=self.apis[0]
        before=self.sql('SELECT (SELECT count(*) FROM evlab.runs)+(SELECT count(*) FROM evlab.frames)+(SELECT count(*) FROM evlab.audit);')
        for action,(call,reply) in valid.items():
            for kind,payload in [(2,call),(3,reply)]:
                for expected,data in [(True,payload),(False,{**payload,'unrecognized':True})]:
                    frame=[2,'validation',action,data] if kind==2 else [3,'validation',data]
                    status,_,result=api.request('POST',self.root+'/protocol/validate',{'frame':frame,'action':action},identity='viewer')
                    assert status==200 and result['valid'] is expected and result['offline'] and not result['behavioralQualification'],(action,kind,result)
                    cases+=1
        for value in [{'frame':[3,'response',{}]}, {'frame':[2,'bad','UnknownAction',{}]}, {'frame':[5,'invalid',{}]}]:
            assert api.request('POST',self.root+'/protocol/validate',value)[2]['valid'] is False;cases+=1
        assert before==self.sql('SELECT (SELECT count(*) FROM evlab.runs)+(SELECT count(*) FROM evlab.frames)+(SELECT count(*) FROM evlab.audit);')
        return {'nativeCases':cases,'pinnedActionRequestResponseSchemas':7,'noPersistenceOrProtocolTraffic':True}

    def sustained(self):
        minimum=20 if self.quick else 1000;duration=2 if self.quick else 60
        reads=[],[]
        # Two independent sample lists; no percentile claim from a mixed endpoint denominator.
        read_samples,validation_samples=reads;errors=[];stop=threading.Event();abort=threading.Event();rss=[];connections=[];descriptors=[]
        start=time.monotonic()
        def sample():
            while not stop.wait(.25):
                pids=','.join(str(a.process.pid) for a in self.apis)
                value=subprocess.run(['ps','-p',pids,'-o','rss='],capture_output=True,text=True)
                if value.returncode==0:
                    rss.append(sum(int(v) for v in value.stdout.split())*1024)
                    if rss[-1]>=2*1024**3:errors.append('Application RSS exceeded the local 2 GiB budget');abort.set()
                files=subprocess.run(['lsof','-a','-p',pids,'-d','0-1048576','-Ff'],capture_output=True,text=True)
                if files.returncode==0:
                    descriptors.append(sum(line.startswith('f') and line[1:].isdigit() for line in files.stdout.splitlines()))
                    if descriptors[-1]>=1024:errors.append('Qualification file-descriptor safety bound exceeded');abort.set()
                try:connections.append(int(self.sql("SELECT count(*) FROM pg_stat_activity WHERE datname='ev_charging_lab_test';")))
                except RuntimeError:pass
        monitor=threading.Thread(target=sample,daemon=True);monitor.start()
        # Exclude a declared warm-up from the measured samples.
        for api in self.apis:
            for _ in range(10):assert api.request('GET',self.root+'/stations?limit=10')[0]==200
        start=time.monotonic()
        def work(index):
            api=self.apis[index%2];local_reads=[];local_validations=[]
            while not abort.is_set() and (time.monotonic()-start<duration or len(local_reads)<math.ceil(minimum/6)):
                if time.monotonic()-start>duration+90:errors.append('Qualification workload deadline exceeded');abort.set();break
                try:
                    then=time.monotonic();r=api.request('GET',self.root+'/stations?limit=10');local_reads.append((time.monotonic()-then)*1000)
                    assert r[0]==200,{'endpoint':'stations','status':r[0],'response':r[2]}
                    then=time.monotonic();r=api.request('POST',self.root+'/protocol/validate',{'frame':[2,'sustained','Heartbeat',{}]},identity='viewer');local_validations.append((time.monotonic()-then)*1000)
                    assert r[0]==200 and r[2]['valid'] is True,{'endpoint':'validate','status':r[0],'response':r[2]}
                    # Bounded persistence qualification, not an unpaced load test.
                    # Six workers, two calls per cycle, at least 200 ms between cycles.
                    time.sleep(.2)
                except Exception as error:
                    errors.append({'type':type(error).__name__,'errno':getattr(error,'errno',None),'message':str(error)[:500]});abort.set();break
            return local_reads,local_validations
        try:
            with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
                for r,v in pool.map(work,range(6)):read_samples.extend(r);validation_samples.extend(v)
        finally:stop.set();monitor.join(timeout=3)
        self.record['resourceDiagnostics']={'errors':errors,'seconds':round(time.monotonic()-start,3),
             'readSamples':len(read_samples),'validationSamples':len(validation_samples),
             'peakApplicationRssBytes':max(rss,default=0),'peakFileDescriptors':max(descriptors,default=0),
             'apiExitCodes':[api.process.poll() for api in self.apis]}
        assert not errors,errors
        assert len(read_samples)>=minimum and len(validation_samples)>=minimum
        assert rss and max(rss)<2*1024**3,{'peakRssBytes':max(rss) if rss else None}
        assert max(connections,default=0)<60
        def stats(values):
            values.sort();return {'samples':len(values),**{p:round(values[min(len(values)-1,math.ceil(len(values)*n)-1)],3) for p,n in [('p50',.5),('p95',.95),('p99',.99)]}}
        return {'seconds':round(time.monotonic()-start,3),'workers':6,'apiProcesses':2,'warmupRequestsExcluded':20,
                'readsMs':stats(read_samples),'validationMs':stats(validation_samples),'errors':0,
                'peakApplicationRssBytes':max(rss),'peakDatabaseConnections':max(connections),'peakFileDescriptors':max(descriptors,default=0),
                'targetMaximumRequestsPerSecond':60,
                'fullTenMinuteReferenceWorkload':False}

    def restart(self):
        self.start_apis();self.stop_db('fast');self.start_db()
        self.native_transactions('verify')
        for api in self.apis:
            assert api.request('GET','/health/ready')[0]==200
            assert api.request('GET',self.root+'/stations?identity=dev003-shared')[2]['items'][0]['identity']=='dev003-shared'
        return {'cleanApiAndDatabaseRestart':True,'committedNativeAndApiRowsPreserved':True}

    def concurrent_runs(self):
        self.start_apis(runner=True)
        api=self.apis[0]
        response=api.request('POST',self.root+'/suites',{'name':'dev003-capacity','steps':[{'kind':'connect'},{'kind':'wait','value':1000},{'kind':'heartbeat'}]},key='dev003-capacity-suite')
        assert response[0]==201;revision=response[2]['revisionId']
        stations=[self.station('dev003-run-'+str(i))[2]['id'] for i in range(10)]
        samples=[];stop=threading.Event()
        def observe():
            while not stop.wait(.03):
                raw=self.sql("SELECT json_build_object('running',(SELECT count(*) FROM evlab.runs WHERE state='Running'),"
                    "'online',(SELECT count(*) FROM evlab.stations WHERE connection_state='Connected'),"
                    "'stationMaximum',(SELECT coalesce(max(n),0) FROM(SELECT count(*) AS n FROM evlab.runs WHERE state IN ('Queued','Running') GROUP BY station_id)s));")
                samples.append(json.loads(raw))
        monitor=threading.Thread(target=observe,daemon=True);monitor.start()
        try:
            def admit(index):
                station=index%10
                return self.apis[index%2].request('POST',self.root+'/runs',{'stationId':stations[station],
                    'suiteRevisionId':revision,'seed':123},key='dev003-run-key-'+str(station))
            with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:replies=list(pool.map(admit,range(30)))
            assert all(reply[0]==202 for reply in replies),replies
            ids={reply[2]['id'] for reply in replies};assert len(ids)==10
            active=self.sql("SELECT station_id FROM evlab.runs WHERE state IN ('Queued','Running') ORDER BY created_at DESC LIMIT 1;")
            assert active
            conflict=self.apis[1].request('POST',self.root+'/runs',{'stationId':active,'suiteRevisionId':revision,'seed':124},key='dev003-conflicting-slot')
            assert conflict[0]==409
            deadline=time.monotonic()+30
            while self.sql("SELECT count(*) FROM evlab.runs WHERE state IN ('Queued','Running');")!='0':
                if time.monotonic()>deadline:raise RuntimeError('Bounded run admission did not finish.')
                time.sleep(.05)
            assert self.sql("SELECT count(*) FROM evlab.runs WHERE state='Passed' AND gate='Passed';")=='10'
            assert self.sql("SELECT count(*) FROM evlab.audit WHERE action='run.created';")=='10'
        finally:stop.set();monitor.join(timeout=3)
        assert samples and max(s['running'] for s in samples)<=2,samples
        assert max(s['online'] for s in samples)<=10 and max(s['stationMaximum'] for s in samples)<=1
        return {'concurrentRequests':30,'logicalRuns':10,'apiProcesses':2,'sampleCount':len(samples),
                'peakRunning':max(s['running'] for s in samples),'peakOnline':max(s['online'] for s in samples),
                'peakPerStationAdmission':max(s['stationMaximum'] for s in samples),'oneRunAndAuditPerLogicalKey':True}

    def run(self):
        try:
            if not self.quick:
                for source,name in [('apps/api/main.ts','control-api'),('apps/api/persistence-qualification.ts','persistence-qualification')]:
                    build_native.build(source,'.local/native/'+name)
                    self.record['builds'][name]=json.loads((ROOT/('.local/native/'+name+'.build.json')).read_text())
            self.check('isolated cluster and durable settings',self.initialize)
            self.check('installed native dependency and validator graph',self.dependencies)
            self.check('concurrent fresh migrations',self.migrations)
            self.check('migration rollback, checksum and interruption',self.migration_faults)
            self.check('native commit, rollback, exact values and binding',self.native_transactions)
            self.check('two native API processes',self.start_apis)
            self.check('concurrent durable writes and scope',self.concurrent_writes)
            self.check('database outage during idle request',self.dependency_faults)
            self.check('statement deadline and rollback recovery',self.statement_timeout)
            self.check('runtime pinned-schema validation',self.validation)
            self.check('cross-process run admission and quota bounds',self.concurrent_runs)
            self.check('sustained concurrency and bounded resources',self.sustained)
            self.check('clean API/database restart persistence',self.restart)
            if digest_sources()!=self.record['sources']:raise RuntimeError('Source changed during qualification.')
            self.record['passed']=True
        except Exception as error:
            self.record['failure']=type(error).__name__+': '+str(error)
            print(self.record['failure'],file=sys.stderr)
        finally:
            for api in self.apis:api.stop()
            stopped=True
            try:self.stop_db('fast')
            except Exception as error:self.record['cleanupFailure']=str(error);self.record['passed']=False;stopped=False
            self.record['finishedAt']=datetime.now(timezone.utc).isoformat()
            (self.output/'result.json').write_text(json.dumps(self.record,indent=2)+'\n')
            (ROOT/'.local/qualification/latest-dev003.json').write_text(json.dumps({'result':str(self.output/'result.json'),'passed':self.record['passed']},indent=2)+'\n')
            if stopped:shutil.rmtree(self.socket)
            print('DEV-003 evidence: '+str(self.output/'result.json'),flush=True)
        return 0 if self.record['passed'] else 1


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--migrate-worker');parser.add_argument('--quick',action='store_true');args=parser.parse_args()
    if args.migrate_worker:worker(args.migrate_worker);return 0
    return Qualification(args.quick).run()


if __name__=='__main__':raise SystemExit(main())
