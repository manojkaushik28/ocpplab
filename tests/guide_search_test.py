"""Static guide publication and scoped search tests. No server or browser."""
from html.parser import HTMLParser
from pathlib import Path
import json
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from pages import public_pages
from website_content import public_guide_search


class GuideDirectory(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.cards = []
        self.current = None
        self.field = None
        self.form = None
        self.directory = False
        self.scripts = []
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == 'form' and 'data-guide-form' in attributes:
            self.form = attributes
        if tag == 'details' and attributes.get('id') == 'guide-directory':
            self.directory = True
        if tag == 'script':
            self.scripts.append(attributes.get('src'))
        if 'data-public-guide' in attributes:
            self.current = {'inDirectory': self.directory, 'hidden': 'hidden' in attributes}
            self.cards.append(self.current)
        if self.current is not None:
            if tag == 'a':
                self.current['route'] = attributes['href']
            if tag == 'span' and attributes.get('class') == 'text-link':
                self.current['action'] = ''
                self.field = 'action'
            elif tag in ('span', 'h3', 'p'):
                self.field = tag
                self.current[tag] = ''

    def handle_data(self, data):
        if self.current is not None and self.field:
            self.current[self.field] += data

    def handle_endtag(self, tag):
        if tag == self.field or (tag == 'span' and self.field == 'action'):
            self.field = None
        if tag == 'li':
            self.current = None
        if tag == 'details':
            self.directory = False


class PublicGuideSearch(unittest.TestCase):
    def test_guides_have_exact_sdk_examples_and_links(self):
        from session_history_guide_test import Guide
        pages = public_pages()
        directory = GuideDirectory(pages['/docs'][2])
        for route, title, prefix, module in [
                ('/docs/test-tariffs', 'test tariffs', 'tariff', 'test_tariffs'),
                ('/docs/virtual-sites', 'virtual sites', 'sites', 'sites'),
                ('/docs/health', 'internal health', 'health', 'health'),
                ('/docs/scheduled-runs', 'scheduled runs', 'schedule', 'schedules'),
                ('/docs/run-evidence', 'run evidence', 'inspection', 'run_inspection')]:
            with self.subTest(route=route):
                guide = Guide(pages[route][2])
                self.assertEqual(len(guide.ids), len(set(guide.ids)))
                for language, extension in [('python', 'py'), ('typescript', 'ts')]:
                    source = ROOT / 'packages/clients/examples' / (module + '.' + extension)
                    self.assertEqual(guide.examples[prefix + '-' + language], source.read_text())
                for link in guide.links:
                    target, _, anchor = link.partition('#')
                    self.assertIn(target, pages)
                    if anchor:
                        self.assertIn(anchor, Guide(pages[target][2]).ids)
                self.assertEqual([card['route'] for card in directory.cards
                                  if title in card['h3'].lower()], [route])

    def test_metadata_and_links_in_built_site(self):
        routes = json.loads((ROOT / 'dist/routes.json').read_text())
        pages = public_pages()
        allowed = {route: page for route, page in pages.items()
                   if route in ('/product', '/developers') or route.startswith(('/docs/', '/product/', '/developers/'))}
        module = '/assets/apps/website/src/guide_search.js'
        for route, file in routes.items():
            source = (ROOT / 'dist' / file).read_text()
            page = GuideDirectory(source)
            if route != '/docs':
                self.assertNotIn(module, page.scripts)
                self.assertFalse(page.cards)
                continue
            self.assertEqual(page.scripts.count(module), 1)
            self.assertTrue((ROOT / 'dist' / module[1:]).is_file())
            self.assertIn('hidden', page.form)
            self.assertEqual(page.form['role'], 'search')
            self.assertIn('<summary>Browse all public guides</summary>', source)
            self.assertIn('Choose a workflow', source)
            self.assertEqual(len(page.cards), len(allowed))
            self.assertEqual({card['route'] for card in page.cards}, set(allowed))
            cli = next(card for card in page.cards if card['route'] == '/developers/cli')
            self.assertEqual(cli['action'], 'Use the CLI')
            for card in page.cards:
                self.assertTrue(card['inDirectory'])
                self.assertFalse(card['hidden'])
                self.assertIn(card['route'], routes)
                title, description, _, label, _ = allowed[card['route']]
                self.assertEqual((card['h3'], card['p'], card['span']), (title, description, label))

    def test_public_metadata_only_and_noncanonical_routes_denied(self):
        page = ('Guide <one>', 'Get "a" & "b"', 'PRIVATE_BODY_SENTINEL', 'Docs', False)
        source = public_guide_search({'/docs/one': page, '/platform': page, '/developer/authorize': page})
        self.assertNotIn('PRIVATE_BODY_SENTINEL', source)
        self.assertNotIn('/platform', source)
        self.assertNotIn('/developer/authorize', source)
        card, = GuideDirectory(source).cards
        self.assertEqual((card['h3'], card['p']), page[:2])
        for route in ('/docs/../private', '/docs//secret', '/docs/one?query', '/docs/#internal'):
            with self.subTest(route=route), self.assertRaises(ValueError):
                public_guide_search({route: page})

    def test_emitted_module_with_controlled_dom(self):
        subprocess.run(['node', '--experimental-default-type=module', '--test',
                        'tests/fixtures/guide_search.test.mjs'], cwd=ROOT, check=True, timeout=15)


if __name__ == '__main__':
    unittest.main(verbosity=2)
