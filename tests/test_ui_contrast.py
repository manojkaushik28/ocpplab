"""Numerical shared-token contrast gates, supplementary to rendered/state review."""
from pathlib import Path
import re,unittest
ROOT=Path(__file__).resolve().parents[1]
def rgb(value):
 value=value.removeprefix('#')
 if len(value)==3:value=''.join(v*2 for v in value)
 if not re.fullmatch('[0-9a-fA-F]{6}',value):raise ValueError('Expected an opaque RGB token.')
 return [int(value[n:n+2],16)/255 for n in (0,2,4)]
def luminance(value):
 linear=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb(value)]
 return sum(a*b for a,b in zip(linear,[.2126,.7152,.0722]))
def ratio(a,b):
 x,y=sorted([luminance(a),luminance(b)]);return (y+.05)/(x+.05)
class SharedContrast(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  source=(ROOT/'packages/ui/tokens.css').read_text();cls.themes={name:dict(re.findall(r'--([a-z-]+):([^;}]+)',body)) for name,body in [('light',re.search(r':root\{([^}]+)',source)[1]),('dark',re.search(r':root\[data-theme=dark\]\{([^}]+)',source)[1])]};cls.themes['dark']={**cls.themes['light'],**cls.themes['dark']}
 def test_normal_and_secondary_text_on_shared_surfaces(self):
  for theme,t in self.themes.items():
   for fg in ['ink','muted']:
    for bg in ['surface','bg','sidebar','soft','hover','code']:
     with self.subTest(theme=theme,foreground=fg,background=bg):self.assertGreaterEqual(ratio(t[fg],t[bg]),4.5)
 def test_semantic_status_text_has_readable_paired_background(self):
  for theme,t in self.themes.items():
   for name in ['success','warning','danger']:
    with self.subTest(theme=theme,status=name):self.assertGreaterEqual(ratio(t[name],t[name+'-bg']),4.5)
 def test_primary_action_and_neutral_focus(self):
  for theme,t in self.themes.items():
   with self.subTest(theme=theme):
    self.assertGreaterEqual(ratio(t['accent'],t['on-accent']),4.5)
    for bg in ['surface','bg','soft']:self.assertGreaterEqual(ratio(t['accent'],t[bg]),3)
 def test_input_boundaries_remain_distinct_on_canvas_and_surface(self):
  for theme,t in self.themes.items():
   for bg in ['surface','bg']:
    with self.subTest(theme=theme,background=bg):self.assertGreaterEqual(ratio(t['field-border'],t[bg]),3)
if __name__=='__main__':unittest.main()
