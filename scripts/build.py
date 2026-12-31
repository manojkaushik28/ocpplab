#!/usr/bin/env python3
"""Reproducible local assets: semantic HTML + TS DOM bridge + Perry WASM engine."""
from pathlib import Path
import argparse
import json
import re
import shutil
import subprocess
import sys
from pages import public_pages, document, console_page, CONSOLE_PREFIX, CONSOLE_NAV
from standards_guard import assert_no_normative_assets
from build_artifacts import artifact_lock, recover_site, seal_site, verify_browser_imports

ROOT=Path(__file__).resolve().parent.parent
PUBLISH_DIST=ROOT/'dist'
DIST=ROOT/'.local/site-pending'

def run(args, log=None):
    result=subprocess.run(args,cwd=ROOT,text=True,capture_output=True)
    if log:
        (ROOT/'.local'/log).write_text(result.stdout+result.stderr)
    if result.returncode:
        print((result.stdout+result.stderr)[-6000:],file=sys.stderr)
        raise SystemExit(result.returncode)

def build_site():
    for tool in ('tsc','perry'):
        if not (ROOT/'node_modules/.bin'/tool).is_file():
            raise SystemExit('Missing pinned '+tool+' tool. Run npm ci from the project root, then retry the build.')
    (ROOT/'.local').mkdir(exist_ok=True)
    run(['node_modules/.bin/tsc','--noEmit'])
    run(['node_modules/.bin/tsc'])
    run(['node_modules/.bin/perry','compile','apps/website/src/demo.ts','-o','.local/demo','--target','web','--no-codegen'],'compile-demo.log')
    run([sys.executable,'scripts/generate_clients.py'])
    run(['node_modules/.bin/tsc','-p','packages/clients/typescript/tsconfig.json'])
    # This directory is generated exclusively by this script; drop old route
    # output so removing a route cannot leave a stale publishable page behind.
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir()
    assets=DIST/'assets'
    assets.mkdir(exist_ok=True)
    # Publish only browser modules. tsc also checks/emits the native API sources;
    # those modules and database/auth contracts must never enter public assets.
    for module in ('apps/website/src/bridge.js', 'apps/website/src/guide_search.js', 'apps/website/src/enquiries.js', 'packages/ui/form_submission.js', 'apps/console/client.js', 'apps/console/offline_trace.js', 'apps/console/offline_trace_workspace.js', 'apps/console/offline_trace_client.js', 'apps/console/offline_trace_expiry.js', 'apps/console/trace_payload_client.js', 'apps/console/trace_payload_create.js', 'apps/console/trace_payload_details.js', 'packages/ui/trace_payload_validation.js', 'packages/contracts/trace_import_records.js', 'packages/contracts/trace_payload_records.js', 'packages/contracts/trace_payload_projection.js', 'apps/console/device_workflow.js', 'apps/console/device_journal_parent.js', 'packages/contracts/operation_limits.js', 'packages/contracts/imported_trace.js', 'packages/contracts/trace_replay_comparison.js',
                   'apps/console/auth.js', 'apps/console/developer_consent.js', 'apps/console/context.js', 'apps/console/team.js', 'apps/console/developers.js', 'apps/console/operation_selection_ui.js', 'apps/console/catalog.js', 'apps/console/insights.js', 'apps/console/suite_builder.js', 'apps/console/workflow_draft.js', 'apps/console/case_catalog.js', 'apps/console/fleet_inventory.js','apps/console/fleet_deployment.js', 'apps/console/fleet_energy.js', 'apps/console/energy_simulation.js', 'packages/contracts/energy_simulation.js', 'apps/console/site_management.js', 'apps/console/session_history.js', 'apps/console/model_catalog.js', 'apps/console/station_investigation.js', 'apps/console/authorization_catalog.js', 'apps/console/test_tariffs.js', 'packages/ui/session_chart.js', 'packages/ui/site_map.js', 'packages/contracts/workflow.js', 'apps/console/schedules.js','apps/console/webhooks.js', 'apps/console/onboarding.js', 'apps/console/development_login.js', 'apps/console/login.js', 'apps/console/runs.js', 'apps/console/operations.js', 'apps/console/trace_view.js', 'apps/console/health_view.js', 'apps/console/report_view.js', 'apps/console/playground.js', 'packages/contracts/artifacts.js', 'packages/contracts/console_workflow.js', 'packages/contracts/session_states.js', 'apps/console/loading_watchdog.js', 'apps/console/evidence_view.js', 'apps/console/workspaces.js', 'apps/console/assistant.js', 'apps/console/assistant_history.js', 'packages/test-fixtures/charging.js'):
        target=assets/module
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copy(ROOT/'.local/browser'/module,target)
        if module == 'apps/console/auth.js':
            target.write_text(target.read_text().replace("from 'keycloak-js'", "from '/assets/vendor/keycloak.js'"))
        if module in ('packages/contracts/trace_payload_records.js','packages/contracts/trace_payload_projection.js'):
            # Preserve the ONE shared envelope brand across browser modules.
            # Native-friendly contract imports have no suffix; publish explicit
            # browser URLs rather than bundling duplicate WeakSet instances.
            source=target.read_text()
            source=re.sub(r"from (['\"])\./(imported_trace|trace_payload_projection|trace_import_records)\1",lambda m:"from './"+m[2]+".js'",source)
            target.write_text(source)
    # Bundle the original 201 UI/control graph explicitly. Its type-safe
    # normalizers use native-friendly extensionless imports; bundling resolves
    # those without exposing API modules or private normative validators.
    for name in ['ocpp201_models','ocpp201_suites','ocpp201_workspace']:
        target=assets/'apps/console'/(name+'.js')
        run(['node_modules/.bin/esbuild','apps/console/'+name+'.ts','--bundle','--platform=browser','--format=esm','--outfile='+str(target)])
    # Device parents share the actual auth event bus. Bundle only their pure
    # contract/renderer graph; keep auth and the shared journal parent as modules.
    for name in ['device_workflow','device_journal_parent']:
        target=assets/'apps/console'/(name+'.js')
        command=['node_modules/.bin/esbuild','apps/console/'+name+'.ts','--bundle','--platform=browser','--format=esm','--external:./auth.js','--outfile='+str(target)]
        if name=='device_workflow':command.append('--external:./device_journal_parent.js')
        run(command)
    (assets/'vendor').mkdir(exist_ok=True)
    shutil.copy(ROOT/'node_modules/keycloak-js/lib/keycloak.js',assets/'vendor/keycloak.js')
    shutil.copy(ROOT/'node_modules/keycloak-js/lib/deprecations.js',assets/'vendor/deprecations.js')
    shutil.copy(ROOT/'node_modules/keycloak-js/LICENSE.txt',assets/'vendor/KEYCLOAK_LICENSE.txt')
    (assets/'brand').mkdir(exist_ok=True)
    shutil.copy(ROOT/'apps/website/public/brand/ev-lab-icon-v2.png',assets/'brand/ev-lab-icon.png')
    shutil.copy(ROOT/'packages/ui/tokens.css',assets/'tokens.css')
    (assets/'site.css').write_text((ROOT/'apps/website/public/site.css').read_text()+'\n'+(ROOT/'apps/console/offline_trace.css').read_text())
    (assets/'favicon.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#202020"/><path d="m18 5-11 13h8l-1 9L25 13h-8z" fill="white"/></svg>')
    generated=(ROOT/'.local/demo.html').read_text()
    scripts=re.findall(r'<script[^>]*>([\s\S]*?)</script>',generated)
    if not scripts or 'bootPerryWasm(' not in ''.join(scripts):
        raise SystemExit('Perry output did not contain the expected runtime bootstrap.')
    runtime='\n'.join(scripts)
    # This app uses numerical FFI only; its accessible DOM is owned by our host.
    # Perry's widget reset sets html/body overflow:hidden globally. Exclude that
    # widget-only reset rather than letting it disable the marketing page scroll.
    runtime,count=re.subn(r'// CSS Reset for UI\s*\(function\(\)\s*\{[\s\S]*?\}\)\(\);', '', runtime, count=1)
    if count!=1:
        raise SystemExit('Pinned Perry UI-reset marker changed; review host integration before building.')
    (assets/'perry-demo.js').write_text(runtime)
    routes={}
    for route,(title,description,body,active,demo) in public_pages().items():
        path=DIST/route.strip('/')/'index.html'
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(document(title,description,body,active,demo=demo))
        routes[route]=str(path.relative_to(DIST))
    for prefix in ['/demo/workspace']:
        for screen in [slug for slug,_,_ in CONSOLE_NAV]+['stations/new','station-detail','runs/sample-41']:
            path=DIST/prefix.strip('/')/screen/'index.html'
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_text(document('Local workspace','Scoped local development workspace.',console_page(screen,prefix),console=True))
            routes[prefix+'/'+screen]=str(path.relative_to(DIST))
    (DIST/'routes.json').write_text(json.dumps(routes,indent=2)+'\n')
    private_routes={}
    prefix='/w/pilot/e/local'
    for screen in [slug for slug,_,_ in CONSOLE_NAV]+['stations/new','station-detail','run-detail','session-detail','ocpp201/models','ocpp201/suites']:
        path=DIST/'_local'/screen/'index.html'
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(document('Local workspace','Persisted local engineering workspace.',console_page(screen,prefix),console=True))
        private_routes[prefix+'/'+screen]=str(path.relative_to(DIST))
    (DIST/'private-routes.json').write_text(json.dumps(private_routes,indent=2)+'\n')
    (DIST/'robots.txt').write_text('User-agent: *\nDisallow: /\n')
    (DIST/'404.html').write_text(document('Page not found','This page is not available.','<section class="section"><div class="container"><h1>Page not found.</h1><p>The requested page is not part of this local preview.</p><a class="button" href="/">Return home</a></div></section>'))
    # Inspect the pending tree before replacing the last good site. Normative
    # originals stay in the local artifact cache, never in browser output.
    imports = verify_browser_imports(DIST)
    print(f'Checked {imports} static local browser module imports.')
    seal_site(DIST)
    checked=assert_no_normative_assets(DIST)
    print(f'Checked {checked} pending assets against the local OCPP publication boundary.')
    previous=ROOT/'.local/site-previous' if PUBLISH_DIST==ROOT/'dist' else PUBLISH_DIST.with_name(PUBLISH_DIST.name+'.previous')
    if previous.exists(): shutil.rmtree(previous)
    if PUBLISH_DIST.exists(): PUBLISH_DIST.rename(previous)
    DIST.rename(PUBLISH_DIST)
    if previous.exists(): shutil.rmtree(previous)
    print(f'Built {len(routes)} routes, shared UI assets and Perry WASM preview.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    with artifact_lock(ROOT, 'web-build'):
        if recover_site(ROOT):
            print('Recovered the last complete website after interrupted publication.')
        build_site()

if __name__=='__main__': main()
