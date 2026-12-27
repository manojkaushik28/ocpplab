"""Offline map keeps missing/invalid locations out without hiding valid list identities."""
import base64,json,subprocess,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class SiteProjection(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cache=ROOT/'.local/dev048/projection';cache.mkdir(parents=True,exist_ok=True);subprocess.run([str(ROOT/'node_modules/.bin/tsc'),'--target','ES2022','--module','ES2022','--strict','--skipLibCheck','--outDir',str(cache),str(ROOT/'packages/ui/site_map.ts')],cwd=ROOT,check=True,capture_output=True);cls.url='data:text/javascript;base64,'+base64.b64encode((cache/'site_map.js').read_bytes()).decode()
 def evaluate(self,code):
  result=subprocess.run(['node','--input-type=module','-e','import {siteClusters} from '+json.dumps(self.url)+';\n'+code],capture_output=True,text=True,cwd=ROOT,timeout=10);self.assertEqual(result.returncode,0,result.stderr);return json.loads(result.stdout)
 def test_missing_and_nonfinite_coordinates_never_become_a_fabricated_origin(self):
  result=self.evaluate("console.log(JSON.stringify(siteClusters([null,{}, {id:'a',latitude:null,longitude:null},{id:'b',latitude:'0',longitude:0},{id:'c',latitude:NaN,longitude:0},{id:'d',latitude:0,longitude:Infinity},{id:'e',latitude:91,longitude:0},{id:'valid',name:'Origin',latitude:0,longitude:0}].filter(Boolean))));");self.assertEqual([s['id'] for c in result for s in c['sites']],['valid']);self.assertEqual((result[0]['x'],result[0]['y']),(360,160))
 def test_display_clusters_preserve_explicit_unique_ids_and_project_poles_within_grid(self):
  result=self.evaluate("const rows=[{id:'north',latitude:90,longitude:-180},{id:'south',latitude:-90,longitude:180},{id:'a',latitude:0,longitude:0},{id:'b',latitude:0.1,longitude:0.1},{id:'a',latitude:40,longitude:40}];console.log(JSON.stringify(siteClusters(rows)));");self.assertEqual(len(result),3);self.assertEqual(sorted(s['id'] for c in result for s in c['sites']),['a','b','north','south']);self.assertEqual(sorted(len(c['sites']) for c in result),[1,1,2]);self.assertTrue(all(8<=c['x']<=712 and 8<=c['y']<=312 for c in result))
if __name__=='__main__':unittest.main(verbosity=2)
