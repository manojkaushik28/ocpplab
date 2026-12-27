"""Real native API contract/replay checks using only owned test DB records."""
import http.client
import json
from pathlib import Path
import subprocess
import tempfile
import time
import unittest
import uuid
import native_api_test as infrastructure

ROOT=infrastructure.ROOT
db=infrastructure.local_db
DATABASE=infrastructure.DB


class ControlContracts(unittest.TestCase):
    runner_enabled=False
    retention_enabled=False
    for name in ('setUpClass','tearDownClass','start','stop','request','login'):
        locals()[name]=infrastructure.NativeApiTests.__dict__[name]

    def environment(self,label):
        name=self.prefix+label
        db.sql(f"""BEGIN;
         INSERT INTO evlab.environments(workspace_id,id,project_id,name)
          SELECT 'pilot','{name}',project_id,'Contract fixture' FROM evlab.environments WHERE workspace_id='pilot' AND id='local';
         INSERT INTO evlab.models(workspace_id,environment_id,revision_id,name,protocol,configuration,model_id,kind)
          SELECT workspace_id,'{name}',revision_id,name,protocol,configuration,model_id,kind FROM evlab.models
          WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='generic-ac@1';
         INSERT INTO evlab.targets(workspace_id,environment_id,revision_id,name,kind)
          SELECT workspace_id,'{name}',revision_id,name,kind FROM evlab.targets
          WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='internal-reference@1';
         INSERT INTO evlab.suites(workspace_id,environment_id,revision_id,name,definition,created_by,series_id)
          SELECT workspace_id,'{name}',revision_id,'{name}',definition,created_by,series_id FROM evlab.suites
          WHERE workspace_id='pilot' AND environment_id='local' AND revision_id='local-charge@1';
         COMMIT;""",DATABASE)
        return name,'/v1/workspaces/pilot/environments/'+name

    def station(self,base,label,cookie):
        status,headers,body=self.request('POST',base+'/stations',{'identity':self.prefix+label,'modelRevisionId':'generic-ac@1','targetRevisionId':'internal-reference@1'},cookie,{'Idempotency-Key':self.prefix+label})
        self.assertEqual(status,201,body);self.assertIn('Location',headers)
        return body['id']

    def admit(self,base,label,cookie):
        station=self.station(base,label,cookie)
        status,headers,body=self.request('POST',base+'/runs',{'stationId':station,'suiteRevisionId':'local-charge@1','seed':0},cookie,{'Idempotency-Key':self.prefix+label+'-run'})
        self.assertEqual(status,202,body);self.assertEqual(headers['Location'],base+'/runs/'+body['id'])
        return body['id']

    def test_catalog_openapi_status_body_error_and_encoded_revision_contract(self):
        _,base=self.environment('schema');cookie=self.login()
        catalog=self.request('GET','/v1/catalog',cookie=cookie)[2]
        self.assertEqual(catalog['revision'],'local-v1.26')
        self.assertEqual(self.request('GET',base,cookie=cookie,extra={'X-EVLab-API-Revision':'local-v1.8'})[0],200)
        self.assertEqual(self.request('GET',base,cookie=cookie,extra={'X-EVLab-API-Revision':'local-v1.5'})[0],200)
        self.assertEqual(self.request('GET',base,cookie=cookie,extra={'X-EVLab-API-Revision':'local-v1.3'})[0],200)
        self.assertEqual(self.request('GET',base,cookie=cookie,extra={'X-EVLab-API-Revision':'local-v1.4'})[0],200)
        specification=json.loads((ROOT/'packages/clients/openapi.json').read_text())
        entries={v['operationId']:v for path in specification['paths'].values() for v in path.values()}
        for operation in catalog['operations']:
            self.assertTrue(operation['response'].get('required'),operation['id'])
            self.assertIn(str(operation['successStatus']),entries[operation['id']]['responses'])
            self.assertEqual(operation['response'],entries[operation['id']]['responses'][str(operation['successStatus'])]['content']['application/json']['schema'])
            self.assertIn('schema',entries[operation['id']]['responses'][str(operation['successStatus'])]['content']['application/json'])
        status,headers,bad=self.request('POST',base+'/suites',{'name':'invalid','steps':[{'kind':'unshipped'}]},cookie,{'Idempotency-Key':self.prefix+'invalid-suite'})
        self.assertEqual(status,400,bad);self.assertTrue(bad['error']['fieldErrors'])
        self.assertEqual(bad['error']['requestId'],headers['X-Request-Id'])
        self.assertEqual(self.request('GET',base+'/stations?limit=1&limit=2',cookie=cookie)[0],400)
        self.assertEqual(self.request('GET',base+'/stations',cookie=cookie,extra={'X-EVLab-API-Revision':'unshipped'})[0],406)
        self.assertEqual(self.request('GET',base+'/models/generic-ac%401',cookie=cookie)[0],200)
        self.assertEqual(self.request('GET',base+'/stations/a%2fb',cookie=cookie)[0],400)

    def test_operation_resource_and_replayed_creation_have_one_reference(self):
        _,base=self.environment('operation');cookie=self.login()
        run=self.admit(base,'operation-station',cookie)
        monitor=self.request('GET',base+'/operations/'+run,cookie=cookie)[2]
        self.assertEqual((monitor['state'],monitor['terminal']),('Pending',False))
        result=self.request('GET',base+'/runs/'+run,cookie=cookie)[2]
        body={'stationId':result['stationId'],'suiteRevisionId':'local-charge@1','seed':0}
        repeated=self.request('POST',base+'/runs',body,cookie,{'Idempotency-Key':self.prefix+'operation-station-run'})
        self.assertEqual(repeated[0],202);self.assertEqual(repeated[2]['id'],run)
        self.request('POST',base+'/runs/'+run+'/cancel',{},cookie)
        monitor=self.request('GET',base+'/operations/'+run,cookie=cookie)[2]
        self.assertEqual((monitor['state'],monitor['terminal'],monitor['gate']),('Cancelled',True,'Blocked'))

    def test_cursor_reauthorization_filter_binding_and_api_restart(self):
        _,base=self.environment('cursor');cookie=self.login();run=self.admit(base,'cursor-station',cookie)
        result=self.request('GET',base+'/events?runId='+run,cookie=cookie)[2]
        token=result['nextCursor'];self.assertEqual(result['items'][0]['runSequence'],'1')
        self.assertEqual(self.request('GET',base+'/events?cursor='+token,cookie=cookie)[0],400)
        self.assertEqual(self.request('GET',base+'/events?runId='+run+'&cursor='+token,cookie=self.login('viewer'))[0],400)
        self.assertEqual(self.request('GET','/v1/workspaces/pilot/environments/local/events?runId='+run+'&cursor='+token,cookie=cookie)[0],404)
        self.stop();self.start();cookie=self.login()
        replay=self.request('GET',base+'/events?runId='+run+'&cursor='+token,cookie=cookie)
        self.assertEqual(replay[0],200,replay[2]);self.assertEqual(replay[2]['items'],[])
        self.assertEqual(self.request('GET',base+'/events?after=12',cookie=cookie)[0],410)
        self.assertEqual(self.request('GET',base+'/events?after=0&after=0',cookie=cookie)[0],400)

    def test_concurrent_run_commit_order_does_not_skip_lower_global_identity(self):
        env,base=self.environment('commit');cookie=self.login()
        station=self.station(base,'uncommitted-station',cookie);run=str(uuid.uuid4())
        with tempfile.TemporaryDirectory(prefix='evlab-event-commit-') as work:
            marker=Path(work)/'writer.log'
            with marker.open('w') as output:
                writer=subprocess.Popen([db.tool('psql'),'-X','-w','-q','-A','-t','-h','127.0.0.1','-p',db.PORT,'-U','lab','-d',DATABASE,'-v','ON_ERROR_STOP=1'],stdin=subprocess.PIPE,stdout=output,stderr=subprocess.STDOUT,text=True)
                try:
                    writer.stdin.write(f"BEGIN; INSERT INTO evlab.runs(workspace_id,environment_id,id,station_id,suite_revision_id,created_by,snapshot) VALUES('pilot','{env}','{run}','{station}','local-charge@1','engineer','{{\"baseline\":\"fixture\",\"engineRevision\":\"fixture\",\"seed\":0}}'); SELECT 'event-inserted';\n");writer.stdin.flush()
                    for _ in range(100):
                        if 'event-inserted' in marker.read_text():break
                        if writer.poll() is not None:self.fail(marker.read_text())
                        time.sleep(.02)
                    else:self.fail('Owned transaction did not reach its commit gate.')
                    committed=self.admit(base,'committed-station',cookie)
                    page=self.request('GET',base+'/events',cookie=cookie)[2]
                    self.assertEqual([e['runId'] for e in page['items']],[committed])
                    writer.stdin.write('COMMIT;\n\\q\n');writer.stdin.flush();writer.wait(timeout=5)
                    self.assertEqual(writer.returncode,0,marker.read_text())
                    late=self.request('GET',base+'/events?cursor='+page['nextCursor'],cookie=cookie)[2]
                    self.assertEqual([e['runId'] for e in late['items']],[run])
                    self.assertLess(int(late['items'][0]['eventId']),int(page['items'][0]['eventId']))
                    self.assertFalse(late['gap'])
                finally:
                    if writer.poll() is None:writer.terminate();writer.wait(timeout=5)
                    writer.stdin.close()

    def test_retention_gap_reset_and_bounded_sse_reconnect(self):
        env,base=self.environment('gap');cookie=self.login();run=self.admit(base,'gap-station',cookie)
        initial=self.request('GET',base+'/runs/'+run+'/events?after=now',cookie=cookie)[2]
        self.assertTrue(initial['snapshotRequired'])
        self.request('POST',base+'/runs/'+run+'/cancel',{},cookie)
        db.sql(f"DELETE FROM evlab.events WHERE workspace_id='pilot' AND environment_id='{env}' AND resource_id='{run}' AND run_sequence=2;",DATABASE)
        gap=self.request('GET',base+'/runs/'+run+'/events?cursor='+initial['nextCursor'],cookie=cookie)[2]
        self.assertTrue(gap['gap']);self.assertTrue(gap['snapshotRequired'])
        reset=self.request('GET',base+'/runs/'+run+'/events?after=now',cookie=cookie)[2]
        replay=self.request('GET',base+'/runs/'+run+'/events?cursor='+reset['nextCursor'],cookie=cookie,extra={'Accept':'text/event-stream'},web=True,parse_json=False)
        self.assertEqual(replay[0],200);self.assertIn('text/event-stream',replay[1]['Content-Type'])
        batch=json.loads(next(line[6:] for line in replay[2].splitlines() if line.startswith('data: ')))
        self.assertFalse(batch['gap']);self.assertEqual(batch['items'],[])
        resumed=self.request('GET',base+'/runs/'+run+'/events',cookie=cookie,extra={'Last-Event-ID':batch['nextCursor']},web=True)[2]
        self.assertFalse(resumed['snapshotRequired']);self.assertEqual(resumed['items'],[])


if __name__=='__main__':unittest.main()
