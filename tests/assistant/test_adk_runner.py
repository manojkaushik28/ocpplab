"""Run with the isolated ADK environment; use the real runner, never a cloud key."""
import asyncio
import importlib.util
import json
from pathlib import Path
import socket
import sys
import unittest
from unittest.mock import patch

from google.adk.models.base_llm import BaseLlm
from google.adk.models.llm_response import LlmResponse
from google.genai import types

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('evlab_adk_worker_test', ROOT / 'apps/assistant/worker.py')
worker = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = worker
spec.loader.exec_module(worker)


class OfflineModel(BaseLlm):
    model: str = 'evlab-offline-model'
    answer: str = '{"answer":"One simulated run passed.","citationIds":["run:fixture"]}'

    async def generate_content_async(self, llm_request, stream=False):
        assert not llm_request.tools_dict
        yield LlmResponse(content=types.Content(role='model', parts=[types.Part(text=self.answer)]), turn_complete=True)


class AdkRunnerTests(unittest.TestCase):
    def test_real_agent_runner_no_network(self):
        raw = {'question': 'What passed?', 'evidence': [{'id': 'run:fixture', 'text': 'One simulated run passed.'}]}
        with patch.object(socket.socket, 'connect', side_effect=AssertionError('Network forbidden in qualification')):
            result = asyncio.run(worker.run_agent(raw, worker.Config(), fixture_model=OfflineModel()))
        self.assertEqual(result['citationIds'], ['run:fixture'])
        self.assertTrue(result['generated'])

    def test_real_runner_fabricated_citation_rejected(self):
        model = OfflineModel(answer=json.dumps({'answer': 'Unknown', 'citationIds': ['foreign:run']}))
        with patch.object(socket.socket, 'connect', side_effect=AssertionError('Network forbidden in qualification')):
            with self.assertRaisesRegex(worker.WorkerError, 'MODEL_CITATION_INVALID'):
                asyncio.run(worker.run_agent({'question': 'Explain', 'evidence': []}, worker.Config(), fixture_model=model))
