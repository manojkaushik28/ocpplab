"""Actual classes against controlled ports; selected cleanup validation is real. No PG/native/IAM claim."""
from pathlib import Path
import os,json,subprocess,tempfile,re,unittest
ROOT=Path(__file__).resolve().parents[1]
PRIVATE_ROOT=Path(os.environ.get('EVLAB_DEVICE_PRIVATE_ROOT',str(ROOT))).resolve()
GROUPS=[('fusion',33),('binding',19),('session',14),('active',10),('cleanupGuard',3),('cleanup',48)]
class DeviceRunGuardFusionTests(unittest.TestCase):
    def test_all_127_controlled_cases_and_closed_import_boundaries(self):
        total=0
        boundaries=[]
        (ROOT/'.local').mkdir(exist_ok=True)
        for group,count in GROUPS:
            with self.subTest(group=group),tempfile.TemporaryDirectory(prefix='device201-run-guard-',dir=ROOT/'.local') as directory:
                bundle=Path(directory)/'test.cjs'
                env=dict(os.environ,LAB_AUTH_MODE='development',EVLAB_ROOT=str(PRIVATE_ROOT))
                subprocess.run(['node',str(ROOT/'tests/fixtures/device201_run_guard_fusion/build.mjs'),str(ROOT),group,str(bundle),str(PRIVATE_ROOT)],cwd=ROOT,env=env,capture_output=True,text=True,check=True,timeout=30)
                meta=json.loads(Path(str(bundle)+'.meta.json').read_text());inputs=[p.replace('\\','/') for p in meta['inputs']]
                self.assertFalse(any(p=='apps/api/auth.ts' or p.endswith('/apps/api/auth.ts') or '/.local/identity/' in p for p in inputs),'Real auth/config import must fail before test execution')
                boundary=json.loads(Path(str(bundle)+'.boundary.json').read_text());self.assertFalse(boundary['realAuthImported']);self.assertFalse(boundary['realConfigImported'])
                result=subprocess.run(['node','--test',str(bundle)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=30)
                self.assertEqual(result.returncode,0,result.stdout+result.stderr)
                for key,value in [('tests',count),('pass',count),('fail',0),('skipped',0)]:self.assertRegex(result.stdout,rf'(?m)^# {key} {value}$')
                boundaries.append({'group':group,'cases':count,'realAuthImported':False,'realConfigImported':False,'authMapping':boundary['authMapping'],'selectedValidation':boundary['selectedValidation'],'validationClasses':boundary['validationClasses']})
                total+=count
        self.assertEqual(total,127)
        print(json.dumps({'format':'device201-run-guard-portable-closure@1','controlledCases':total,'groups':boundaries,'realAuthImported':False,'realConfigImported':False}))
    def test_missing_capture_alias_is_rejected_before_bundle_execution(self):
        (ROOT/'.local').mkdir(exist_ok=True)
        builder=(ROOT/'tests/fixtures/device201_run_guard_fusion/build.mjs').read_text()
        broken=builder.replace(",'/apps/api/device201/authority/capture.ts'",'')
        self.assertNotEqual(builder,broken)
        with tempfile.TemporaryDirectory(prefix='device201-run-guard-denial-',dir=ROOT/'.local') as directory:
            script=Path(directory)/'build.mjs';script.write_text(broken);bundle=Path(directory)/'never-executed.cjs'
            result=subprocess.run(['node',str(script),str(ROOT),'cleanup',str(bundle),str(PRIVATE_ROOT)],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertNotEqual(result.returncode,0)
            self.assertIn('REAL_AUTH_OR_CONFIG_IMPORT_REFUSED',result.stdout+result.stderr)
            self.assertFalse(Path(str(bundle)+'.boundary.json').exists())
            # Deliberately no subprocess can execute this rejected bundle.
    def test_strict_types_for_exact_product_targets_and_new_fixtures(self):
        targets=['apps/api/device201/'+p for p in ['prepared_select.ts','source/types.ts','source/postgres.ts','authority/postgres.ts','authority/source_scope.ts','effects/cleanup-transactions.ts','effects/cleanup.ts','results/historical-source.ts','results/normalize.ts']]
        targets+=['tests/fixtures/'+p for p in ['device201_session_source/fusion-tests.ts','device201_session_source/source-binding-tests.ts','device201_cleanup_factory/run-guard-tests.ts']]
        targets+=['apps/api/ocpp201-private.d.ts']
        with tempfile.TemporaryDirectory(prefix='device201-run-guard-types-') as directory:
            config=Path(directory)/'tsconfig.json';config.write_text(json.dumps({'compilerOptions':{'target':'ES2022','module':'ES2022','moduleResolution':'Bundler','strict':True,'skipLibCheck':True,'lib':['ES2022','DOM','DOM.Iterable'],'paths':{'@ev-charging-lab/client':[str(ROOT/'packages/clients/typescript/src/index.ts')]}},'files':[str(ROOT/p) for p in targets]}))
            result=subprocess.run(['node',str(ROOT/'node_modules/typescript/bin/tsc'),'-p',str(config),'--noEmit'],cwd=ROOT,capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
if __name__=='__main__':unittest.main(verbosity=2)
