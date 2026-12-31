"""Typed session pages: actual SDKs, bounded controlled HTTP, no network."""
from pathlib import Path
import hashlib
import importlib.util
import json
import os
import shutil
import sys
import time
import unittest
import uuid

ROOT=Path(__file__).resolve().parents[1]
NODE_SHA='18e387c90ab8a8400183e8bdd396376e1e875b91b4c874b894dcade7b35bf572'

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

class SDKSessionPages(unittest.TestCase):
    def test_session_page_continuity_and_detail_regressions(self):
        self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
        helper=ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py'
        spec=importlib.util.spec_from_file_location('session_pages_bounded',helper)
        bounded=importlib.util.module_from_spec(spec);spec.loader.exec_module(bounded)
        node=Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node'
        self.assertEqual(sha(node),NODE_SHA)
        output=ROOT/'.local/qualification'/('dev078-session-pages-'+uuid.uuid4().hex[:12]);output.mkdir(parents=True)
        names=[
            'packages/clients/python/evcharginglab/__init__.py','packages/clients/python/evcharginglab/operations.py',
            'packages/clients/typescript/src/index.ts','packages/clients/typescript/src/operations.ts',
            'packages/clients/typescript/src/operation_limits.ts','apps/api/session_history.ts',
            str(helper.relative_to(ROOT)),str(Path(__file__).relative_to(ROOT)),
        ]+[str(path.relative_to(ROOT))for fixture in ['sdk_session_pages','sdk_typed_sessions']for path in sorted((ROOT/'tests/fixtures'/fixture).glob('*'))if path.is_file()]
        pins={name:sha(ROOT/name)for name in names}
        env={key:os.environ[key]for key in ['HOME','TMPDIR','LANG','LC_ALL']if key in os.environ};env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
        commands=[
            ('strict',[str(node),'node_modules/typescript/bin/tsc','-p','tests/fixtures/sdk_session_pages/tsconfig.json']),
            ('package-strict',[str(node),'node_modules/typescript/bin/tsc','-p','packages/clients/typescript/tsconfig.json','--noEmit']),
        ]
        for fixture in ['sdk_session_pages','sdk_typed_sessions']:
            commands += [
                (fixture+'-python',[sys.executable,'-I','-B','tests/fixtures/'+fixture+'/python_cases.py']),
                (fixture+'-build',[str(node),'tests/fixtures/'+fixture+'/build.mjs',str(output/(fixture+'.cjs'))]),
                (fixture+'-typescript',[str(node),'--test',str(output/(fixture+'.cjs'))]),
            ]
        started=time.monotonic();stages=[];passed=False
        try:
            for name,command in commands:
                self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
                result=bounded.run(command,ROOT,env,15)
                for stream in ['stdout','stderr']:(output/(name+'.'+stream)).write_text(result.pop(stream))
                stages.append({'name':name,**result})
                self.assertEqual(result['returncode'],0,'SESSION_PAGE_STAGE_FAILED:'+name)
                self.assertTrue(result['ownedProcessGroupGone'])
            for fixture,count in [('sdk_session_pages',9),('sdk_typed_sessions',12)]:
                self.assertIn('Ran '+str(count)+' tests',(output/(fixture+'-python.stderr')).read_text())
                for label,expected in [('tests',count),('pass',count),('fail',0),('skipped',0)]:
                    self.assertRegex((output/(fixture+'-typescript.stdout')).read_text(),rf'(?m)^# {label} {expected}$')
            passed=True
        finally:
            stable=all(sha(ROOT/name)==value for name,value in pins.items())
            report={'format':'dev078-session-pages@1','passed':passed and stable,'seconds':round(time.monotonic()-started,3),
                'classification':'ActualTypedSDKSessionPages_ControlledHTTP_NoNetworkOrCredentials',
                'sourcePins':pins,'sourceUnchanged':stable,'stages':stages,
                'tools':{'node':{'path':str(node),'sha256':sha(node)},'python':{'path':str(Path(sys.executable).resolve()),'sha256':sha(Path(sys.executable).resolve())}},
                'notRun':['ActualHTTPCurrentIAM','ServerCursorSQL','InstalledPackageOrOSMatrix']}
            (output/'report.json').write_text(json.dumps(report,indent=2)+'\n');self.assertTrue(stable)

if __name__=='__main__':unittest.main(verbosity=2)
