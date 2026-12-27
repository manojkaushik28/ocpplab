"""Actual selected-source guards and cold native artifact refusal tests; no OCPP actions."""
from pathlib import Path
from copy import deepcopy
from io import BytesIO
import contextlib,hashlib,json,os,shutil,subprocess,tempfile,unittest,zipfile,importlib.util
import sys
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
import ocpp201_schema_guard as guard
import build_ocpp201_validator as candidate_build

BASE=ROOT/'.local/ocpp201-runtime'
FIXTURES=BASE/'fixtures';FIXTURES.mkdir(exist_ok=True)
LOCK=ROOT/'tools/ocpp201-validator/package-lock.json'
SHA=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
EVENTS=[]

class SourceGuards(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary=tempfile.TemporaryDirectory(prefix='guard-',dir=FIXTURES);cls.addClassCleanup(cls.temporary.cleanup);cls.workspace=Path(cls.temporary.name)
        for name in ['ocpp201-baseline-candidate.json','ocpp201-local-selection.json','ocpp201-internal-action-selection.json']:
            target=cls.workspace/'docs/standards'/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/'docs/standards'/name,target)
        for name in ['edition4.zip','appendices-v1.5.zip','errata-2026-11.zip']:
            target=cls.workspace/'.local/standards/ocpp201-candidate'/name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/'.local/standards/ocpp201-candidate'/name,target)
    def rejected(self,expected,callback):
        with self.assertRaises(guard.GuardError) as caught:callback()
        self.assertEqual(caught.exception.code,expected)
        EVENTS.append({'kind':'guard-rejection','code':caught.exception.code})
    @contextlib.contextmanager
    def changed(self,relative,content=None,symlink=False):
        path=self.workspace/relative;original=path.read_bytes();path.unlink()
        if symlink:
            alternate=self.workspace/'owned-alternate';alternate.write_bytes(original);path.symlink_to(alternate)
        elif content is not None:path.write_bytes(content)
        try:yield
        finally:
            if path.exists() or path.is_symlink():path.unlink()
            path.write_bytes(original)
    def test_01_exact_originals_and_selected_authority_pass_without_rewrite(self):
        original=SHA(self.workspace/'.local/standards/ocpp201-candidate/edition4.zip');result=guard.inspect(self.workspace,LOCK)
        self.assertEqual((result['schemaCount'],result['localRefs']),(128,667));self.assertEqual(SHA(self.workspace/'.local/standards/ocpp201-candidate/edition4.zip'),original)
    def test_02_candidate_hash_change_rejects_before_generation(self):
        with self.changed('docs/standards/ocpp201-baseline-candidate.json',b'{}'):
            self.rejected('SELECTION_OR_CANDIDATE_CHANGED',lambda:guard.inspect(self.workspace,LOCK))
    def test_03_missing_baseline_receipt_is_not_inferred(self):
        with self.changed('docs/standards/ocpp201-local-selection.json'):
            self.rejected('SOURCE_PATH_INVALID',lambda:guard.inspect(self.workspace,LOCK))
    def test_04_replaced_action_selection_is_not_new_authority(self):
        path='docs/standards/ocpp201-internal-action-selection.json';value=json.loads((self.workspace/path).read_text());value['actions'].append('Reset')
        with self.changed(path,guard.canonical(value)):
            self.rejected('SELECTION_OR_CANDIDATE_CHANGED',lambda:guard.inspect(self.workspace,LOCK))
    def test_05_receipt_symlink_is_refused(self):
        with self.changed('docs/standards/ocpp201-local-selection.json',symlink=True):
            self.rejected('SOURCE_PATH_INVALID',lambda:guard.inspect(self.workspace,LOCK))
    def test_06_changed_and_missing_original_archives_fail(self):
        path='.local/standards/ocpp201-candidate/edition4.zip';data=(self.workspace/path).read_bytes()
        for change in [data[:-1]+bytes([data[-1]^1]),None]:
            with self.subTest(missing=change is None),self.changed(path,change):
                self.rejected('ORIGINAL_ARCHIVE_OR_INVENTORY_CHANGED',lambda:guard.inspect(self.workspace,LOCK))
    def test_07_archive_symlink_is_refused(self):
        with self.changed('.local/standards/ocpp201-candidate/edition4.zip',symlink=True):
            self.rejected('ORIGINAL_ARCHIVE_OR_INVENTORY_CHANGED',lambda:guard.inspect(self.workspace,LOCK))
    def test_08_dependency_lock_change_is_refused(self):
        path=self.workspace/'foreign-lock.json';path.write_bytes(LOCK.read_bytes()+b' ')
        self.rejected('DEPENDENCY_LOCK_CHANGED',lambda:guard.inspect(self.workspace,path))
    def test_09_source_refusal_does_not_invoke_generator_or_replace_artifacts(self):
        marker=BASE/'work/generation-invoked';before=(SHA(marker),marker.stat().st_mtime_ns,SHA(BASE/'artifacts/build-manifest.json'),SHA(BASE/'runtime/private-validations.js'))
        with self.changed('docs/standards/ocpp201-baseline-candidate.json',b'{}'):
            result=subprocess.run(['python3',str(ROOT/'scripts/build_ocpp201_validator.py'),'--workspace',str(self.workspace)],cwd=ROOT,capture_output=True,text=True,timeout=10)
        self.assertEqual(result.returncode,2);value=json.loads(result.stdout);self.assertFalse(value['generationInvoked']);self.assertEqual(value['code'],'SELECTION_OR_CANDIDATE_CHANGED')
        self.assertEqual(before,(SHA(marker),marker.stat().st_mtime_ns,SHA(BASE/'artifacts/build-manifest.json'),SHA(BASE/'runtime/private-validations.js')))
    def test_10_property_and_definition_names_are_not_schema_keywords(self):
        names=['$id','$ref','$schema','type','contains','allOf','properties','definitions']
        schema={'type':'object','definitions':{name:{'type':'string'} for name in names},'properties':{name:{'type':'string'} for name in names},'additionalProperties':False}
        shape=guard.schema_shape(schema);self.assertEqual(shape['schemaNodes'],17)
    def test_11_ref_sibling_semantics_gap_is_rejected_not_rewritten(self):
        schema={'type':'object','definitions':{'T':{'type':'integer'}},'properties':{'x':{'$ref':'#/definitions/T','type':'string'}}};before=deepcopy(schema)
        self.rejected('REF_SIBLINGS_UNSUPPORTED',lambda:guard.schema_shape(schema));self.assertEqual(schema,before)
    def test_12_only_existing_local_references_are_allowed(self):
        for ref,code in [('https://owned.invalid/remote','NONLOCAL_REF_UNSUPPORTED'),('#/definitions/Absent','LOCAL_REF_MISSING')]:
            with self.subTest(ref=ref):self.rejected(code,lambda:guard.schema_shape({'properties':{'x':{'$ref':ref}}}))
    def test_13_new_assertion_vocabulary_is_refused(self):
        for keyword in ['const','contains','propertyNames','exclusiveMinimum','anyOf','oneOf','allOf','not','if']:
            with self.subTest(keyword=keyword):self.rejected('SCHEMA_KEYWORD_UNSUPPORTED',lambda:guard.schema_shape({keyword:True}))
    def test_14_draft_and_nested_id_changes_are_refused(self):
        self.rejected('SCHEMA_DRAFT_UNSUPPORTED',lambda:guard.schema_shape({'$schema':'http://json-schema.org/draft-07/schema#'}))
        self.rejected('SCHEMA_ID_UNSUPPORTED',lambda:guard.schema_shape({'properties':{'x':{'$id':'urn:owned:child','type':'string'}}}))
    def test_15_unreviewed_boolean_tuple_format_and_type_shapes_are_refused(self):
        for schema,code in [({'properties':{'x':False}},'SCHEMA_NODE_UNSUPPORTED'),({'items':[{}]},'SCHEMA_NODE_UNSUPPORTED'),({'type':['string','null']},'SCHEMA_TYPE_UNSUPPORTED'),({'format':'uri'},'SCHEMA_FORMAT_UNSUPPORTED'),({'additionalProperties':True},'SCHEMA_ADDITIONAL_UNSUPPORTED')]:
            with self.subTest(code=code):self.rejected(code,lambda:guard.schema_shape(schema))
    def test_16_native_source_build_guard_remains_finite(self):
        schema={'type':'object'};current=schema
        for _ in range(33):current['properties']={'child':{'type':'object'}};current=current['properties']['child']
        self.rejected('SCHEMA_STRUCTURE_LIMIT',lambda:guard.schema_shape(schema))
    def test_17_archive_member_path_defenses_remain_active(self):
        for name in ['../escape','/absolute','owned\\escape']:
            stream=BytesIO()
            with zipfile.ZipFile(stream,'w') as archive:archive.writestr(name,b'original owned malformed fixture')
            with self.subTest(name=name),self.assertRaises((ValueError,guard.GuardError)):guard.safe_members(stream.getvalue())
    def test_18_private_generation_is_deterministic(self):
        first=candidate_build.prepare();second=candidate_build.prepare()
        for key in ['buildId','manifestSha256','bundleSha256','sourcePins']:self.assertEqual(first[key],second[key],key)
        self.assertFalse(first['protocolActionsEnabled'])

