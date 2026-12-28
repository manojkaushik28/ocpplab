"""Opt-in actual local SDK artifacts; no registry publication or product service.

Run with EVLAB_SDK_BUILD_PYTHON pointing at an isolated interpreter containing
build1.2.2.post1/setuptools80.9.0/wheel0.45.1, and EVLAB_SDK_NPM_CLI pointing at
npm10.8.2's npm-cli.js. No dependency is downloaded or globally installed here.
Outputs are owned by a fresh .local/sdk-artifact-* directory and intentionally
retained as finite evidence. All client runtime requests target one controlled
loopback server; they are not native API/identity qualification.
"""
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ast
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from standards_guard import assert_no_normative_assets


class InstalledSdkArtifacts(unittest.TestCase):
    @classmethod
    def command(cls, args, cwd, name, env=None):
        result = subprocess.run([str(a) for a in args], cwd=cwd,
            env=env or cls.env, capture_output=True, text=True, timeout=90)
        (cls.output / (name + '.log')).write_text(result.stdout + result.stderr)
        if result.returncode:
            raise AssertionError(name + ' failed; inspect owned artifact log')
        return result.stdout

    @classmethod
    def setUpClass(cls):
        build = os.environ.get('EVLAB_SDK_BUILD_PYTHON')
        npm = os.environ.get('EVLAB_SDK_NPM_CLI')
        node = shutil.which('node')
        if not build or not npm or not node:
            raise unittest.SkipTest('Explicit isolated Python build tools and npm10.8.2 CLI are required; no tools installed by this test.')
        cls.build, cls.npm, cls.node = Path(build), Path(npm), Path(node)
        if not cls.build.is_file() or not cls.npm.is_file():
            raise RuntimeError('Explicit SDK tooling paths must exist.')
        cls.env = {k:v for k,v in os.environ.items()
            if k not in ('PYTHONPATH','PYTHONHOME','NODE_PATH','NODE_OPTIONS')
            and not k.startswith(('EVLAB_','LAB_'))}
        cls.env['PATH'] = str(cls.node.parent) + os.pathsep + str(ROOT / 'node_modules/.bin') + os.pathsep + cls.env.get('PATH','')
        version = subprocess.check_output([str(cls.node), str(cls.npm), '--version'], env=cls.env, text=True).strip()
        if version != '10.8.2':
            raise RuntimeError('Artifact qualification requires declared npm10.8.2, not ' + version)
        check = "import importlib.metadata as m; assert {k:m.version(k) for k in ['build','setuptools','wheel']}=={'build':'1.2.2.post1','setuptools':'80.9.0','wheel':'0.45.1'}"
        subprocess.run([str(cls.build), '-I', '-c', check], env=cls.env, check=True, capture_output=True)
        parent = ROOT / '.local'; parent.mkdir(exist_ok=True)
        cls.output = Path(tempfile.mkdtemp(prefix='sdk-artifact-',dir=parent))
        cls.env['npm_config_userconfig'] = str(cls.output / 'empty-user-npmrc')
        cls.env['npm_config_globalconfig'] = str(cls.output / 'empty-global-npmrc')
        for p in ('empty-user-npmrc','empty-global-npmrc'):(cls.output / p).write_text('')
        cls.sources = cls.output / 'sources'
        for name in ('python','typescript'):
            shutil.copytree(ROOT / 'packages/clients' / name, cls.sources / name,
                ignore=shutil.ignore_patterns('dist','build','*.egg-info','__pycache__','node_modules'))
        cls.artifacts = cls.output / 'artifacts'; cls.artifacts.mkdir()
        cls.consumer = cls.output / 'typescript-consumer'; cls.consumer.mkdir()
        (cls.consumer / 'package.json').write_text('{"name":"owned-installed-sdk","private":true,"type":"module"}\n')
        cls.source_consumer = cls.output / 'source-consumer'; cls.source_consumer.mkdir()
        (cls.source_consumer / 'package.json').write_text('{"name":"owned-source-sdk","private":true,"type":"module"}\n')
        cls.command([cls.node,cls.npm,'install','--offline','--ignore-scripts','--no-audit','--no-fund',cls.sources/'typescript'],cls.source_consumer,'source-a-install')
        probe = "import {Client} from '@ev-lab/client'; console.log(typeof Client)"
        before = subprocess.run([str(cls.node),'--input-type=module','-e',probe],cwd=cls.source_consumer,env=cls.env,capture_output=True,text=True)
        (cls.output / 'source-a-import.log').write_text(before.stdout + before.stderr)
        cls.source_a = {'exit':before.returncode,'missingEntryPoint':'ERR_MODULE_NOT_FOUND' in before.stderr}
        cls.command([cls.node,cls.npm,'run','build'],cls.sources/'typescript','explicit-package-build')
        cls.source_b = cls.command([cls.node,'--input-type=module','-e',probe],cls.source_consumer,'source-b-import').strip()
        cls.command([cls.node,cls.npm,'pack','--ignore-scripts','--json','--pack-destination',cls.artifacts],cls.sources/'typescript','npm-pack')
        cls.command([cls.build,'-I','-m','build','--no-isolation','--wheel','--sdist','--outdir',cls.artifacts,cls.sources/'python'],cls.output,'python-build')
        cls.command([sys.executable,'-m','venv',cls.output/'python-consumer'],cls.output,'python-venv')
        cls.python = cls.output / 'python-consumer/bin/python'
        cls.command([cls.python,'-I','-m','pip','install','--no-deps','--no-index',next(cls.artifacts.glob('*.whl'))],cls.output,'wheel-install')
        cls.command([cls.node,cls.npm,'install','--offline','--ignore-scripts','--no-audit','--no-fund',next(cls.artifacts.glob('*.tgz'))],cls.consumer,'tarball-install')
        cls.input_pins = {str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest()
            for p in [*list((ROOT/'packages/clients/python').rglob('*.py')),
                      ROOT/'packages/clients/python/pyproject.toml',ROOT/'packages/clients/python/README.md',
                      *list((ROOT/'packages/clients/typescript/src').glob('*.ts')),
                      ROOT/'packages/clients/typescript/package.json',ROOT/'packages/clients/typescript/README.md',
                      ROOT/'packages/clients/examples/authorization-quickstart.ts']}
        cls.observations = []

    @classmethod
    def tearDownClass(cls):
        if not hasattr(cls,'output'):return
        stable = all(hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h for p,h in cls.input_pins.items())
        report = {'format':'evlab-installed-sdk-artifact-tests@1','scope':'Finite artifact installation and controlled loopback checks only; no native API, identity, registry or additional OS acceptance.',
            'npm':'10.8.2','node':subprocess.check_output([str(cls.node),'--version'],text=True).strip(),
            'sourceInputs':cls.input_pins,'sourceInputsStable':stable,'sourceA':cls.source_a,
            'sourceB':{'importedClientType':cls.source_b},'observations':cls.observations,
            'artifacts':getattr(cls,'inventory',[]),'publicationGuard':getattr(cls,'guard_count',None)}
        (cls.output / 'report.json').write_text(json.dumps(report,indent=2)+'\n')
        print('SDK artifact evidence: ' + str(cls.output / 'report.json'))
        if not stable:raise AssertionError('SDK inputs changed during installed-artifact tests.')

    def test_01_explicit_build_resolves_fresh_source_entrypoint(self):
        self.assertEqual(self.source_a,{'exit':1,'missingEntryPoint':True})
        self.assertEqual(self.source_b,'function')
        self.observations.append('Fresh source import fails before explicit build; same installed source package imports after npm run build.')

    def test_02_actual_archives_are_closed_and_publication_safe(self):
        inventory=[]
        for path in sorted(self.artifacts.iterdir()):
            if path.suffix=='.whl':
                with zipfile.ZipFile(path) as a:names=a.namelist()
                self.assertEqual(set(names), {
                    'evcharginglab/__init__.py', 'evcharginglab/operations.py',
                    'ev_lab_client-0.1.0.dist-info/METADATA', 'ev_lab_client-0.1.0.dist-info/WHEEL',
                    'ev_lab_client-0.1.0.dist-info/top_level.txt', 'ev_lab_client-0.1.0.dist-info/RECORD'
                })
                self.assertEqual(path.name, 'ev_lab_client-0.1.0-py3-none-any.whl')
            else:
                with tarfile.open(path) as a:names=a.getnames()
                if path.suffix=='.tgz':
                    self.assertEqual(path.name, 'ev-lab-client-0.1.0.tgz')
                    self.assertEqual(set(names), {'package/package.json', 'package/README.md'} | {
                        'package/dist/'+module+suffix for module in ('index','operations','operation_limits')
                        for suffix in ('.js','.d.ts')
                    })
                else:self.assertTrue(any(n.endswith('/README.md') for n in names))
            inventory.append({'name':path.name,'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'members':names})
        self.assertEqual(len(inventory),3)
        type(self).inventory=inventory
        type(self).guard_count=assert_no_normative_assets(self.artifacts)
        self.assertEqual(self.guard_count,3)
        self.observations.append('Wheel, sdist and npm tarball actual member inventory and project publication guard passed; package documentation included.')

    def test_03_installed_origins_and_complete_catalogs(self):
        catalog=json.loads((ROOT/'packages/clients/operations.json').read_text())
        (self.output/'expected-catalog.json').write_text(json.dumps(catalog))
        py="""import importlib.metadata,json,pathlib,sys,evcharginglab
from evcharginglab.operations import OPERATIONS
p=pathlib.Path(evcharginglab.__file__).resolve();assert p.is_relative_to(pathlib.Path(sys.prefix));assert 'site-packages' in p.parts
assert importlib.metadata.version('ev-lab-client')=='0.1.0'
assert OPERATIONS==json.loads(pathlib.Path('../expected-catalog.json').read_text())['operations']
print(json.dumps({'origin':str(p),'operations':len(OPERATIONS)}))
"""
        value=json.loads(self.command([self.python,'-I','-c',py],self.output/'python-consumer','python-origin'))
        self.assertEqual(value['operations'],len(catalog['operations']))
        js="""import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {fileURLToPath} from 'node:url';
import {Client} from '@ev-lab/client';import {OPERATIONS} from '@ev-lab/client/dist/operations.js';
assert.equal(typeof Client,'function');assert.deepEqual(OPERATIONS,JSON.parse(readFileSync('../expected-catalog.json')).operations);
console.log(JSON.stringify({origin:fileURLToPath(import.meta.resolve('@ev-lab/client')),operations:OPERATIONS.length}));"""
        value=json.loads(self.command([self.node,'--input-type=module','-e',js],self.consumer,'typescript-origin'))
        self.assertIn('/typescript-consumer/node_modules/@ev-lab/client/dist/index.js',value['origin'])
        self.assertFalse((self.consumer/'node_modules/@ev-lab/client').is_symlink())
        self.observations.append('Installed wheel and non-symlink npm artifact origins verified; complete operation/schema metadata matches current discovery. This is not runtime response-schema validation.')

    def test_04_installed_types_and_original_authorization_example(self):
        shutil.copy2(ROOT/'packages/clients/examples/authorization-quickstart.ts',self.consumer/'authorization-quickstart.ts')
        (self.consumer/'typed-literals.ts').write_text("import {Client} from '@ev-lab/client';declare const c:Client;c.call('runs201.journal',{id:'original'});\n// @ts-expect-error Unknown operation IDs must not widen to string.\nc.call('not.released');\n")
        self.command([self.node,ROOT/'node_modules/typescript/bin/tsc','--noEmit','--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext','--strict','--skipLibCheck','authorization-quickstart.ts','typed-literals.ts'],self.consumer,'installed-types')
        self.observations.append('Unchanged original authorization example and known/unknown operation literals compile against installed artifact declarations, with no root tsconfig paths alias.')

    def test_05_public_examples_execute_and_errors_remain_structured(self):
        requests=[]
        class Handler(BaseHTTPRequestHandler):
            def log_message(self,*args):pass
            def do_GET(self):
                requests.append(self.path)
                if self.path.endswith('/stations/revoked'):
                    data=json.dumps({'error':{'code':'UNAUTHENTICATED','message':'Controlled expired or revoked grant','requestId':'owned401','retryable':False}}).encode()
                    self.send_response(401)
                    self.send_header('Content-Type','application/json')
                    self.send_header('Content-Length',str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                    return
                missing='/stations/missing' in self.path
                value={'error':{'code':'NOT_FOUND','message':'Controlled missing station','fieldErrors':{'id':'missing'},'requestId':'owned404','retryable':False}} if missing else {'items':[],'nextCursor':None}
                data=json.dumps(value).encode();self.send_response(404 if missing else 200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
        server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        origin='http://127.0.0.1:'+str(server.server_port)
        env={**self.env,'EVLAB_TOKEN':'owned-controlled-fixture','EVLAB_WORKSPACE_ID':'owned','EVLAB_ENVIRONMENT_ID':'local','EVLAB_BASE_URL':origin}
        try:
            examples={}
            for n in ast.walk(ast.parse((ROOT/'scripts/website_content.py').read_text())):
                if isinstance(n,ast.Assign) and isinstance(n.value,ast.Constant) and isinstance(n.value.value,str):
                    text=n.value.value
                    if text.startswith("import { Client } from '@ev-lab/client';"):examples['ts']=text
                    if text.startswith('import os\nfrom evcharginglab import Client'):examples['py']=text
            self.assertEqual(set(examples),{'py','ts'})
            (self.consumer/'public.ts').write_text(examples['ts'].replace('http://127.0.0.1:8787',origin))
            pyfile=self.output/'python-consumer/public.py';pyfile.write_text(examples['py'].replace('http://127.0.0.1:8787',origin))
            self.command([self.node,ROOT/'node_modules/typescript/bin/tsc','--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext','--strict','--skipLibCheck','--types','node','--typeRoots',ROOT/'node_modules/@types','public.ts'],self.consumer,'public-types',env)
            self.command([self.node,'public.js'],self.consumer,'public-typescript',env)
            self.command([self.python,'-I',pyfile],self.output/'python-consumer','public-python',env)
            py="""import os
from evcharginglab import Client,LabError
c=Client(base_url=os.environ['EVLAB_BASE_URL'],token='owned-controlled-fixture',workspace_id='owned',environment_id='local')
try:c.stations.get('missing')
except LabError as e:assert(e.code,e.status,e.request_id,e.field_errors,e.retryable)==('NOT_FOUND',404,'owned404',{'id':'missing'},False)
else:raise AssertionError('Missing structured error')
try:c.stations.get('revoked')
except LabError as e:assert(e.code,e.status,e.request_id,e.retryable)==('UNAUTHENTICATED',401,'owned401',False)
else:raise AssertionError('Missing revoked credential error')
"""
            self.command([self.python,'-I','-c',py],self.output/'python-consumer','python-error',env)
            js="import assert from 'node:assert/strict';import {Client,LabError} from '@ev-lab/client';const c=new Client({baseUrl:process.env.EVLAB_BASE_URL,token:'owned-controlled-fixture',workspaceId:'owned',environmentId:'local'});await assert.rejects(()=>c.stations.get('missing'),e=>e instanceof LabError&&e.code==='NOT_FOUND'&&e.status===404&&e.requestId==='owned404'&&e.fieldErrors.id==='missing'&&!e.retryable);"
            js+="await assert.rejects(()=>c.stations.get('revoked'),e=>e instanceof LabError&&e.code==='UNAUTHENTICATED'&&e.status===401&&e.requestId==='owned401'&&!e.retryable);"
            self.command([self.node,'--input-type=module','-e',js],self.consumer,'typescript-error',env)
            self.assertEqual(len(requests),6)
            self.assertEqual(sum(path.endswith('/stations/revoked') for path in requests),2)
            self.observations.append('Public TS example compiled and both public examples executed against a controlled loopback fixture, changing only API origin. Both installed clients retained controlled 404 and 401 code/status/request IDs, with no automatic retry. Native product API remains separate.')
        finally:
            server.shutdown();server.server_close();thread.join()


if __name__=='__main__':unittest.main(verbosity=2)
