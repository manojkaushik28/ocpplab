"""Actual fleet recovery handlers with controlled request/DOM/timers; no services."""
from pathlib import Path
import hashlib,importlib.util,json,os,time,unittest,uuid
ROOT=Path(__file__).resolve().parents[1]
class MCPDiscovery(unittest.TestCase):
 def test_actual_mcp_discovery_handlers(self):
  spec=importlib.util.spec_from_file_location('mcp_discovery_bounded',ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py');bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
  node=Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node';self.assertTrue(node.is_file());out=ROOT/'.local/qualification'/('dev079-discovery-'+uuid.uuid4().hex[:12]);out.mkdir(parents=True)
  names=['apps/api/mcp.ts',*[str(p.relative_to(ROOT))for p in sorted((ROOT/'tests/fixtures/mcp_discovery').glob('*'))if p.is_file()]];sha=lambda p:hashlib.sha256(Path(p).read_bytes()).hexdigest();pins={p:sha(ROOT/p)for p in names};env={k:os.environ[k]for k in ['HOME','TMPDIR','LANG','LC_ALL']if k in os.environ};env['PATH']='/usr/bin:/bin:/usr/sbin:/sbin';stages=[];passed=False;start=time.monotonic()
  try:
   for name,command in [('build',[str(node),str(ROOT/'tests/fixtures/mcp_discovery/build.mjs'),str(out/'tests.cjs')]),('controls',[str(node),'--test',str(out/'tests.cjs')])]:
    r=bounded.run(command,ROOT,env,15)
    for key in ['stdout','stderr']:(out/(name+'.'+key)).write_text(r.pop(key))
    stages.append({'name':name,**r});self.assertEqual(r['returncode'],0,'MCP_DISCOVERY_STAGE_FAILED');self.assertEqual(r['stderrBytes'],0);self.assertTrue(r['ownedProcessGroupGone'])
   text=(out/'controls.stdout').read_text()
   for label,count in [('tests',14),('pass',14),('fail',0),('skipped',0)]:self.assertRegex(text,rf'(?m)^# {label} {count}$')
   passed=True
  finally:
   stable=all(sha(ROOT/p)==h for p,h in pins.items());(out/'report.json').write_text(json.dumps({'format':'dev079-mcp-discovery-proof@1','passed':passed and stable,'seconds':round(time.monotonic()-start,3),'stages':stages,'sourcePins':pins,'sourceUnchanged':stable,'classification':'ActualMCPHandlerAndCatalog_ControlledHTTPAndRevision_NoNetwork','notRun':['ActualHTTPCurrentIAM','NativeMainRebuild','RealExternalMCPClient']},indent=2)+'\n');self.assertTrue(stable)
if __name__=='__main__':unittest.main(verbosity=2)