class NativeArtifactStartup(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary=tempfile.TemporaryDirectory(prefix='native-',dir=FIXTURES);cls.addClassCleanup(cls.temporary.cleanup);cls.directory=Path(cls.temporary.name)
        cls.artifacts=cls.directory/'artifacts';shutil.copytree(BASE/'artifacts',cls.artifacts)
        cls.empty=cls.directory/'empty.json';cls.empty.write_text('{"cases":[]}\n')
    def run_native(self,root=None,input_path=None,expected_exit=0):
        result=subprocess.run([str(BASE/'native-validator'),str(root or self.artifacts),str(input_path or self.empty)],cwd=ROOT,capture_output=True,text=True,timeout=15)
        self.assertEqual(result.returncode,expected_exit,'Native startup returned an unexpected exit status.');self.assertEqual(result.stderr,'')
        value=json.loads(result.stdout)
        EVENTS.append({'kind':'native-cold-start','exitCode':result.returncode,'ok':value.get('ok'),'code':value.get('code'),'validationInvoked':value.get('validationInvoked'),'protocolActionsEnabled':value.get('protocolActionsEnabled'),'results':len(value.get('results',[]))})
        if expected_exit:self.assertFalse(value['ok']);self.assertFalse(value['validationInvoked'])
        self.assertFalse(value['protocolActionsEnabled']);return value
    @contextlib.contextmanager
    def altered(self,relative,content=None,symlink=False):
        path=self.artifacts/relative;original=path.read_bytes();path.unlink()
        if symlink:
            alternate=self.directory/'owned-alternate';alternate.write_bytes(original);path.symlink_to(alternate)
        elif content is not None:path.write_bytes(content)
        try:yield
        finally:
            if path.exists() or path.is_symlink():path.unlink()
            path.write_bytes(original)
    def test_01_cold_start_verifies_pinned_build_then_validates_all_original_cases(self):
        value=self.run_native(input_path=BASE/'corpus/cases.json');expected=json.loads((BASE/'corpus/expected.json').read_text())
        self.assertEqual(len(value['results']),1844)
        for actual,exp in zip(value['results'],expected):self.assertEqual((actual['id'],actual['valid']),(exp['id'],exp['expectedValid']))
    def test_02_missing_manifest_refuses_before_validation(self):
        with self.altered('build-manifest.json'):self.run_native(expected_exit=2)
    def test_03_foreign_or_stale_manifest_refuses(self):
        for field,value in [('baselineId','foreign'),('buildId','0'*64),('dependencyLockSha256','0'*64)]:
            body=json.loads((self.artifacts/'build-manifest.json').read_text());body[field]=value
            with self.subTest(field=field),self.altered('build-manifest.json',guard.canonical(body)):
                self.assertEqual(self.run_native(expected_exit=2)['code'],'MANIFEST_AUTHORITY_MISMATCH')
    def test_04_manifest_symlink_is_not_authority(self):
        with self.altered('build-manifest.json',symlink=True):self.assertEqual(self.run_native(expected_exit=2)['code'],'ARTIFACT_FILE_INVALID')
    def test_05_missing_tampered_or_symlinked_bundle_refuses_after_restart(self):
        original=(self.artifacts/'private-validations.js').read_bytes();self.assertTrue(self.run_native()['ok'])
        for content,symlink in [(None,False),(original[:-1]+b' ',False),(None,True)]:
            with self.subTest(symlink=symlink,missing=content is None and not symlink),self.altered('private-validations.js',content,symlink):self.run_native(expected_exit=2)
        self.assertTrue(self.run_native()['ok'])
    def test_06_altered_schema_archive_lock_and_generator_source_refuse(self):
        for relative in ['schemas/HeartbeatResponse.json','archives/appendices-v1.5.zip','dependency-lock.json','sources/tools__ocpp201-validator__generate.mjs','receipts/ocpp201-internal-action-selection.json']:
            data=(self.artifacts/relative).read_bytes();changed=data[:-1]+bytes([data[-1]^1])
            with self.subTest(relative=relative),self.altered(relative,changed):self.assertEqual(self.run_native(expected_exit=2)['code'],'ARTIFACT_SOURCE_MISMATCH')
    def test_07_replacing_bundle_and_manifest_together_cannot_reauthorize(self):
        body=json.loads((self.artifacts/'build-manifest.json').read_text());replacement=b'export function validatePinnedSchema(){return true;}\n'
        for row in body['files']:
            if row['path']=='private-validations.js':row['sha256']=guard.sha(replacement);row['bytes']=len(replacement)
        body.pop('buildId');body['buildId']=guard.sha(guard.canonical(body))
        with self.altered('private-validations.js',replacement),self.altered('build-manifest.json',guard.canonical(body)):
            self.assertEqual(self.run_native(expected_exit=2)['code'],'MANIFEST_AUTHORITY_MISMATCH')
    def test_08_symlinked_artifact_root_is_refused(self):
        path=self.directory/'symlink-root';path.symlink_to(self.artifacts,target_is_directory=True)
        try:self.assertEqual(self.run_native(root=path,expected_exit=2)['code'],'ARTIFACT_ROOT_INVALID')
        finally:path.unlink()
    def test_09_symlinked_schema_directory_is_refused(self):
        path=self.artifacts/'schemas';alternate=self.artifacts/'schemas-owned-away';path.rename(alternate);path.symlink_to(alternate,target_is_directory=True)
        try:self.assertEqual(self.run_native(expected_exit=2)['code'],'ARTIFACT_DIRECTORY_INVALID')
        finally:path.unlink();alternate.rename(path)
    def test_10_unknown_schema_and_payload_bounds_refuse_before_validation(self):
        nested={};value=nested
        for _ in range(18):value['x']={};value=value['x']
        cases=[('UnknownRequest.json',{},'SCHEMA_NOT_PINNED'),('HeartbeatRequest.json',{'x':'L'*65536},'PAYLOAD_FRAME_LIMIT'),('HeartbeatRequest.json',nested,'PAYLOAD_STRUCTURE_LIMIT'),('HeartbeatRequest.json',{str(i):1 for i in range(4096)},'PAYLOAD_STRUCTURE_LIMIT')]
        for name,payload,code in cases:
            target=self.directory/'bad-input.json';target.write_text(json.dumps({'cases':[{'id':'owned','schemaName':name,'instance':payload}]}))
            with self.subTest(code=code):self.assertEqual(self.run_native(input_path=target,expected_exit=2)['code'],code)

if __name__=='__main__':
    try:unittest.main(verbosity=2)
    finally:(BASE/'test-events.json').write_text(json.dumps(EVENTS,indent=2)+'\n')
