"""Real OIDC service scheduler/API admission competes for the same local slots."""
from concurrent.futures import ThreadPoolExecutor
import time
import unittest
import uuid
import identity_lifecycle_test as infrastructure

class CapacityIdentity(unittest.TestCase):
    for name in ('setUpClass','tearDownClass','api','login','otp','fixture','checked','workspace','credential','station','suite','enqueue','frames','poll','started','finished'):
        locals()[name]=infrastructure.IdentityLifecycle.__dict__[name]
    def test_scheduler_api_and_retry_share_one_capacity_ledger(self):
        c=self.workspace();suite=self.suite(c);grant=self.credential(c)
        blocker=self.enqueue(c,c['admin'],suite);self.started(c,blocker)
        schedules=[];all_runs=[blocker]
        try:
            for _ in range(2):
                station=self.station(c)
                schedule=self.checked('POST',c['base']+'/schedules',c['admin'],{'name':'Capacity tick','stationId':station['id'],'suiteRevisionId':suite['revisionId'],'seed':1,'credentialId':grant['id'],'intervalSeconds':60},201,uuid.uuid4().hex)
                schedules.append(schedule)
            with ThreadPoolExecutor(max_workers=2) as pool:
                def due():
                    ids=','.join("'"+s['id']+"'" for s in schedules)
                    infrastructure.local_db.sql(f"UPDATE evlab.schedules SET next_at=now()-INTERVAL '1 second' WHERE workspace_id='{c['workspace']}' AND id IN ({ids});",'ev_charging_lab_test')
                advance=pool.submit(due);manual=pool.submit(self.enqueue,c,c['admin'],suite)
                advance.result();all_runs.append(manual.result())
            history=self.poll(lambda:self.checked('GET',c['base']+'/schedules',c['admin']),lambda h:len([t for t in h['ticks'] if t['state']=='Admitted'])==2,'Schedules did not resolve their original ticks.')
            for tick in history['ticks']:
                if tick['runId']:all_runs.append({'id':tick['runId']})
            for _ in range(12):
                capacity=self.checked('GET',c['base']+'/health',c['admin'])['capacity']
                self.assertLessEqual(capacity['workspaceReservations']['executing'],2)
                self.assertLessEqual(capacity['workspaceReservations']['online'],10)
                time.sleep(.03)
            self.assertEqual(capacity['workspacePeaks']['executing'],2)
            count=infrastructure.local_db.sql(f"SELECT count(*) FROM evlab.run_reservations WHERE workspace_id='{c['workspace']}';",'ev_charging_lab_test')
            self.assertEqual(count,'4')
        finally:
            for schedule in schedules:
                current=next(s for s in self.checked('GET',c['base']+'/schedules',c['admin'])['items'] if s['id']==schedule['id'])
                self.checked('PATCH',c['base']+'/schedules/'+schedule['id'],c['admin'],{'enabled':False,'revision':current['revision']})
            # Include admitted ticks even if an assertion failed before history.
            for run in self.checked('GET',c['base']+'/runs',c['admin'])['items']:
                if run['state'] in ('Queued','Running'):self.checked('POST',c['base']+'/runs/'+run['id']+'/cancel',c['admin'],{})
            for run in all_runs:self.finished(c,run)
        self.assertEqual(self.checked('GET',c['base']+'/health',c['admin'])['capacity']['workspaceReservations'],{'queued':0,'executing':0,'online':0,'quarantined':0})

if __name__=='__main__':unittest.main(verbosity=2)
