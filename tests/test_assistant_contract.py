"""No AI dependencies required: provider configuration and trust-boundary checks."""
import asyncio
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('evlab_assistant_worker', ROOT / 'apps/assistant/worker.py')
worker = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = worker
spec.loader.exec_module(worker)


class AssistantContractTests(unittest.TestCase):
    def test_disabled_and_remote_gate_before_adk_import(self):
        raw = {'question': 'What passed?', 'evidence': []}
        for config, code in [(worker.Config(), 'AI_DISABLED'),
                             (worker.Config(enabled=True), 'MODEL_NOT_CONFIGURED'),
                             (worker.Config(enabled=True, model='openai/example', api_key='not-a-real-key'), 'REMOTE_EVIDENCE_DISABLED')]:
            with self.assertRaisesRegex(worker.WorkerError, code):
                asyncio.run(worker.run_agent(raw, config))

    def test_untrusted_citations_and_query_expansion_rejected(self):
        allowed = worker.validate_request({'question': 'Explain', 'evidence': [{'id': 'run:123', 'text': 'Simulated run passed.'}]})
        self.assertEqual(worker.validate_answer('{"answer":"The simulated run passed.","citationIds":["run:123"]}', allowed)['citationIds'], ['run:123'])
        for text in ['{"answer":"Foreign tenant","citationIds":["run:foreign"]}',
                     '{"answer":"Anything","citationIds":[],"execute":"reset"}',
                     'not json']:
            with self.assertRaises(worker.WorkerError):
                worker.validate_answer(text, allowed)
        for raw in [{'question': 'Explain', 'evidence': [], 'sql': 'SELECT *'},
                    {'question': 'Explain', 'evidence': [{'id': 'https://example.test', 'text': 'fake'}]},
                    {'question': 'Explain', 'evidence': [{'id': 'same', 'text': 'a'}, {'id': 'same', 'text': 'b'}]}]:
            with self.assertRaises(worker.WorkerError):
                worker.validate_request(raw)

    def test_protected_config_and_endpoint_validation(self):
        with tempfile.TemporaryDirectory() as directory:
            config = Path(directory) / 'config.json'
            config.write_text('{}')
            config.chmod(0o600)
            self.assertFalse(worker.load_config(config).enabled)
            config.chmod(0o644)
            with self.assertRaisesRegex(worker.WorkerError, 'CONFIG_PERMISSIONS'):
                worker.load_config(config)
            config.chmod(0o600)
            for base in ['http://remote.example.test', 'https://user:secret@example.test', 'https://example.test?secret=value']:
                config.write_text(json.dumps({'apiBase': base}))
                with self.assertRaisesRegex(worker.WorkerError, 'CONFIG_INVALID'):
                    worker.load_config(config)
            config.write_text('{"apiBase":"http://127.0.0.1:11434/v1"}')
            self.assertEqual(worker.load_config(config).api_base, 'http://127.0.0.1:11434/v1')
            link = Path(directory) / 'link.json'
            link.symlink_to(config)
            with self.assertRaisesRegex(worker.WorkerError, 'CONFIG_UNAVAILABLE'):
                worker.load_config(link)
