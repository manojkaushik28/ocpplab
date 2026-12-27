#!/usr/bin/env python3
"""Check public links, bundled assets, and optional HTTP publication boundaries."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import argparse
import json
import sys
from standards_guard import assert_no_normative_assets

ROOT=Path(__file__).resolve().parent.parent

class Links(HTMLParser):
    def __init__(self):super().__init__();self.links=[]
    def handle_starttag(self,tag,attrs):
        for key,value in attrs:
            if key in ('href','src') and value:self.links.append(value)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--http',action='store_true');args=parser.parse_args()
    assert_no_normative_assets(ROOT/'dist')
    routes=json.loads((ROOT/'dist/routes.json').read_text())
    errors=[];count=0
    for route,file in routes.items():
        source=(ROOT/'dist'/file).read_text();links=Links();links.feed(source)
        if '<h1>' not in source and 'data-console-screen' not in source:errors.append(f'{route}: missing page title')
        for url in links.links:
            parsed=urlsplit(url)
            if parsed.scheme or not parsed.path:continue
            path=parsed.path.rstrip('/') or '/'
            if path.startswith('/assets/'):
                if not (ROOT/'dist'/path.lstrip('/')).is_file():errors.append(f'{route}: missing asset {path}')
            elif path not in routes:errors.append(f'{route}: missing destination {path}')
            count+=1
        if 'docs/90_' in source or 'docs/97_' in source:errors.append(f'{route}: internal documentation exposure')
    if errors:print('\n'.join(errors),file=sys.stderr);raise SystemExit(1)
    print(f'Checked {len(routes)} public preview routes and {count} local links/assets.')
    if args.http:
        import subprocess
        result=subprocess.run([sys.executable,'-m','unittest','discover','-s','tests','-p','test_http.py'],cwd=ROOT)
        raise SystemExit(result.returncode)

if __name__=='__main__':main()
