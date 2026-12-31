"""Actual published CI SDK examples and controlled existing native helper."""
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

class LocalCIExamples(unittest.TestCase):
    def test_controlled_sdk_cli_and_public_examples(self):
        self.assertGreaterEqual(shutil.disk_usage(ROOT).free,1073741824)
        helper=ROOT/'tests/fixtures/shared_worker_isolation/bounded-child-v2.py'
        spec=importlib.util.spec_from_file_location('ci_examples_bounded',helper)
        bounded=importlib.util.module_from_spec(spec)
        spec.loader.exec_module(bounded)
        node=Path.home()/'.local/share/fnm/node-versions/v22.23.2/installation/bin/node'
        self.assertEqual(sha(node),NODE_SHA)
        output=ROOT/'.local/qualification'/('dev039-ci-examples-'+uuid.uuid4().hex[:12])
        output.mkdir(parents=True)
        names=[
            'packages/clients/examples/local_ci.py','packages/clients/examples/local_ci.ts',
            'packages/clients/python/evcharginglab/__init__.py','packages/clients/python/evcharginglab/operations.py',
            'packages/clients/typescript/src/index.ts','packages/clients/typescript/src/operations.ts',
            'packages/clients/typescript/src/operation_limits.ts','scripts/ci_run.py',
            'scripts/website_content.py','scripts/pages.py','scripts/developer_reference.py',
            str(helper.relative_to(ROOT)),str(Path(__file__).relative_to(ROOT)),
        ]+[str(path.relative_to(ROOT))for path in sorted((ROOT/'tests/fixtures/local_ci_examples').glob('*'))if path.is_file()]
        pins={name:sha(ROOT/name)for name in names}
        env={key:os.environ[key]for key in ['HOME','TMPDIR','LANG','LC_ALL']if key in os.environ}
        env['PATH']=str(node.parent)+':/usr/bin:/bin:/usr/sbin:/sbin'
        commands=[
            ('strict',[str(node),'node_modules/typescript/bin/tsc','-p','tests/fixtures/local_ci_examples/tsconfig.json']),
            ('python-controls',[sys.executable,'-I','-B','tests/fixtures/local_ci_examples/python_cases.py']),
            ('typescript-build',[str(node),'tests/fixtures/local_ci_examples/build.mjs',str(output/'tests.cjs')]),
            ('typescript-controls',[str(node),'--test',str(output/'tests.cjs')]),
        ]
        stages=[]
        started=time.monotonic()
        passed=False
        try:
            for name,command in commands:
                result=bounded.run(command,ROOT,env,15)
                for stream in ['stdout','stderr']:
                    (output/(name+'.'+stream)).write_text(result.pop(stream))
                stages.append({'name':name,**result})
                self.assertEqual(result['returncode'],0,'CI_EXAMPLE_STAGE_FAILED:'+name)
                self.assertTrue(result['ownedProcessGroupGone'])
            self.assertIn('Ran 12 tests',(output/'python-controls.stderr').read_text())
            for label,count in [('tests',8),('pass',8),('fail',0),('skipped',0)]:
                self.assertRegex((output/'typescript-controls.stdout').read_text(),rf'(?m)^# {label} {count}$')
            passed=True
        finally:
            stable=all(sha(ROOT/name)==value for name,value in pins.items())
            report={
                'format':'dev039-ci-examples@1','passed':passed and stable,
                'seconds':round(time.monotonic()-started,3),'sourcePins':pins,
                'sourceUnchanged':stable,'stages':stages,
                'tools':{'node':{'path':str(node),'sha256':sha(node)},
                         'python':{'path':str(Path(sys.executable).resolve()),'sha256':sha(Path(sys.executable).resolve())}},
                'classification':'ActualSDKAndPublishedCIExamples_ControlledHTTP_ExistingCLIHelperControlledProcess_NoNetwork',
                'notRun':['NativeCLIExecution','ServerCIDeduplication','CurrentIAM','HostedCodeHostVerification','InstalledPackageOrOSMatrix'],
            }
            (output/'report.json').write_text(json.dumps(report,indent=2)+'\n')
            self.assertTrue(stable)

if __name__=='__main__':unittest.main(verbosity=2)
