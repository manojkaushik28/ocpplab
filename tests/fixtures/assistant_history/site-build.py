"""Publish only into this worktree's .local history-site directories."""
from pathlib import Path
import importlib.util,json,sys,time
ROOT=Path(__file__).resolve().parents[3];sys.path.insert(0,str(ROOT/'scripts'))
import build
from build_artifacts import artifact_lock,verify_browser_imports
from standards_guard import assert_no_normative_assets
if __name__=='__main__':
 started=time.monotonic();build.DIST=ROOT/'.local/history-site-pending';build.PUBLISH_DIST=ROOT/'.local/history-site-published'
 with artifact_lock(ROOT,'dev098-isolated-site'):build.build_site()
 site=build.PUBLISH_DIST;assert(site/'assets/apps/console/assistant_history.js').is_file();imports=verify_browser_imports(site);checked=assert_no_normative_assets(site)
 p=ROOT/'.local/history-site-report.json';p.write_text(json.dumps({'status':'Passed','seconds':round(time.monotonic()-started,3),'output':str(site.relative_to(ROOT)),'historyAssetPresent':True,'verifiedBrowserImports':imports,'publicationBoundary':checked,'normalRootDistTouched':False},indent=2)+'\n');print(str(p.relative_to(ROOT)))
