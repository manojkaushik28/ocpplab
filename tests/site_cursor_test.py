"""Exercise site and fleet paging and recovery using the actual handlers and controlled ports."""
from pathlib import Path
import json
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class SiteCursor(unittest.TestCase):
    def test_paging_and_recovery(self):
        self.assertGreaterEqual(shutil.disk_usage(ROOT).free, 1024**3)
        build = """
        const esbuild=require('esbuild'), path=require('node:path');
        const ports=path.resolve('tests/fixtures/session_filters/ports.ts');
        const controlled=new Map([
          ['apps/api/site_query.ts',new Set(['./store','./operation_authority'])],
          ['apps/console/site_management.ts',new Set(['./auth.js','./context.js','./catalog.js'])],
          ['apps/api/fleet_inventory.ts',new Set(['./store','./operation_authority','./model_policy'])],
          ['apps/console/fleet_inventory.ts',new Set(['./context.js','./fleet_deployment.js','./fleet_energy.js'])]
        ]);
        const edges=[];
        esbuild.build({
          entryPoints:['tests/fixtures/site_cursor/tests.ts','tests/fixtures/site_cursor/fleet.ts'],outdir:process.argv[1],
          outExtension:{'.js':'.cjs'}, format:'cjs',platform:'node',bundle:true,metafile:true,logLevel:'silent',
          plugins:[{name:'site-ports',setup(build){
            build.onResolve({filter:/^\\./},args=>{
              const importer=path.relative(process.cwd(),args.importer);
              if(!controlled.get(importer)?.has(args.path))return;
              edges.push(args.path);
              if(['./catalog.js','./model_policy','./fleet_deployment.js','./fleet_energy.js','./store'].includes(args.path)){
                return {path:args.path,namespace:'site-ports'};
              }
              return {path:ports};
            });
            build.onLoad({filter:/.*/,namespace:'site-ports'},()=>({
              resolveDir:process.cwd(),contents:'export {verifyScope} from "./tests/fixtures/session_filters/ports.ts"; export const STATION_FIELDS="id,identity";'+
               'export function siteScreen(){throw Error("Unexpected legacy screen");}'+
               'export function bindDeployment(){} export function bindFleetEnergy(){}'+
               'export function deploymentPanel(){throw Error("Unexpected deployment panel");}'+
               'export function energyPanel(){throw Error("Unexpected energy panel");}'+
               'export function modelResource(){throw Error("Unexpected model");}'
            }));
            build.onLoad({filter:/apps\\/website\\/src\\/bridge\\.ts$/},args=>{
              const source=require('node:fs').readFileSync(args.path,'utf8');
              const start=source.indexOf('export function escapeHtml');
              const end=source.indexOf(String.fromCharCode(10)+'}',source.indexOf('export function statusBadge'))+2;
              if(start<0||end<=start)throw Error('Missing HTML escaping');
              return {contents:source.slice(start,end),loader:'ts'};
            });
          }}]
        }).then(({metafile})=>{
          if(edges.length!==11||!metafile.inputs['apps/api/site_query.ts']||
             !metafile.inputs['apps/console/site_management.ts'])throw Error('Incorrect test closure');
          process.stdout.write(JSON.stringify(Object.keys(metafile.inputs)));
        });
        """
        with tempfile.TemporaryDirectory(prefix='evlab-site-cursor-') as temp:
            compiled = subprocess.run(['node', '-e', build, temp], cwd=ROOT,
                                      capture_output=True, text=True, timeout=15)
            self.assertEqual(compiled.returncode, 0, compiled.stderr)
            inputs = json.loads(compiled.stdout)
            self.assertFalse(any(p.startswith('node_modules/') for p in inputs))
            self.assertNotIn('apps/console/auth.ts', inputs)
            self.assertNotIn('apps/api/store.ts', inputs)
            self.assertIn('apps/api/fleet_inventory.ts', inputs)
            self.assertIn('apps/console/fleet_inventory.ts', inputs)
            result = subprocess.run(['node', '--test', str(Path(temp)/'tests.cjs'),str(Path(temp)/'fleet.cjs')], cwd=ROOT,
                                    capture_output=True, text=True, timeout=15)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertIn('# pass 11', result.stdout.splitlines())
            self.assertIn('# fail 0', result.stdout.splitlines())


if __name__ == '__main__':
    unittest.main()
