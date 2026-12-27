"""Check complete task contracts and deliberate staleness failures."""
import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('task_specs',ROOT/'scripts/specs.py')
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)


class TaskSpecifications(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=json.loads(s.REGISTER.read_text());cls.contracts=json.loads(s.CONTRACTS.read_text())['contracts'];cls.fr=s.fr_catalog()

    def test_every_original_task_has_one_real_specification(self):
        self.assertEqual({t['id'] for t in self.data['tasks']},{f'DEV-{n:03}' for n in range(1,107)})
        self.assertEqual(len(self.contracts),106)
        self.assertEqual(len({t['specification'] for t in self.data['tasks']}),106)
        for t in self.data['tasks']:
            path=ROOT/t['specification'];text=path.read_text()
            self.assertTrue(path.resolve().is_relative_to(ROOT/'docs/tasks'))
            self.assertIn(t['id'],text);self.assertIn('**Description:**',text)

    def test_task_contracts_are_distinct_and_concrete(self):
        for field in ('interface','dataContract','verification'):
            self.assertEqual(len({c[field] for c in self.contracts.values()}),106)
            self.assertTrue(all(len(c[field])>=30 for c in self.contracts.values()))

    def test_generated_briefs_contain_full_sections_traceability_and_gates(self):
        for t in self.data['tasks']:
            if t['id'] in s.MANUAL:continue
            text=s.specification(t,self.contracts[t['id']],self.data,self.fr)
            for heading in s.HEADINGS:self.assertIn('## '+heading,text)
            self.assertIn(t['description'],text)
            self.assertIn(t['completion'],text)
            for gate in t['gates']:self.assertIn('| '+gate+' |',text)
            self.assertIn('assertions not executed remain Not run',text)

    def test_change_to_task_scope_or_contract_invalidates_rendered_brief(self):
        t=next(t for t in self.data['tasks'] if t['id']=='DEV-006')
        current=(ROOT/t['specification']).read_text()
        altered=copy.deepcopy(t);altered['completion']+=' Additional independently required case.'
        self.assertNotEqual(current,s.specification(altered,self.contracts[t['id']],self.data,self.fr))
        c=copy.deepcopy(self.contracts[t['id']]);c['dataContract']+=' New revision field.'
        self.assertNotEqual(current,s.specification(t,c,self.data,self.fr))

    def test_shared_requirements_are_resolved_without_redefining_them(self):
        self.assertEqual(len(self.fr),75)
        for t in self.data['tasks']:
            import re
            for key in re.findall(r'FR-[A-Z]+-\d{3}',t['requirements']):self.assertIn(key,self.fr)


if __name__=='__main__':unittest.main()
