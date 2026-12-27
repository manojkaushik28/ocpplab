#!/usr/bin/env python3
"""Run the native API with explicit local-only development mode."""
import os
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
binary = ROOT / '.local/native/control-api'
if not binary.is_file():
    sys.exit('Build the native API first: npm run api:build')
env = dict(os.environ)
env['LAB_MODE'] = 'local'
result = subprocess.run([str(binary)], cwd=ROOT, env=env)
sys.exit(result.returncode)
