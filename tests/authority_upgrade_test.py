"""DEV-008 upgrade from immutable migrations 001–021 in an owned private cluster.

No application/identity service is stopped or changed. Old pending invitations
and an unversioned queued run are original SQL fixtures, not reconstructed data.
"""
from datetime import datetime,timezone
import hashlib
import json
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import time
import unittest
import uuid

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from workspace_lab import WorkspaceLab

class AuthorityUpgrade(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.lab=WorkspaceLab();cls.addClassCleanup(cls.lab.close)
        cls.migrations=cls.lab.db.ROOT/'apps/api/migrations'
        # Delete only the fixture's copied migration, never a repository file.
        for path in cls.migrations.glob('*.sql'):
            if path.name>='022_':path.unlink()
        cls.lab.db.DATA.parent.mkdir(parents=True,exist_ok=True)
        subprocess.run([cls.lab.db.tool('initdb'),'-D',str(cls.lab.db.DATA),'-U','lab','-A','trust','--no-locale','-E','UTF8'],check=True,capture_output=True,timeout=60)
        cls.lab.start_db();cls.lab.db.migrate('ev_charging_lab_test')
        cls.before=cls.lab.sql('SELECT name,sha256 FROM evlab.schema_migrations ORDER BY name;')
        cls.owner=str(uuid.uuid4());cls.pending=str(uuid.uuid4());cls.accepted=str(uuid.uuid4());cls.station=str(uuid.uuid4());cls.runId=str(uuid.uuid4());cls.grant=str(uuid.uuid4())
        cls.lab.sql(f"""BEGIN;
          INSERT INTO evlab.users(id,issuer,subject,email,display_name) VALUES('{cls.owner}','https://identity.example.invalid','original-upgrade-fixture','upgrade@example.invalid','Upgrade fixture');
          INSERT INTO evlab.invitations(id,workspace_id,email,role,token_hash,created_by,expires_at)
            VALUES('{cls.pending}','pilot','pending@example.invalid','Operator','{secrets.token_hex(32)}','{cls.owner}',now()+INTERVAL '7 days');
          INSERT INTO evlab.invitations(id,workspace_id,email,role,token_hash,created_by,expires_at,accepted_by,accepted_at)
            VALUES('{cls.accepted}','pilot','upgrade@example.invalid','Viewer','{secrets.token_hex(32)}','{cls.owner}',now()+INTERVAL '6 days','{cls.owner}',now()-INTERVAL '1 day');
          INSERT INTO evlab.developer_credentials(id,workspace_id,environment_id,owner_id,name,token_hash,token_hint,scopes,role_ceiling,expires_at,allowed_operations)
            VALUES('{cls.grant}','pilot','local','{cls.owner}','Pre-upgrade grant','{secrets.token_hex(32)}','fixture','["read"]','Viewer',now()+INTERVAL '1 day','["stations.list"]');
          INSERT INTO evlab.stations(workspace_id,environment_id,id,identity,model_revision_id,target_revision_id)
            VALUES('pilot','local','{cls.station}','ORIGINAL-UPGRADE-STATION','generic-ac@1','internal-reference@1');
          INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot)
            SELECT 'pilot','local','{cls.runId}','{cls.station}','local-charge@1','engineer',jsonb_build_object('version',2,'baseline','original-local-upgrade-fixture','engineRevision','local-native-runner@4',
              'station',jsonb_build_object('id','{cls.station}','identity','ORIGINAL-UPGRADE-STATION','configuration',m.configuration,'kind','internal'),
              'suite',jsonb_build_object('definition',s.definition),'seed',1)
            FROM evlab.models m JOIN evlab.suites s ON (s.workspace_id,s.environment_id)=(m.workspace_id,m.environment_id)
            WHERE m.workspace_id='pilot' AND m.environment_id='local' AND m.revision_id='generic-ac@1' AND s.revision_id='local-charge@1';
          COMMIT;""")
        cls.old=cls.lab.sql(f"SELECT id,expires_at,accepted_by,accepted_at,token_hash FROM evlab.invitations WHERE id IN ('{cls.pending}','{cls.accepted}') ORDER BY id;")
        shutil.copy2(ROOT/'apps/api/migrations/022_authority_lifecycle.sql',cls.migrations/'022_authority_lifecycle.sql')
        cls.lab.db.migrate('ev_charging_lab_test')

    def test_01_upgrade_preserves_history_and_revokes_only_unsafe_pending_links(self):
        lab=self.lab
        after=lab.sql("SELECT name,sha256 FROM evlab.schema_migrations WHERE name<>'022_authority_lifecycle.sql' ORDER BY name;")
        self.assertEqual(after,self.before)
        self.assertEqual(lab.sql(f"SELECT id,expires_at,accepted_by,accepted_at,token_hash FROM evlab.invitations WHERE id IN ('{self.pending}','{self.accepted}') ORDER BY id;"),self.old)
        self.assertEqual(lab.sql(f"SELECT revoked_at IS NOT NULL FROM evlab.invitations WHERE id='{self.pending}';"),'t')
        self.assertEqual(lab.sql(f"SELECT revoked_at IS NULL FROM evlab.invitations WHERE id='{self.accepted}';"),'t')
        self.assertEqual(lab.sql(f"SELECT revoked_at IS NULL FROM evlab.developer_credentials WHERE id='{self.grant}';"),'t')
        revoked_at=lab.sql(f"SELECT revoked_at FROM evlab.invitations WHERE id='{self.pending}';")
        lab.db.migrate('ev_charging_lab_test')
        self.assertEqual(lab.sql(f"SELECT revoked_at FROM evlab.invitations WHERE id='{self.pending}';"),revoked_at)
        self.assertEqual(lab.sql('SELECT count(*) FROM evlab.schema_migrations;'),'22')

    def test_02_old_queued_run_fails_closed_without_fabricated_authority(self):
        # Apply subsequent additive migrations for the current runner's readiness.
        for path in (ROOT/'apps/api/migrations').glob('*.sql'):
            if path.name>='023_':shutil.copy2(path,self.migrations/path.name)
        self.lab.db.migrate('ev_charging_lab_test');self.lab.start_api()
        base='/v1/workspaces/pilot/environments/local/runs/'+self.runId
        for _ in range(100):
            status,_,result=self.lab.request('GET',base)
            self.assertEqual(status,200,result)
            if result['state'] not in ('Queued','Running'):break
            time.sleep(.05)
        self.assertEqual(result['state'],'InfrastructureError',result)
        self.assertEqual(result['reason'],'DISPATCH_REVOKED',result)
        self.assertEqual(result['gate'],'Blocked',result);self.assertEqual(result['cleanup'],'Complete',result)
        self.assertEqual(self.lab.request('GET',base+'/frames')[2]['items'],[])

if __name__=='__main__':
    try:
        outcome=unittest.main(verbosity=2,exit=False)
    finally:
        if hasattr(AuthorityUpgrade,'lab'):AuthorityUpgrade.lab.close()
    if outcome.result.wasSuccessful():
        lab=AuthorityUpgrade.lab
        # unittest's class cleanup has stopped the owned API/database already.
        if lab.process.poll() is None:raise RuntimeError('Owned API still running.')
        stopped=subprocess.run([lab.db.tool('pg_ctl'),'-D',str(lab.db.DATA),'status'],capture_output=True).returncode!=0
        if not stopped:raise RuntimeError('Owned database still running.')
        names=['tests/authority_upgrade_test.py','scripts/workspace_lab.py','scripts/local_db.py']+[str(p.relative_to(ROOT)) for p in sorted((ROOT/'apps/api/migrations').glob('*.sql'))]
        record={'task':'DEV-008','qualifiedAt':datetime.now(timezone.utc).isoformat(),'tests':outcome.result.testsRun,'passed':True,
          'sources':{name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in names},'fixtureDirectory':str(lab.output.relative_to(ROOT)),
          'databasePort':int(lab.db.PORT),'servicesStopped':stopped,'checks':['Immutable 001–021 checksums unchanged after applying 022.','Pre-upgrade pending links revoked; accepted history, token hashes and existing expiry times retained.','Existing grants are not blanket-revoked by schema installation.','Repeated migration is idempotent.','Actual native runner denies the original unversioned queued fixture before any protocol frame.'],
          'limitations':['Owned synthetic upgrade data and local native runtime only.','No application database or identity/provider configuration was changed.','Interactive accessibility and whole-release acceptance remain separate.']}
        path=ROOT/'docs/planning/evidence/dev008-authority-upgrade.json';path.write_text(json.dumps(record,indent=2)+'\n');print('Recorded '+str(path.relative_to(ROOT)))
    sys.exit(0 if outcome.result.wasSuccessful() else 1)
