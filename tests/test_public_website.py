"""Crawl actual built customer pages over HTTP, including fragments and publication boundaries."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit,unquote
import json,subprocess,sys,unittest
from test_http import PreviewBoundaries
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from pages import public_pages

class Page(HTMLParser):
 def __init__(self,source):
  super().__init__();self.ids=[];self.refs=[];self.h1=0;self.metadata={};self.codes={};self.code_id=None;self.text=[];self.feed(source)
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if a.get('id'):self.ids.append(a['id'])
  if tag=='h1':self.h1+=1
  if tag=='meta' and a.get('name'):self.metadata[a['name']]=a.get('content','')
  for k in ['href','src']:
   if a.get(k):self.refs.append(a[k])
  if tag=='pre':self.code_id=a.get('id');self.codes[self.code_id]=''
 def handle_endtag(self,tag):
  if tag=='pre':self.code_id=None
 def handle_data(self,data):
  self.text.append(data)
  if self.code_id:self.codes[self.code_id]+=data

class PublicWebsite(unittest.TestCase):
 # Reuse only the HTTP fixture; test_http discovers its seven boundary cases once.
 fetch=PreviewBoundaries.fetch
 tearDownClass=PreviewBoundaries.__dict__['tearDownClass']
 @classmethod
 def setUpClass(cls):
  PreviewBoundaries.setUpClass.__func__(cls);cls.pages={}
  for route in public_pages():
   status,source,_=cls.fetch(cls,route);assert status==200,route
   cls.pages[route]=(source,Page(source))
 def test_public_route_link_and_fragment_graph(self):
  for route,(_,page) in self.pages.items():
   for ref in page.refs:
    with self.subTest(route=route,ref=ref):
     url=urlsplit(ref);self.assertFalse(url.scheme in ['javascript','data']);self.assertNotEqual(ref,'#')
     if url.scheme:continue
     path=url.path.rstrip('/') or (route if not url.path else '/')
     status,source,_=self.fetch(path);self.assertEqual(status,200)
     if url.fragment:self.assertIn(unquote(url.fragment),Page(source).ids)
 def test_semantic_titles_metadata_and_unique_ids(self):
  for route,(source,page) in self.pages.items():
   with self.subTest(route=route):
    self.assertEqual(page.h1,1);self.assertFalse([k for k,v in Counter(page.ids).items() if v>1]);self.assertGreater(len(page.metadata['description']),20);self.assertEqual(page.metadata['robots'],'noindex,nofollow');self.assertIn('Skip to content',source)
 def test_core_product_and_developer_entrypoints_are_real(self):
  expected=['virtual-stations','test-runs','evidence','offline-playground','fleet-tools','automation']
  for path in ['/product/'+x for x in expected]+['/developers/'+x for x in ['sdk','cli','mcp','ai-agents']]:
   source,page=self.pages[path];self.assertIn('/platform',page.refs);self.assertIn('Continue from here',source)
  self.assertIn('read-only',self.pages['/developers/mcp'][0].lower());self.assertIn('not registry-published',self.pages['/developers/sdk'][0]);self.assertIn('grants no API access',self.pages['/developers/ai-agents'][0])
 def test_home_and_samples_preserve_honest_conversion(self):
  home=self.pages['/'][0];self.assertIn('Open Platform',home);self.assertIn('Read Quickstart',home);self.assertIn('No live charger connection',home)
  for path in ['/','/demo','/sample-report']:
   source,page=self.pages[path];self.assertIn('synthetic',source.lower());self.assertIn('/sample-report',page.refs);self.assertIn('data-demo-error',source) if path!='/sample-report' else None
  self.assertNotIn('Book a Demo',home);self.assertNotIn('<form',home);self.assertNotIn('first-release target',home)
 def test_current_claims_match_generated_catalog_and_private_boundary(self):
  catalog=json.loads((ROOT/'packages/clients/operations.json').read_text());api=self.pages['/docs/api'][0]
  self.assertEqual(len(catalog['operations']),117);self.assertIn(catalog['revision'],api);self.assertIn('117 environment operations',api)
  self.assertIn('28 request forms',self.pages['/protocols/ocpp/1.6j'][0]);self.assertIn('seven actions',self.pages['/protocols/ocpp/1.6j'][0]);self.assertIn('No charger deployment',self.pages['/developers/mcp'][0])
  self.assertIn('28 request actions',self.pages['/product/offline-playground'][0]);self.assertIn('planned',self.pages['/protocols'][0].lower())
  coverage=self.pages['/protocols'][0];self.assertIn('Local five-action subset',coverage);self.assertIn('TransactionEvent',coverage);self.assertIn('Retained event/attempt journals',coverage);self.assertIn('/docs/api/reference#operation-runs201-create',coverage)
 def test_version_specific_guidance_preserves_implemented_scope(self):
  catalog=json.loads((ROOT/'packages/clients/operations.json').read_text());ops={op['id']:op for op in catalog['operations']}
  product=self.pages['/product'][0];faq=self.pages['/faq'][0];protocols=self.pages['/protocols'][0];api=self.pages['/docs/api'][0]
  self.assertNotIn('later protocol versions remain planned',product)
  self.assertIn('/protocols#ocpp201-workflow',product);self.assertIn('ocpp201-workflow',self.pages['/protocols'][1].ids)
  self.assertIn('OCPP 2.0.1',faq);self.assertIn('TransactionEvent',faq)
  self.assertEqual(ops['runs201.report']['capability'],'export');self.assertIn('JSON only',api);self.assertIn('JSON/JUnit',api)
  self.assertEqual(ops['runs201.journal']['capability'],'read');self.assertIn('/docs/api/reference#operation-runs201-journal',api);self.assertIn('that exact read operation',api)
  self.assertIn('64 KiB',self.pages['/developers/cli'][0]);self.assertIn('If-Match',self.pages['/developers/cli'][0])
  self.assertIn('Selected internal OCPP subsets',self.pages['/'][0]);self.assertIn('OCPP 1.6J + OCPP 2.0.1',self.pages['/'][0])
  # These inherited guides intentionally describe the first1.6 workflow only.
  self.assertIn('Internal OCPP 1.6J subset',self.pages['/product/evidence'][0]);self.assertIn('synthetic',self.pages['/demo'][0].lower())
 def test_no_obsolete_fixture_or_private_instructions_in_customer_pages(self):
  forbidden=['Viewer is the default identity','SDKs and MCP are not released','Developer packages and external integrations remain planned','/w/pilot','/api/dev/session','npm run dev:fixtures','docs/90_decision','.local/identity/secrets']
  for route,(source,_) in self.pages.items():
   for text in forbidden:self.assertNotIn(text,source,route)
 def test_copy_examples_are_progressive_and_source_addressable(self):
  for route,(source,page) in self.pages.items():
   for target in __import__('re').findall(r'data-copy-example="([^"]+)" hidden',source):
    self.assertIn(target,page.codes);self.assertTrue(page.codes[target].strip())
  self.assertIn('stations.list',self.pages['/developers/cli'][1].codes['cli-list'])
  self.assertIn('from evcharginglab import Client',self.pages['/developers/sdk'][1].codes['sdk-python'])
 def test_customer_setup_uses_real_commands_and_safe_recovery(self):
  source,page=self.pages['/docs/local-setup'];commands=page.codes['setup-commands'];self.assertIn('npm ci --ignore-scripts',commands);self.assertIn('python3 scripts/doctor.py --before-install',commands);self.assertIn('npm run standards:fetch',commands);self.assertEqual(page.codes['startup-command'],'python3 scripts/dev_local.py');self.assertNotIn('development-identities',source);self.assertNotIn('docker compose down -v',source);self.assertIn('macOS ARM64',source);self.assertIn('/docs/quickstart',page.refs)
 def test_enquiry_pages_default_to_unconfigured_without_fabricated_submission(self):
  for route in ['/contact','/request-demo','/plans']:
   source,page=self.pages[route];self.assertIn('data-enquiry-root',source);self.assertIn('Enquiry delivery is not configured',source);self.assertNotIn('<form',source);self.assertIn('/platform',page.refs);self.assertIn('/demo',page.refs)
  self.assertEqual(self.fetch('/api/public/enquiries/config')[0],503)
 def test_static_path_does_not_require_private_services(self):
  self.assertEqual(self.fetch('/v1/catalog')[0],503)
  self.assertEqual(self.fetch('/mcp')[0],503)
  for route in ['/','/developers/sdk','/product/evidence','/sample-report']:
   self.assertEqual(self.fetch(route)[0],200)
  # Normal account entry remains real: never a fixture or fabricated tenant.
  self.assertIn('id="platform-access"',self.pages['/platform'][0]);self.assertNotIn('LAB-AC-001',self.pages['/platform'][0])

# Avoid importing the base class as a second discoverable seven-test suite.
def load_tests(loader,tests,pattern):return loader.loadTestsFromTestCase(PublicWebsite)
if __name__=='__main__':unittest.main()
