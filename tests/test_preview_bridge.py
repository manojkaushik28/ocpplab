from pathlib import Path
import json,subprocess,unittest
ROOT=Path(__file__).resolve().parents[1]
class PublicPreviewBridge(unittest.TestCase):
 def test_shipped_bridge_preference_failure_focus_queue_and_copy(self):
  p=subprocess.run(['node','--experimental-vm-modules','tests/preview_bridge.mjs'],cwd=ROOT,text=True,capture_output=True,timeout=15)
  self.assertEqual(p.returncode,0,p.stdout+p.stderr);self.assertEqual(json.loads(p.stdout)['checks'],9)
 def test_uninitialized_preview_is_pending_with_static_path(self):
  from html.parser import HTMLParser
  class Controls(HTMLParser):
   def __init__(self):super().__init__();self.controls=[]
   def handle_starttag(self,tag,attrs):
    a=dict(attrs)
    if 'data-demo-action' in a or 'data-failure-toggle' in a:self.controls.append(a)
  source=(ROOT/'dist/demo/index.html').read_text();controls=Controls();controls.feed(source)
  self.assertEqual(len(controls.controls),10);self.assertTrue(all('disabled' in a for a in controls.controls))
  self.assertNotIn('✓ Pass',source);self.assertIn('Read the static sample report',source);self.assertIn('Pending',source)
  # Static completed sample remains a meaningful independent HTML document.
  report=(ROOT/'dist/sample-report/index.html').read_text();self.assertIn('Expected 123 Wh',report);self.assertIn('Not certification',report)
if __name__=='__main__':unittest.main()
