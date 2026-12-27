"""Draft-only pure/control-port bootstrap tests, not a fresh install qualification.

The cache integrity case reads the owner's existing cache without copying or
altering it. Other cases use original synthetic metadata or controlled command
ports; they never stand in for a schema validator or execute downloaded code.
"""
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

DRAFT = Path(__file__).resolve().parents[1]
IS_DRAFT = not (DRAFT / 'tools/ocpp201-validator/package-lock.json').is_file()
PROJECT = DRAFT.parents[1] if IS_DRAFT else DRAFT
spec = importlib.util.spec_from_file_location('draft_bootstrap', DRAFT / 'scripts/prepare_selected_standards.py')
b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)


class BootstrapDraftPure(unittest.TestCase):
    def setUp(self):
        parent = DRAFT if IS_DRAFT else PROJECT / '.local/selected-bootstrap-tests'
        parent.mkdir(parents=True,exist_ok=True)
        self.temp = tempfile.TemporaryDirectory(prefix='controlled-', dir=parent)
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def preflight(self):
        records = [('docs/standards/ocpp201-baseline-candidate.json', 'CANDIDATE_SHA'),
                   ('docs/standards/ocpp201-local-selection.json', 'BASELINE_RECEIPT_SHA'),
                   ('docs/standards/ocpp201-internal-action-selection.json', 'ACTION_RECEIPT_SHA'),
                   ('tools/ocpp201-validator/package-lock.json', 'LOCK_SHA')]
        values = {}
        for name, key in records:
            path = self.root / name; path.parent.mkdir(parents=True, exist_ok=True)
            # Metadata-only fixture values, never normative schemas or validators.
            path.write_text(json.dumps({'originalFixture': name})); values[key] = b.digest(path.read_bytes())
        guard = self.root / 'scripts/ocpp201_schema_guard.py'; guard.parent.mkdir(exist_ok=True)
        guard.write_text('\n'.join(key + '=' + repr(value) for key, value in values.items()) + '\n')
        return values

    def synthetic_cache(self):
        """Original cache-envelope fixture; no executable validator claim."""
        selection = {'baselineId': 'original-fixture', 'guardRevision': 'original-fixture',
                     'candidateManifestSha256': 'a'*64, 'baselineReceiptSha256': 'b'*64,
                     'actionReceiptSha256': 'c'*64, 'dependencyLockSha256': b.digest(b'original lock'),
                     'actions': ['original-fixture'], 'keywordCounts': {}, 'schemas': [],
                     'verifiedArchives': [], 'documents': []}
        contents = {'dependency-lock.json': b'original lock', 'private-validations.js': b'// original nonexecuted envelope fixture\n'}
        for name in b.SOURCE_NAMES: contents['sources/'+name.replace('/','__')]=('original snapshot '+name).encode()
        for index in range(128):
            name = 'OriginalFixture' + str(index) + '.json'; data = json.dumps({'originalFixtureIndex': index}).encode()
            selection['schemas'].append({'name': name, 'bytes': len(data), 'sha256': b.digest(data), 'id': 'original:' + str(index), 'draft': 'original'})
            contents['schemas/' + name] = data
        files = []
        for name, data in contents.items():
            path = self.root / b.BASE / 'artifacts' / name; path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(data)
            files.append({'path': name, 'bytes': len(data), 'sha256': b.digest(data)})
        manifest = {'revision': 'local-ocpp201-private-build@1', 'phase': 'validator-only',
                    **{key: selection[key] for key in ['baselineId','guardRevision','candidateManifestSha256','baselineReceiptSha256','actionReceiptSha256','dependencyLockSha256','actions','keywordCounts']},
                    'schemaCount': 128, 'localRefs': 667, 'protocolActionsEnabled': False, 'privateGeneratedCode': True,
                    'runtimeCompiler': False, 'runtimeNodeService': False,
                    'generatorVersions': {'ajv':'8.20.0','formats':'3.0.1','esbuild':'0.28.2'},
                    'generatorOptions': {'strict':False,'allErrors':False,'coerceTypes':False,'useDefaults':False,'removeAdditional':False,'validateFormats':True,'ignoreKeywordsWithRef':True,'code':{'source':True,'esm':True,'es5':True,'lines':True,'optimize':False}},
                    'schemaInventory': copy.deepcopy(selection['schemas']), 'files': files,
                    'sourcePins': {name:b.digest(contents['sources/'+name.replace('/','__')]) for name in b.SOURCE_NAMES}}
        self.seal_fixture(manifest, contents['private-validations.js'])
        return selection, manifest

    def seal_fixture(self, manifest, runtime=None):
        body = {key:value for key,value in manifest.items() if key != 'buildId'}
        manifest['buildId'] = b.digest(b.canonical(body)); raw = b.canonical(manifest)
        (self.root / b.BASE / 'artifacts/build-manifest.json').write_bytes(raw)
        directory = self.root / b.BASE / 'runtime'; directory.mkdir(exist_ok=True)
        (directory / 'pinned_build.js').write_text('// Private AOT authority; never read expected authority from runtime configuration.\nexport const EXPECTED_MANIFEST_SHA256="'+b.digest(raw)+'";\nexport const EXPECTED_BUILD_ID="'+manifest['buildId']+'";\nexport const EXPECTED_MANIFEST_BYTES='+str(len(raw))+';\n')
        if runtime is not None: (directory / 'private-validations.js').write_bytes(runtime)

    def test_01_missing_preparation_orders_fetch_guard_build_verify_once(self):
        self.preflight(); events=[]
        with patch.object(b,'selected',side_effect=lambda root:events.append('guard') or {'selected':'exact'}), \
             patch.object(b,'verify_cache',side_effect=lambda root,selection:events.append('verify') or {'state':'Verified'}):
            result=b.prepare(self.root,run=lambda command,**kw:events.append(command))
        self.assertEqual(events,[[sys.executable,'scripts/ocpp201_candidate.py','--fetch'],'guard',[sys.executable,'scripts/build_ocpp201_validator.py','--install-deps'],'verify'])
        self.assertTrue(result['generationInvoked']); self.assertTrue(result['dependencyInstallInvoked'])

    def test_02_existing_cache_is_only_verified_never_generated(self):
        (self.root/b.BASE).mkdir(parents=True); commands=[]
        for verify_only in [False,True]:
            with patch.object(b,'verify_cache',return_value={'state':'Verified','generationInvoked':False}) as verify, patch.object(b,'native_binding',return_value={'state':'NotRecorded'}):
                result=b.prepare(self.root,verify_only=verify_only,run=lambda *a,**k:commands.append(a))
            verify.assert_called_once_with(self.root); self.assertEqual(commands,[]); self.assertFalse(result['generationInvoked'])

    def test_03_no_build_missing_never_fetches_installs_or_generates(self):
        commands=[]
        with self.assertRaisesRegex(RuntimeError,'before --no-build'):
            b.prepare(self.root,verify_only=True,run=lambda *a,**k:commands.append(a))
        self.assertEqual(commands,[]); self.assertFalse((self.root/'.local').exists())

    def test_04_empty_partial_or_unknown_cache_refused_without_command(self):
        commands=[]; (self.root/b.BASE).mkdir(parents=True)
        with self.assertRaises(RuntimeError): b.prepare(self.root,run=lambda *a,**k:commands.append(a))
        self.assertEqual(commands,[]); self.assertEqual(list((self.root/b.BASE).iterdir()),[])

    def test_05_changed_receipt_or_lock_refuses_before_network(self):
        for name in ['docs/standards/ocpp201-local-selection.json','tools/ocpp201-validator/package-lock.json']:
            self.preflight(); (self.root/name).write_text('{}'); commands=[]
            with self.assertRaises(RuntimeError): b.prepare(self.root,run=lambda *a,**k:commands.append(a))
            self.assertEqual(commands,[])

    def test_06_fetch_failure_or_guard_rejection_never_invokes_generation(self):
        self.preflight(); commands=[]
        def failed(command,**kw): commands.append(command); raise subprocess.CalledProcessError(1,command)
        with self.assertRaises(subprocess.CalledProcessError): b.prepare(self.root,run=failed)
        self.assertEqual(len(commands),1); commands=[]
        with patch.object(b,'selected',side_effect=RuntimeError('Exact guard rejected')):
            with self.assertRaisesRegex(RuntimeError,'Exact guard rejected'): b.prepare(self.root,run=lambda command,**kw:commands.append(command))
        self.assertEqual(len(commands),1)

    def test_07_valid_original_envelope_preserves_recorded_source_snapshot(self):
        selection,_=self.synthetic_cache()
        proof=b.verify_cache(self.root,selection); self.assertEqual(proof['state'],'Verified')
        (self.root/'package.json').write_text('{"version":"changed-current-source"}')
        (self.root/'original').mkdir(); (self.root/'original/source.txt').write_text('changed current checkout')
        self.assertEqual(b.verify_cache(self.root,selection),proof)

    def test_08_corrupt_runtime_or_recorded_source_is_rejected_not_overwritten(self):
        selection,_=self.synthetic_cache()
        for relative in ['runtime/private-validations.js','artifacts/sources/package.json']:
            path=self.root/b.BASE/relative; old=path.read_bytes(); path.write_bytes(b'changed')
            with self.assertRaises(RuntimeError): b.verify_cache(self.root,selection)
            self.assertEqual(path.read_bytes(),b'changed'); path.write_bytes(old)

    def test_09_unrecognized_file_schema_pin_or_build_metadata_rejected(self):
        selection,manifest=self.synthetic_cache(); extra=self.root/b.BASE/'artifacts/extra.txt'; extra.write_text('extra')
        with self.assertRaises(RuntimeError): b.verify_cache(self.root,selection)
        extra.unlink(); changed=copy.deepcopy(manifest); changed['schemaInventory'][0]['sha256']='d'*64; self.seal_fixture(changed)
        with self.assertRaises(RuntimeError): b.verify_cache(self.root,selection)
        self.seal_fixture(manifest); (self.root/b.BASE/'runtime/pinned_build.js').write_text('export const authority="different";')
        with self.assertRaises(RuntimeError): b.verify_cache(self.root,selection)

    def test_10_symlink_and_linked_files_refused(self):
        selection,_=self.synthetic_cache(); path=self.root/b.BASE/'runtime/private-validations.js'; old=path.read_bytes(); path.unlink(); path.symlink_to(self.root/b.BASE/'artifacts/private-validations.js')
        with self.assertRaises(RuntimeError): b.verify_cache(self.root,selection)
        path.unlink(); path.write_bytes(old)
        (self.root/'linked').hardlink_to(path)
        with self.assertRaises(RuntimeError): b.verify_cache(self.root,selection)

    def test_11_historical_native_metadata_not_retrofitted_or_blocked(self):
        selection,_=self.synthetic_cache(); proof=b.verify_cache(self.root,selection)
        metadata=self.root/'.local/native/control-api.build.json'; metadata.parent.mkdir(); metadata.write_text('{"binary_sha256":"historical"}')
        old=metadata.read_bytes(); self.assertEqual(b.native_binding(self.root,proof)['state'],'NotRecorded'); self.assertEqual(metadata.read_bytes(),old)

    def test_12_new_native_binding_exact_match_or_explicit_refusal(self):
        selection,_=self.synthetic_cache(); proof=b.verify_cache(self.root,selection)
        with patch.object(b,'selected',return_value=selection): inputs=b.private201_inputs(self.root)
        metadata=self.root/'.local/native/control-api.build.json'; metadata.parent.mkdir(); metadata.write_text(json.dumps({'ocpp201_private_inputs':inputs}))
        self.assertEqual(b.native_binding(self.root,proof),{'state':'Matched','semanticQualification':'NotEstablished'})
        inputs['manifestSha256']='f'*64; metadata.write_text(json.dumps({'ocpp201_private_inputs':inputs}))
        with self.assertRaises(RuntimeError): b.native_binding(self.root,proof)

    def test_13_draft_integration_order_and_fresh_tools_copy_are_explicit(self):
        local=(DRAFT/'scripts/dev_local.py').read_text()
        self.assertLess(local.index("'scripts/prepare_selected_standards.py'"),local.index("'scripts/build_native.py'")); self.assertLess(local.index("'scripts/prepare_selected_standards.py'"),local.index('identity.start('))
        self.assertIn("*(['--verify-only'] if args.no_build else [])",local)
        clean=(DRAFT/'scripts/qualify_clean_build.py').read_text(); self.assertIn("'tools/ocpp201-validator'",clean)
        self.assertLess(clean.index("('selected-private-standards'"),clean.index("('native-api'"))
        tooling=(DRAFT/'scripts/qualify_local_tooling.py').read_text(); self.assertLess(tooling.index("('selected-private-standards'"),tooling.index("('native-api'"))
        native=(DRAFT/'scripts/build_native.py').read_text(); self.assertLess(native.index('private_inputs = private201_inputs(ROOT)'),native.index('result = subprocess.run(command'))
        self.assertLess(native.index('unchanged = private201_inputs(ROOT) == private_inputs'),native.index('pending.replace(output)'))
        package=json.loads((DRAFT/'package.json').read_text()); self.assertIn('prepare_selected_standards.py &&',package['scripts']['api:build'])

    def test_14_existing_owner_cache_integrity_read_only_not_fresh_install(self):
        base=PROJECT/b.BASE
        if not base.is_dir(): self.skipTest('No owner-qualified cache available for read-only inspection')
        def inventory(): return {str(p.relative_to(base)):(p.stat().st_size,p.stat().st_mtime_ns,b.digest(p.read_bytes())) for folder in ['runtime','artifacts'] for p in (base/folder).rglob('*') if p.is_file()}
        before=inventory(); result=b.verify_cache(PROJECT); self.assertEqual(result['state'],'Verified'); self.assertFalse(result['generationInvoked']); self.assertEqual(before,inventory())

    def native_fixture(self):
        # Controlled compiler ports, not a compiler executable or native proof.
        sys.path.insert(0,str(PROJECT/'scripts')); self.addCleanup(sys.path.remove,str(PROJECT/'scripts'))
        spec=importlib.util.spec_from_file_location('draft_native',DRAFT/'scripts/build_native.py'); native=importlib.util.module_from_spec(spec); spec.loader.exec_module(native)
        native.ROOT=self.root
        source=self.root/'apps/api/main.ts'; source.parent.mkdir(parents=True); source.write_text('// original nonexecuted compiler-port fixture')
        compiler=self.root/'node_modules/.bin/perry'; compiler.parent.mkdir(parents=True); compiler.write_text('not executed')
        runtime=self.root/b.BASE/'runtime'; runtime.mkdir(parents=True)
        for name in ['private-validations.js','pinned_build.js']: (runtime/name).write_text('not executed')
        output=self.root/'.local/native/control-api'; output.parent.mkdir(); output.write_bytes(b'last qualified output')
        metadata=output.with_suffix('.build.json'); metadata.write_text('{"historical":"retained"}')
        return native,output,metadata

    def compiler_ports(self,native,output):
        stack=contextlib.ExitStack(); self.addCleanup(stack.close)
        stack.enter_context(patch.dict(sys.modules,prepare_selected_standards=b))
        stack.enter_context(patch.object(native,'llvm_environment',return_value=({},'controlled LLVM port')))
        stack.enter_context(patch.object(native,'native_ws_guard',return_value=([],{'controlled':True})))
        stack.enter_context(patch.object(native.subprocess,'check_output',return_value='controlled Perry port'))
        def compile(command,**kwargs): output.with_name(output.name+'.pending').write_bytes(b'new controlled output'); return subprocess.CompletedProcess(command,0)
        stack.enter_context(patch.object(native.subprocess,'run',side_effect=compile))
        return stack

    def test_15_native_changed_inputs_discard_pending_preserve_last_pair(self):
        native,output,metadata=self.native_fixture(); self.compiler_ports(native,output)
        with patch.object(b,'private201_inputs',side_effect=[{'buildId':'before'},{'buildId':'after'}]):
            with self.assertRaisesRegex(RuntimeError,'changed during compilation'): native.build_locked('apps/api/main.ts','.local/native/control-api')
        self.assertEqual(output.read_bytes(),b'last qualified output'); self.assertEqual(metadata.read_text(),'{"historical":"retained"}'); self.assertFalse(output.with_name(output.name+'.pending').exists())

    def test_16_native_failed_recheck_preserves_last_pair_and_discards_pending(self):
        native,output,metadata=self.native_fixture(); self.compiler_ports(native,output)
        with patch.object(b,'private201_inputs',side_effect=[{'buildId':'before'},RuntimeError('Controlled cache recheck failure')]):
            with self.assertRaisesRegex(RuntimeError,'recheck failure'): native.build_locked('apps/api/main.ts','.local/native/control-api')
        self.assertEqual(output.read_bytes(),b'last qualified output'); self.assertEqual(metadata.read_text(),'{"historical":"retained"}'); self.assertFalse(output.with_name(output.name+'.pending').exists())

    def test_17_native_matching_inputs_are_recorded_without_semantic_claim(self):
        native,output,metadata=self.native_fixture(); self.compiler_ports(native,output)
        inputs={'revision':'local-ocpp201-native-inputs@1','manifestSha256':'a'*64,'buildId':'b'*64,'runtimeAotSha256':'c'*64,'pinnedBuildSha256':'d'*64}
        with patch.object(b,'private201_inputs',return_value=inputs), contextlib.redirect_stdout(io.StringIO()): native.build_locked('apps/api/main.ts','.local/native/control-api')
        recorded=json.loads(metadata.read_text()); self.assertEqual(recorded['ocpp201_private_inputs'],inputs); self.assertEqual(recorded['binary_sha256'],b.digest(output.read_bytes())); self.assertNotIn('qualified',recorded)


if __name__=='__main__': unittest.main(verbosity=2)
