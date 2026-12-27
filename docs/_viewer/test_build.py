"""Regression checks for canonical content, safe rendering and offline packaging."""
from pathlib import Path
import importlib.util
import json
import re
import unittest

spec=importlib.util.spec_from_file_location('viewer_build',Path(__file__).with_name('build.py'))
b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)

class ViewerBuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=b.build_data()

    def test_all_canonical_documents_embedded_once(self):
        expected={p.relative_to(b.DOCS).as_posix() for p in b.DOCS.rglob('*.md') if '_viewer' not in p.relative_to(b.DOCS).parts}
        self.assertEqual(expected,{d['id'] for d in self.data['docs']})
        self.assertEqual(len(expected),len(self.data['docs']))

    def test_business_to_functional_to_scenario_to_acceptance(self):
        data=self.data
        business={r['id'] for r in data['business']}
        scenarios={r['id'] for r in data['scenarios']}
        self.assertEqual(business,{i for r in data['requirements'] for i in r['business']})
        for r in data['requirements']:
            self.assertTrue(r['business']);self.assertLessEqual(set(r['business']),business)
            self.assertTrue(r['scenarios']);self.assertLessEqual(set(r['scenarios']),scenarios)
            self.assertIn('Acceptance',r['fields'])
        self.assertEqual(scenarios,{a['id'].replace('AC-','SCN-') for a in data['acceptance']})
        self.assertTrue(all('Not run' in a['status'] for a in data['acceptance']))

    def test_multirelease_requirement_keeps_later_phases(self):
        requirement=next(r for r in self.data['requirements'] if r['id']=='FR-SIM-003')
        for phase in ('R0','R1','R2'):
            self.assertIn(phase,requirement['release'])

    def test_indexes_match_canonical_release_and_scenario_mapping(self):
        data=self.data
        trace=data['tables']['91_traceability.md'][0]['rows']
        index=data['tables']['04_functional_requirements.md'][0]['rows']
        trace_by_id={re.search(r'FR-[A-Z]+-\d{3}',row[2])[0]:row for row in trace}
        index_by_id={re.search(r'FR-[A-Z]+-\d{3}',row[0])[0]:row for row in index}
        canonical={r['id'] for r in data['requirements']}
        self.assertEqual(canonical,set(trace_by_id))
        self.assertEqual(canonical,set(index_by_id))
        for requirement in data['requirements']:
            ident=requirement['id'];row=trace_by_id[ident]
            self.assertEqual(requirement['release'],row[-1],ident)
            self.assertEqual(requirement['release'],index_by_id[ident][-1],ident)
            self.assertEqual(set(requirement['scenarios']),set(re.findall(r'SCN-\d{2}',row[3])),ident)
            self.assertEqual({s.replace('SCN-','AC-') for s in requirement['scenarios']},set(re.findall(r'AC-\d{2}',row[4])),ident)

    def test_asynchronous_report_rows_keep_distinct_request_directions(self):
        rows=self.data['tables']['03_capability_and_protocol_coverage.md'][0]['rows']
        requests=[r for r in rows if r[3].startswith('GetBaseReport;')]
        reports=[r for r in rows if r[3].startswith('NotifyReport;')]
        self.assertEqual(len(requests),1)
        self.assertEqual(len(reports),1)
        self.assertTrue(requests[0][2].startswith('C→S;'))
        self.assertTrue(reports[0][2].startswith('S→C;'))

    def test_records_expose_titles_and_standalone_descriptions(self):
        for group in ('business','requirements','scenarios'):
            for record in self.data[group]:
                self.assertTrue(record['title'].strip(),record['id'])
                self.assertTrue(record['fields'].get('Description','').strip(),record['id'])
        for group in ('journeys','decisions','slices'):
            for record in self.data[group]:
                self.assertTrue(record['title'].strip(),record.get('id'))
                self.assertTrue(record['description'].strip(),record.get('id'))
        for doc in self.data['docs']:
            self.assertIn('**Description:** ',doc['raw'],doc['id'])
        for record in self.data['business']:
            for field in ('Business value','Expected business outcome','Priority','Proposed release','Scope and constraints','Business acceptance criteria'):
                self.assertTrue(record['fields'].get(field,''),record['id']+' '+field)

    def test_heading_renames_preserve_existing_deep_links(self):
        key='00_business_requirements.md#br-01--reach-a-first-test-result-quickly'
        self.assertEqual(self.data['anchorAliases'][key],'br-01--self-service-test-onboarding')
        for key,target in self.data['anchorAliases'].items():
            file,old=key.split('#',1)
            doc=next(d for d in self.data['docs'] if d['id']==file)
            self.assertIn(target,{h['anchor'] for h in doc['headings']})

    def test_heading_fragments_and_relative_links(self):
        rendered,headings=b.render('# Title\n\n## BR-01 — Team’s need\n\n[need](../00_business_requirements.md#br-01--teams-need)','specs/example.md')
        self.assertEqual(headings[1]['anchor'],'br-01--teams-need')
        self.assertIn('href="#doc=00_business_requirements.md&amp;anchor=br-01--teams-need"',rendered)
        _,headings=b.render('# Title\n\n## Repeated\n\n## Repeated','example.md')
        self.assertEqual(headings[-1]['anchor'],'repeated-1')

    def test_code_is_literal_and_unsafe_html_is_escaped(self):
        body,_=b.render('# Example\n\n<script>alert(1)</script>\n\n```html\n<img src=x onerror=alert(1)>\n```','example.md')
        self.assertNotIn('<script>',body);self.assertNotIn('<img ',body)
        self.assertIn('&lt;script&gt;',body)
        rendered=b.inline('[bad](javascript:alert(1)) [data](data:text/html,bad) [valid](https://example.com)','example.md')
        self.assertNotIn('href="javascript:',rendered);self.assertNotIn('href="data:',rendered)
        self.assertIn('rel="noopener noreferrer"',rendered)

    def test_unclosed_fence_and_malformed_table_fail(self):
        with self.assertRaises(ValueError):b.render('```\nunfinished','example.md')
        with self.assertRaises(ValueError):b.render('| A | B |\n| --- | --- |\n| one |','example.md')

    def test_generated_file_is_self_contained_and_current(self):
        b.build(check=True)
        page=(b.HERE/'index.html').read_text()
        self.assertNotRegex(page,r'<script[^>]+src=')
        self.assertNotRegex(page,r'<link[^>]+href=')
        payload=re.search(r'<script id="viewer-data" type="application/json">(.*?)</script>',page,re.S)[1]
        self.assertEqual(json.loads(payload),self.data)
        app=(b.HERE/'app.js').read_text()
        self.assertNotRegex(app,r'\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(')
        self.assertEqual(page.count('id="viewer-data"'),1)

if __name__=='__main__':unittest.main()
