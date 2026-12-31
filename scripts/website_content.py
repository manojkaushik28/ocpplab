"""Original allowlisted customer guidance for implemented local product flows.

No internal Markdown tree or normative schema is copied into public output.
"""
import re
from html import escape
from pages import article_page, badge, button, icon
from developer_reference import reference_body,load_catalog


def cards(items):
    return '<h2 class="sr-only">Choose a workflow</h2><div class="grid2 guide-cards">'+''.join(
        f'<a class="card guide-link" href="{url}"><span class="eyebrow">{escape(label)}</span><h3>{escape(title)}</h3><p>{escape(desc)}</p><span class="text-link">{escape(action)} →</span></a>'
        for url,label,title,desc,action in items)+'</div>'


def section(anchor,title,body):
    return f'<section class="guide-section" aria-labelledby="{anchor}"><h2 id="{anchor}">{title}</h2>{body}</section>'


def example(id,label,code):
    return f'<figure class="code-example"><figcaption>{escape(label)}</figcaption><pre id="{id}" tabindex="0" role="region" aria-label="{escape(label,quote=True)}"><code>{escape(code)}</code></pre><div class="example-actions"><button class="button small" data-copy-example="{id}" hidden>Copy {escape(label)}</button><span role="status" aria-live="polite" data-example-status></span></div></figure>'


def next_steps(primary='Open Platform',href='/platform',secondary='Read Quickstart',second='/docs/quickstart'):
    return '<div class="guide-next"><h2>Continue from here</h2><div class="actions">'+button(primary,href,True)+button(secondary,second)+'</div></div>'


def local_scope(scope='Internal OCPP 1.6J subset'):
    return '<p class="availability">'+badge('Available locally')+' '+escape(scope)+' · Full release acceptance pending</p>'


PRODUCTS = [
 ('/product/virtual-stations','Configure','Virtual stations','Choose a saved model and internal target, then inspect observed connection state.','Plan a station'),
 ('/product/test-runs','Execute','Repeatable test runs','Use immutable suites and explicit inputs. Keep execution, cleanup and evidence verdicts visible.','Follow a test'),
 ('/product/evidence','Investigate','Traces and reports','Move from an assertion to its correlated frame and prepare an authorized JSON or JUnit report.','Follow the evidence'),
 ('/product/offline-playground','Explore','Offline protocol playground','Edit and validate original OCPP 1.6 request examples without opening a connection.','Explore offline checks'),
 ('/product/fleet-tools','Observe','Fleet tools','Organize simulated stations by site and read session, activity and health observations.','Review fleet tools'),
 ('/product/automation','Automate','Developer automation','Use scoped clients, read-only MCP, managed skills and bounded local schedules.','Explore automation'),
]
DEVELOPERS = [
 ('/developers/sdk','Python + TypeScript','Local SDKs','Install the repository packages and use the same scoped operation catalog.','Use the clients'),
 ('/developers/cli','Native Perry','Command line','Discover operations, submit explicit requests and inspect a complete run gate.','Use the CLI'),
 ('/developers/mcp','Read-only tools','MCP server','Give an agent bounded access to permitted environment evidence.','Connect MCP'),
 ('/developers/ai-agents','Managed instructions','Agent skills','Generate an original local skill pack without granting access or changing agent settings.','Generate skills'),
]


def public_guide_search(pages):
    """Use public guide metadata only. Keep the full directory accessible without JS."""
    guides = []
    action_labels = {route: action for route, _, _, _, action in PRODUCTS + DEVELOPERS}
    for route, (title, description, _, label, _) in pages.items():
        if route not in ('/product', '/developers') and not route.startswith(('/docs/', '/developers/', '/product/')):
            continue
        if not re.fullmatch(r'/(?:docs|developers|product)(?:/[a-z0-9-]+)*', route):
            raise ValueError('Public guide route is outside the reviewed namespace.')
        if label not in ('Docs', 'Developers', 'Product') or not all(
                isinstance(value, str) and value.strip() for value in (title, description)):
            raise ValueError('Public guide metadata is unavailable.')
        guides.append((label, title, description, route))
    if not guides:
        raise ValueError('No public guide metadata is available.')
    guides.sort(key=lambda guide: (guide[0], guide[1].casefold(), guide[3]))

    def action_label(route):
        action = action_labels.get(route)
        return f'<span class="text-link">{escape(action)}</span>' if action else ''

    items = ''.join(
        f'<li data-public-guide><a class="card guide-link" href="{escape(route, quote=True)}">'
        f'<span class="eyebrow">{escape(label)}</span><h3>{escape(title)}</h3>'
        f'<p>{escape(description)}</p>{action_label(route)}</a></li>'
        for label, title, description, route in guides
    )
    return (
        '<section class="guide-section" aria-labelledby="guide-search-title" data-guide-search>'
        '<h2 id="guide-search-title">Find a public guide</h2>'
        '<form role="search" aria-labelledby="guide-search-title" data-guide-form hidden>'
        '<div class="field"><label for="guide-query">Search public guides</label>'
        '<input type="search" id="guide-query" maxlength="120" autocomplete="off" '
        'aria-describedby="guide-search-help" aria-controls="guide-directory">'
        '<p class="hint" id="guide-search-help">Try account, CLI or evidence. '
        'Match all words in the title, description or labels. Search stays in this browser.</p></div>'
        '<div class="actions"><button type="submit" class="button primary">Search guides</button>'
        '<button type="button" class="button" data-guide-reset>Clear search</button></div></form>'
        '<p id="guide-search-status" role="status" tabindex="-1"></p>'
        '<details id="guide-directory"><summary>Browse all public guides</summary>'
        '<div class="empty-state" data-guide-empty hidden><h3>No matching guides</h3>'
        '<p>Try fewer words or clear the search to browse all guides.</p></div>'
        f'<ul class="grid2 guide-cards" style="list-style:none;padding:0">{items}</ul></details></section>'
        '<script type="module" src="/assets/apps/website/src/guide_search.js"></script>'
    )


def offline_replay_guide():
    trace = '''{"format":"evlab-ocpp-trace@1","protocol":"OCPP1.6J","clock":"DeclaredUnverifiedUTC"}
{"connection":"sample","direction":"StationToCSMS","observedAt":"2026-01-01T12:00:00Z","frame":[2,"first","Heartbeat",{}]}
{"connection":"sample","direction":"CSMSToStation","observedAt":"2026-01-01T12:00:01Z","frame":[3,"first",{}]}
{"connection":"sample","direction":"CSMSToStation","observedAt":"2026-01-01T12:00:02Z","frame":[3,"first",{}]}
{"connection":"sample","direction":"CSMSToStation","observedAt":null,"frame":[3,"unknown",{}]}
{"connection":"sample","direction":"StationToCSMS","observedAt":"2026-01-01T12:00:04Z","frame":[2,"last","Heartbeat",{}]}'''

    # Only these reviewed customer examples are published, never a source/doc tree.
    from pathlib import Path
    examples = Path(__file__).resolve().parents[1] / 'packages/clients/examples'
    python = (examples / 'retained_traces.py').read_text()
    typescript = (examples / 'retained_traces.ts').read_text()
    catalog_revision = load_catalog()['revision']

    return (
        local_scope('Offline envelope review · Synthetic OCPP 1.6J example')
        + '<p>Already have a saved import? <a href="/docs/offline-replay#inspect">Use the retained-trace SDK workflow</a> '
          'with Python or TypeScript. It reads only sanitized envelopes; it does not upload raw input or dispatch.</p>'
        + section('replay', 'Replay a recorded exchange in your browser',
            '<p>Open your signed-in workspace and choose <strong>Evidence → Offline trace replay</strong>. '
            'Select <strong>Raw NDJSON — omit bodies</strong>, paste the entire sample into '
            '<strong>Trace text</strong> and choose <strong>Review locally</strong>. Keep the header '
            'and put each event on its own line. The five events are synthetic. Their empty bodies '
            'illustrate correlation only.</p>'
            + example('replay-input', 'Synthetic trace with five events', trace)
            + '<p>Browser review omits bodies and error descriptions and replaces connection and '
            'exchange IDs with aliases. It sends no raw trace to the server and dispatches no commands. '
            'Optional local server payload validation is a separate consent flow.</p>')
        + section('correlation', 'Follow the five events',
            '<p>Press <strong>Next event</strong> once per row. The order comes from the file. '
            'The UTC clock is unverified and a missing time stays unknown.</p>'
            '<ol class="guide-steps"><li>The first Heartbeat call creates one pending exchange.</li>'
            '<li>The result on the same connection in the opposite direction matches the call. '
            'The pending count drops to zero and one exchange is complete.</li>'
            '<li>The repeated result is a duplicate. The completed count stays at one.</li>'
            '<li>The result with no recorded call is an orphan. Its timestamp is missing.</li>'
            '<li>The last call stays pending. The recording ends before a response appears.</li></ol>'
            '<p>Use <strong>Previous event</strong> or <strong>Reset playback</strong> to inspect the '
            'sequence again. Pending describes the recording. It cannot establish a timeout or a device '
            'effect. For a separate payload check, use the <a href="/product/offline-playground">'
            'offline playground</a>.</p>')
        + section('save', 'Keep only the sanitized envelopes',
            '<p>To finish locally, choose <strong>Clear trace</strong>. To share the exercise within '
            'your environment, an Operator or Administrator can choose <strong>Save sanitized review</strong>. '
            'If the save is uncertain, use <strong>Retry same sanitized upload</strong> while the original '
            'attempt is available. Otherwise refresh saved imports and check for the record before starting '
            'another upload.</p>'
            '<p>Open the quarantined record in <strong>Saved imports</strong>. Check the omissions and '
            'expiry, then choose <strong>Acknowledge omissions and review</strong> if you accept those '
            'limits. Review records an acknowledgement of missing data. It establishes neither schema '
            'validity nor test acceptance. <strong>Export sanitized envelopes</strong> requires a reviewed '
            'record, available content and current export access.</p>')
        + section('compare', 'Compare two local replays',
            '<p>Reopen the reviewed import while its evidence is available. Choose '
            '<strong>Compare two replays</strong>. The browser processes the full sequence twice '
            'in recorded order without moving the playback cursor. For the five-event sample, '
            'expect one completed exchange, one pending call, one orphan, one duplicate and no errors. '
            'A match means the final envelope states agree. The comparison cannot establish charger '
            'behavior or payload validity.</p>'
            '<p>With current export access, choose <strong>Download replay comparison</strong>. '
            'To check the file later, reopen the same reviewed import and select it under '
            '<strong>Verify a saved comparison manifest</strong>. The browser recomputes the comparison '
            'locally. A changed trace or replay version can prevent a match. The manifest contains '
            'the sanitized envelope digest and replay results. Keep it with the matching import.</p>')
        + section('validation', 'Choose whether to send raw input to the local server',
            '<p>For browser-only review, stop after <strong>Review locally</strong>. If your '
            'workspace offers <strong>Optional local server validation</strong>, an Operator or '
            'Administrator can separately check payloads against a locally installed baseline. '
            'Check the displayed local destination and choose the matching protocol baseline. '
            'Enter the original NDJSON, explicitly consent to transient processing and choose '
            '<strong>Validate on local server</strong>.</p>'
            '<p>This sends raw input to that local server for in-memory processing. EV Lab retains '
            'only sanitized envelope data, selected fields and schema results. The validation flow '
            'uses no model or third-party service. If the result is uncertain, check Saved imports '
            'before resubmitting. To retry the same request, re-enter the original input with the '
            'same baseline and request key and confirm consent again.</p>'
            '<p>Open the saved import and choose <strong>Load safe fields and schema report</strong>. '
            'Check omissions and select <strong>Review selected payload limitations</strong> after '
            'acknowledging them. <strong>Export safe fields and report</strong> requires both reviews '
            'and current export access. The schema report only covers the selected subset.</p>')
        + section('inspect', 'Integrate retained traces with Python or TypeScript',
            '<p>Use the <a href="/developers/sdk">local SDK setup</a> and supply an explicitly configured client '
            'named <code>lab</code> for the same workspace and environment. In Developer access, select exact '
            'operations and an explicit expiry. The list helper needs <strong>read</strong> with '
            '<a href="/docs/api/reference#operation-traceImports-list">traceImports.list</a>; detail needs '
            '<strong>read</strong> with <a href="/docs/api/reference#operation-traceImports-get">traceImports.get</a>. '
            'Current membership, role and credential authority still apply. Viewer visibility is limited to reviewed '
            'records; a client cannot grant access to quarantined content.</p>'
            '<p><strong>List deliberately.</strong> Call <code>inspect_trace_window(lab)</code> or '
            '<code>inspectTraceWindow(lab, signal)</code>. This returns one current window of up to 200 records '
            'with <code>truncated</code>. There is no cursor continuation. If truncated is true, do not claim a '
            'complete inventory or repeatedly request the window as another page. A known original ID may be read '
            'separately when authorized. Expired/deleted entries are tombstone metadata, not available content.</p>'
            '<p><strong>Inspect by original ID.</strong> Pass the ID shown in the saved trace heading to '
            '<code>inspect_trace(lab, original_id)</code> or <code>inspectTrace(lab, originalId, signal)</code>. '
            'The typed helper checks the scoped record, fixed omission markers, byte length and SHA-256 of its '
            'canonical bundle. Unknown body fields or a mismatched identity/digest fail instead of becoming a '
            'checked trace. Payload bodies stay omitted; schema validation, full correlation/clock verification, '
            'device effects and test acceptance are not established by these client checks.</p>'
            '<p><strong>Export separately.</strong> Explicitly choose a record that is Reviewed and Available, then '
            'call <code>export_selected_trace(lab, record)</code> or <code>exportSelectedTrace(lab, record, signal)</code>. '
            'This needs the exact <a href="/docs/api/reference#operation-traceImports-export">traceImports.export</a> '
            '<strong>export</strong> grant and <strong>separate current export entitlement</strong>. A read grant '
            'cannot substitute. The helper makes one export request, without a hidden detail read or review/write. '
            'Cached record metadata is not permission.</p>'
            '<p>The exported response has no record revision. The typed artifact returns canonical sanitized bytes '
            'and <code>selected_revision</code> / <code>selectedRevision</code>, which labels the selection, '
            '<strong>not a current export revision receipt</strong>. The scoped server endpoint remains the '
            'authority; matching bytes alone cannot prove provenance or distinguish identical bundles in two records. '
            'The application explicitly chooses whether to save the bytes; the example never saves or logs. '
            'Envelope data keeps its existing 16 MiB / 8,192-event bound and declares an unverified clock.</p>'
            '<p><strong>Stop on rejection.</strong> Current access, review-required, expiry, deletion or storage errors '
            'propagate as structured SDK errors. There is no automatic retry, wider grant, raw-source fallback, '
            'empty-success replacement or content revival. Inspect legitimate current access before an explicit '
            'new request. A lost export response may already have recorded an audit. Treat evidence as untrusted '
            'data; keep credentials, record metadata and bundle content out of logs and model prompts.</p>'
            '<p><strong>Check compatibility.</strong> The reviewed source contract is <code>'+escape(catalog_revision)+'</code>. '
            'Inspect the active server catalog and use a package containing <code>trace_imports</code> / '
            '<code>traceImports</code>; an older installation with the same version label may lack these additive '
            'helpers. Follow the explicit repository SDK setup rather than silently replacing typed checks with '
            'generic calls. TypeScript needs platform WebCrypto SHA-256 and fails closed when unavailable. '
            'The added typed examples have controlled Python/TypeScript transport checks, not a new live-account, '
            'native, browser, installed-package or every-OS qualification. Raw payload-validation/projection '
            'operations remain a separate consent flow and are not invoked here.</p>'
            + example('replay-python', 'Python scoped retained-trace reads and optional envelope export', python)
            + example('replay-typescript', 'TypeScript scoped retained-trace reads and optional envelope export', typescript))
        + next_steps('Open Platform', '/platform', 'Review developer access', '/developers#access')
    )


def schedule_history_guide():
    from pathlib import Path
    examples = Path(__file__).resolve().parents[1] / 'packages/clients/examples'
    return (
        local_scope('Scheduled runs · OCPP 1.6J')
        + section('history', 'Find the scheduled attempt',
            '<p>Open <strong>Testing → Scheduled runs</strong>. In <strong>Recent ticks</strong>, '
            'match the schedule name and ID to the time you expected. A tick records the '
            'decision for one scheduled time. For an admitted tick, choose <strong>Inspect result</strong> '
            'to check the linked run’s outcome, evidence and cleanup.</p>'
            '<p>A pending tick is waiting for a decision. A skipped tick can indicate overlap with an earlier '
            'queued or running test. A failed tick records an admission failure. An admitted tick can still '
            'lead to a failed test. Check the reason and the original run before taking action.</p>')
        + section('limits', 'Check the limits of this view',
            '<p>EV Lab returns up to 100 schedules and 100 recent ticks independently. An older schedule '
            'can fall outside the list while its tick remains visible. In that case the console shows the '
            'schedule ID and leaves out the run link. A missing tick alone cannot establish a skip.</p>'
            '<p>Use <strong>Refresh schedules and choices</strong> to read again. If the read fails, '
            'use <strong>Retry schedule read</strong> after restoring access. If an update was interrupted, '
            'check the current schedule state before changing it again.</p>')
        + section('sdk', 'Read schedules and ticks together',
            '<p>Use the <a href="/developers/sdk">local SDK setup</a> with read access to '
            '<a href="/docs/api/reference#operation-schedules-list">schedules.list</a>. '
            'Pass the configured client and its workspace and environment IDs to '
            '<code>read_schedules</code> or <code>readSchedules</code>. '
            'Both helpers make one read and return the original schedules, ticks and run references. '
            'A reference marked <code>OutsideReturnedInventory</code> has no parent in the returned schedule list. '
            'Inspect the run separately with current access before interpreting a result.</p>'
            + example('schedule-python', 'Python schedule history', (examples / 'schedules.py').read_text())
            + example('schedule-typescript', 'TypeScript schedule history', (examples / 'schedules.ts').read_text()))
        + next_steps('Open Platform', '/platform', 'Inspect run evidence', '/docs/run-evidence')
    )


def run_inspection_guide():
    from pathlib import Path
    examples = Path(__file__).resolve().parents[1] / 'packages/clients/examples'
    return (
        local_scope('Private run evidence · OCPP 1.6J')
        + section('review', 'Check the original run',
            '<p>Open <strong>Operations → Test runs</strong>, select the run and expand '
            '<strong>Versions and source details</strong> under <strong>Evidence source and completeness</strong>. '
            'Check the original model, target and suite revisions. Compare the retained frame count '
            'with the returned frames and check for missing comparisons.</p>'
            '<p>A failed comparison can have a complete recording. Its gate remains Blocked. '
            'When evidence is incomplete, use the recorded result for investigation and inspect '
            'the gaps before drawing a conclusion. Open <strong>Captured protocol evidence</strong> '
            'to review the available frames.</p>')
        + section('export', 'Prepare a report when authorized',
            '<p>Choose <strong>Download JSON report</strong> for the structured evidence or '
            '<strong>Download JUnit report</strong> for a test runner. Both require current '
            '<a href="/docs/api/reference#operation-runs-report">runs.report</a> export access. '
            'If the evidence expires during preparation, choose <strong>Reload this run</strong> '
            'to review the historical result. The expired evidence is no longer available for export.</p>')
        + section('sdk', 'Inspect the manifest with one read',
            '<p>Use the <a href="/developers/sdk">local SDK setup</a> and current read access to '
            '<a href="/docs/api/reference#operation-runs-get">runs.get</a>. Pass your configured client, '
            'its exact scope and the original run ID to <code>inspect_run_evidence</code> or '
            '<code>inspectRunEvidence</code>. The helper requests <code>includeEvidence=true</code> '
            'and checks the manifest and frames returned together. It raises the original expiry '
            'error if the evidence has gone and makes no export request.</p>'
            + example('inspection-python', 'Python run evidence inspection', (examples / 'run_inspection.py').read_text())
            + example('inspection-typescript', 'TypeScript run evidence inspection', (examples / 'run_inspection.ts').read_text()))
        + next_steps('Open Platform', '/platform', 'Review traces and reports', '/product/evidence')
    )


def health_guide():
    from pathlib import Path
    examples = Path(__file__).resolve().parents[1] / 'packages/clients/examples'
    return (
        local_scope('Internal observations · Manual refresh')
        + section('read', 'Check a disconnected station',
            '<p>Open <strong>Operations → Health</strong> in your workspace and choose '
            '<strong>Refresh observations</strong>. Check the observation time before interpreting '
            'each source. A healthy reference response can coexist with a disconnected station '
            'when the run has closed its connection.</p>'
            '<p>Under <strong>Station observations</strong>, compare the recorded state with current '
            'readiness. A past accepted boot gives no measure of uptime or delivered power. '
            'An unknown value means the observation is missing. A stale value retains the previous '
            'result and its timestamp.</p>')
        + section('recover', 'Follow the original evidence',
            '<p>Open the original frame when the retained response has a qualified link. '
            'A schema-valid error can still indicate a degraded response. When a refresh fails, '
            'the earlier snapshot stays historical and its links are unavailable. After access '
            'denial, restore the original account and role before refreshing again.</p>'
            '<p>Check the truncation indicators. The view includes up to 50 station summaries and '
            '20 local problem runs. Local problem history records the original cause and cleanup '
            'separately. External notifications are disabled.</p>')
        + section('sdk', 'Read one snapshot with the SDK',
            '<p>Configure the <a href="/developers/sdk">local SDK</a> for your workspace and '
            'environment. Grant read access to <a href="/docs/api/reference#operation-health-get">health.get</a> '
            'with an expiry. Pass the client and its exact scope to <code>read_health</code> or '
            '<code>readHealth</code>. Each call returns the observation, the scope you selected '
            'and relative console links constructed by the client. The server does not echo the '
            'scope in this response. Opening a link requires current access to its destination.</p>'
            + example('health-python', 'Python health snapshot', (examples / 'health.py').read_text())
            + example('health-typescript', 'TypeScript health snapshot', (examples / 'health.ts').read_text()))
        + next_steps('Open Platform', '/platform', 'Review fleet tools', '/product/fleet-tools')
    )


def virtual_sites_guide():
    from pathlib import Path
    examples = Path(__file__).resolve().parents[1] / 'packages/clients/examples'
    return (
        local_scope('Private virtual sites · Supplied coordinates')
        + section('find', 'Find a site without a map pin',
            '<p>Open <strong>Configuration → Sites</strong> in your workspace. Choose '
            '<strong>Private virtual sites</strong>, enter part of a site name and select '
            '<strong>Without coordinates</strong> under Supplied coordinates. Choose '
            '<strong>Apply site query</strong> to find sites that appear only in the list.</p>'
            '<p>Switch to <strong>With coordinates</strong> and apply the query again. The grid shows '
            'only the current page. Use the cluster index or the list to identify individual sites. '
            'A supplied latitude or longitude of zero is a valid coordinate.</p>')
        + section('pages', 'Read the source and page together',
            '<p>For a complete local count, select Private virtual sites. With All sources, the '
            'unavailable managed inventory leaves the combined total unknown. Check each page’s '
            'evaluation time and source before comparing counts.</p>'
            '<p>Use <strong>Next sites</strong> to continue. If the server rejects the cursor, '
            'choose <strong>Restart from first page</strong> to keep the filters and request a fresh '
            'page. Check access separately if the server denies the read.</p>')
        + section('sdk', 'Inspect the selected revision',
            '<p>Use the <a href="/developers/sdk">local SDK setup</a> with the same workspace and '
            'environment. Grant read access for <a href="/docs/api/reference#operation-sites-list">sites.list</a> '
            'and <a href="/docs/api/reference#operation-sites-get">sites.get</a> in Developer access. '
            'Personal favorites require a human account.</p>'
            '<p>Call <code>read_site_page</code> or <code>readSitePage</code> with your client, scope '
            'and filters. Pass the returned page to <code>next_site_page</code> or '
            '<code>nextSitePage</code> to request one more page using the original query. '
            'For detail, pass the selected site ID and revision to <code>inspect_site</code> or '
            '<code>inspectSite</code>. If the revision changed, review the current site before continuing. '
            'The service returns current detail only.</p>'
            + example('sites-python', 'Python scoped site reads', (examples / 'sites.py').read_text())
            + example('sites-typescript', 'TypeScript scoped site reads', (examples / 'sites.ts').read_text()))
        + next_steps('Open Platform', '/platform', 'Review fleet tools', '/product/fleet-tools')
    )


def test_tariff_guide():
    from pathlib import Path
    examples = Path(__file__).resolve().parents[1] / 'packages/clients/examples'
    return (
        local_scope('StationTest · OCPP 1.6J')
        + section('preview', 'Preview the cost of a test charge',
            '<p>Open <strong>Test tariffs</strong> in your workspace. Select INR, enable Energy and Flat '
            'only, and enter 0.05 per kWh, a flat fee of 0.005 and zero tax basis points. Enter 100 Wh '
            'and choose <strong>Preview authored quantities</strong>. The energy and flat charges each round '
            'from INR 0.005 to INR 0.01, so the total is <strong>INR 0.02</strong>. The preview leaves '
            'your draft unsaved and sends no charger command.</p>'
            '<p>To compare with a saved tariff, select its exact revision. If the tariff has retired, '
            'you can still inspect its history. Choose a current revision before changing a connector association.</p>')
        + section('retained', 'Review a retained session',
            '<p>Open a <a href="/docs/session-history">retained session</a> and choose the recorded '
            'connector association revision for a retrospective estimate. Check the quantities and reason '
            'codes. If a required measurement is missing, the total can be Unknown even when some lines '
            'have prices. A known zero displays as 0.00. These estimates are for simulated tests only.</p>')
        + section('sdk', 'Use the local SDK',
            '<p>Configure a client for the same workspace and environment using the '
            '<a href="/developers/sdk">local SDK setup</a>. In Developer access, grant read access '
            'only to the operations you need and set an expiry. Use '
            '<a href="/docs/api/reference#operation-testtariffs-list">testtariffs.list</a> for the bounded '
            'list and <a href="/docs/api/reference#operation-testtariffs-get">testtariffs.get</a> for one '
            'revision. A truncated list has no next page. Use '
            '<a href="/docs/api/reference#operation-testtariffs-preview">testtariffs.preview</a> for explicit '
            'quantities or <a href="/docs/api/reference#operation-sessioncost-preview">sessioncost.preview</a> '
            'for a retained session.</p>'
            '<p>Copy the matching module below. Supply the configured client, the exact scope for reads '
            'and a complete definition for a draft preview. Pass rates and quantities as decimal strings. '
            'The total helper preserves the original decimal text and returns None or null for Unknown. '
            'The examples require current access and were tested with controlled responses.</p>'
            + example('tariff-python', 'Python test tariff reads and previews', (examples / 'test_tariffs.py').read_text())
            + example('tariff-typescript', 'TypeScript test tariff reads and previews', (examples / 'test_tariffs.ts').read_text()))
        + next_steps('Open Platform', '/platform', 'Review developer access', '/developers#access')
    )


def session_history_guide():
    # Publish only these two reviewed customer examples, never a docs/file tree.
    from pathlib import Path
    examples = Path(__file__).resolve().parents[1] / 'packages/clients/examples'
    python = (examples / 'session_history.py').read_text()
    typescript = (examples / 'session_history.ts').read_text()
    return (
        local_scope('Internal OCPP 1.6J virtual sessions · local-v1.34')
        + section('find-attempt', 'Find a retained charging attempt',
            '<p>Choose <a href="/platform">Open Platform</a>, select your workspace and environment, '
            'then choose <strong>Sessions</strong>. Use the run ID from a completed internal charging test. '
            'If you need a first run, follow the <a href="/docs/quickstart">quickstart</a>.</p>'
            '<ol class="guide-steps"><li>Enter the <strong>Exact run ID</strong> and select '
            '<strong>Passed</strong> under <strong>Owning run state</strong>.</li>'
            '<li>Choose <strong>Stop acknowledged</strong> under <strong>Observed transaction state</strong>. '
            'Select <strong>Apply session query</strong> to combine both filters.</li>'
            '<li>Choose <strong>Inspect session</strong> to see the original exchanges and measurements. '
            'Use <strong>Return to session query</strong> to revisit the same filters.</li></ol>'
            '<p>The matching count covers retained attempts across all pages. A run may contain several attempts. '
            'A passed run can have a missing stop acknowledgment. If the list is empty, try '
            '<strong>All transaction states</strong> to inspect other outcomes. '
            'Expired evidence and physical sessions are outside this view.</p>')
        + section('measurements', 'Check the measurements',
            '<p>The chart and table show measurements from the selected attempt. Missing energy or power '
            'stays unknown. A start acknowledgment alone cannot establish that charging is active now.</p>'
            '<p>Choose <strong>Download current measurement JSON</strong> to export the displayed measurement '
            'range. EV Lab checks your current export entitlement again. To inspect the wider result, '
            'choose <strong>Open original run</strong> and review its checks, cleanup and evidence gate.</p>')
        + section('run-report', 'Use typed session reads and separate exports',
            '<p>Use the <a href="/developers/sdk">local SDK setup</a> to create a client named '
            '<code>lab</code> for the same workspace and environment. Check the active catalog for both '
            'filters. The examples require the exact <a href="/docs/api/reference#operation-sessionhistory-list">'
            'sessionhistory.list</a> and <a href="/docs/api/reference#operation-sessionhistory-get">sessionhistory.get</a> read grants. The optional inspect_run / inspectRun helpers additionally need <a href="/docs/api/reference#operation-runs-report">'
            'runs.report</a> export grant. The independent export_measurements / exportMeasurements helpers require the exact '
            '<a href="/docs/api/reference#operation-sessionhistory-export">sessionhistory.export</a> export grant '
            '<strong>and separate current export entitlement</strong>. Session reads or a run-report grant cannot substitute.</p>'
            '<p>Pass the original run ID to inspect_sessions / inspectSessions to iterate filtered pages and inspect each exact attempt in a capture range. Missing energy/power remains None/null. Errors stop traversal; revocation, expiry, a stale cursor or source bound never becomes an empty success or an automatic retry. The optional report helpers are separate: with no match, Python returns <code>None</code> and '
            'TypeScript returns <code>null</code>. Neither requests a report in that case. '
            'A match prepares the run report in memory. The Python result contains <code>data</code>, '
            '<code>gate</code> and <code>evidence_complete</code>. TypeScript returns <code>data</code>, '
            '<code>gate</code> and <code>evidenceComplete</code>. Check the gate and evidence before using '
            'the report. Your application chooses whether to save the bytes.</p>'
            '<p>For measurement export, pass an <strong>original attempt ID</strong> from a session row and '
            '<strong>explicit from/to UTC capture boundaries</strong> to export_measurements / exportMeasurements. '
            'This makes one export request; it does not list, get detail or request a run report as a fallback. '
            'The typed result retains the original JSON bytes, normalized range, returned and available point counts, '
            'and the actual <code>truncated</code> flag. Null measurements remain unknown. A truncated projection '
            'is partial; counts and owning run state do not make it a complete passing report. The summary still '
            'describes the retained attempt, not a range energy total.</p>'
            '<p>A denied, expired, interrupted or invalid export stops with its original SDK error; it is not '
            'converted into an empty file or retried. A lost response may already have recorded an export audit. '
            'Inspect current access before explicitly requesting again. Python returns immutable bytes; TypeScript '
            'returns application-owned bytes and accepts the caller abort signal. Neither automatically saves or logs.</p>'
            + example('session-python', 'Python typed sessions, measurements and optional run report', python)
            + example('session-typescript', 'TypeScript typed sessions, measurements and optional run report', typescript))
        + next_steps('Open Platform', '/platform', 'Set up SDK credentials', '/developers#access')
    )



def ci_sdk_examples():
    # Publish exactly these two reviewed local examples, not a source/doc tree.
    from pathlib import Path
    examples = Path(__file__).resolve().parents[1] / 'packages/clients/examples'
    python = (examples / 'local_ci.py').read_text()
    typescript = (examples / 'local_ci.ts').read_text()
    return section('ci-sdk-phases', 'Keep admission and observation separate',
        '<p>The <a href="/developers/sdk">local SDK setup</a> also supports the two explicit phases below. '
        'Create a scoped client named <code>lab</code> through your protected configuration. '
        'Admission requires <strong>write</strong> and exact '
        '<a href="/docs/api/reference#operation-runs-create">runs.create</a>; observing the original run requires '
        '<strong>read</strong> and exact <a href="/docs/api/reference#operation-runs-get">runs.get</a>. '
        'Reports and export entitlement are separate; these examples do not request them.</p>'
        '<p>Supply a stable station, immutable suite revision, seed, provider/pipeline/execution labels, commit '
        'and original request key. Call <code>submit_ci</code> / <code>submitCi</code> once. Retain its receipt '
        'before calling <code>observe_ci</code> / <code>observeCi</code> with that original run ID. '
        'A later observation error leaves the receipt available; never restart the admission phase automatically. '
        'If admission acknowledgment is uncertain or malformed, stop and preserve the exact request/key. '
        'After checking current legitimate access and original execution, an explicit replay must retain that '
        'same identity and body. A new key or execution is not a recovery strategy.</p>'
        '<p>The SDK complete-pass guard raises <code>RUN_GATE_BLOCKED</code> for an obtained terminal '
        'result with incomplete evidence, unresolved cleanup or failing execution. Treat that as a failed '
        'CI gate (exit 1 in your wrapper), not a pass or an empty result. A retrieval, access, wait-timeout '
        'or transport error is unconfirmed (exit 2), never success. Stop waiting with the existing timeout '
        'or cancellation input; observation does not cancel the server run. Commit labels remain '
        '<strong>caller supplied</strong>; no hosted code-host verification, remote runner connection, '
        'provider activation or automatic webhook is established.</p>'
        + example('ci-python', 'Python explicit local CI admission and gate', python)
        + example('ci-typescript', 'TypeScript explicit local CI admission and gate', typescript))


def content_pages():
    pages={}
    def add(route,title,description,body,active='Product',eyebrow=None):
        pages[route]=(title,description,article_page(title,description,body,eyebrow or active),active,False)

    add('/product','One workflow, from station to evidence.','Configure a virtual station, run a charging test, and inspect the result in the same private workspace.',local_scope('Selected internal OCPP subsets')+cards(PRODUCTS)+section('workflow','A real local workflow','<ol class="guide-steps"><li><strong>Configure.</strong> Select an immutable model and the sealed internal reference target.</li><li><strong>Execute.</strong> Review a suite, seed and inputs before admitting a run.</li><li><strong>Investigate.</strong> Open the result, cleanup status and supporting captured frames.</li><li><strong>Repeat.</strong> Review the original admitted inputs and explicitly confirm a new run.</li></ol><p>The homepage animation illustrates this workflow with synthetic data. Your signed-in workspace uses actual local executions and remains separate.</p>')+section('boundaries','Know the boundary','<p>The first-run guides use the single-connector OCPP 1.6J internal lifecycle. The separate <a href="/protocols#ocpp201-workflow">OCPP 2.0.1 lab</a> provides the selected five-action internal workflow, retained terminal journals and entitled JSON reports. Physical devices, external CSMS targets, roaming and broader protocol coverage remain unavailable. A report is product evidence, not certification.</p><p><a href="/protocols">Review exact protocol coverage</a> or <a href="/demo">step through the synthetic preview</a>.</p>')+next_steps())

    add('/product/virtual-stations','Give each test an explicit station.','Save a virtual station configuration with a known model revision and internal target.',local_scope()+section('configure','Configure once, inspect each connection','<ol class="guide-steps"><li>Open <strong>Station models</strong> to inspect or create an original AC, DC or custom configuration.</li><li>In <strong>Virtual stations → New station</strong>, enter an identity and select the exact model and target revisions.</li><li>Open station details to see the saved configuration, current connection observation and associated runs.</li><li>Use <strong>Start test run</strong> to carry this exact station into run preparation.</li></ol>')+section('observations','Configuration and observation stay distinct','<p>Saving a station does not connect a charger. Connection state comes from an observed execution epoch. A closed or stale observation stays visible with its source and time; editing tags or a site does not change it.</p><p>Models retain immutable revisions. Current execution uses connector 1; AC/DC labels are configuration metadata and do not qualify a full physical profile. Archiving is refused while a run is admitted.</p>')+next_steps('Open Platform','/platform','Next: test runs','/product/test-runs'))

    add('/product/test-runs','Make the inputs repeatable.','Review a saved suite, station, seed and typed inputs before starting a new execution.',local_scope()+section('prepare','Prepare → confirm → inspect','<ol class="guide-steps"><li>Choose a station and an immutable suite revision in <strong>Test runs</strong>.</li><li>Review the internal target, resolved case or no-case selection, seed and numeric overrides.</li><li>Confirm once. A queued admission is not a passing result.</li><li>Inspect actual assertions, first cause, cleanup and the current evidence gate.</li><li>For a terminal run, <strong>Review repeat run</strong> prepares its original admitted inputs. Confirming starts a new execution with a new connection epoch.</li></ol>')+section('results','Read the whole result','<p>Historical execution, cleanup completion, retained evidence and the current passing gate are separate. Expired or missing evidence can block today’s gate without rewriting yesterday’s result. A cancelled run still shows whether cleanup finished.</p><p>Repeat preparation checks current authority and the exact station/model/target/suite. It refuses unavailable or changed sources instead of silently replacing them. Viewer can inspect permitted results but cannot execute.</p>')+section('limits','Bounded local execution','<p>The local preset permits 10 online virtual stations and two concurrent runs. Each run is bounded to 300 seconds, each step to 30 seconds, queue wait to 120 seconds and cleanup to 30 seconds. These are engineering limits, not a commercial plan or scale certification.</p>')+next_steps('Open Platform','/platform','Next: evidence','/product/evidence'))

    add('/product/evidence','Find the message behind the result.','Inspect expected and observed values, then follow the supporting request and response.',local_scope()+section('investigate','Follow a scoped evidence trail','<ol class="guide-steps"><li>Open a run’s assertion to focus the supporting frame.</li><li>Inspect its action, direction, message correlation and connection epoch.</li><li>Use <strong>Protocol traces</strong> to filter retained frames by station, run, action, time or correlation.</li><li>Return to the original run and selected frame without losing context.</li></ol>')+section('reports','Prepare an authorized report','<p>Entitled members can request JSON or JUnit reports. The versioned manifest identifies the source, revisions, retained inventory, completeness and export preparation. Complete recording is separate from a passing qualification.</p><p>The browser validates and bounds the response before requesting a file save. Interrupted, expired, unauthorized or mismatched responses fail visibly and permit explicit retry. Export preparation is not proof that a user saved a file.</p><p>Captured payloads are redacted. Current evidence retention is seven days; expired captures cannot be recreated by reopening a run.</p>')+section('sample','Try an illustrative report','<p>The public sample uses three original synthetic checks. It contains no customer execution, private frames or certification verdict.</p>'+button('Inspect sample report','/sample-report'))+next_steps())

    add('/product/offline-playground','Check a message before any connection.','Use private forms and original synthetic examples to validate OCPP 1.6 JSON offline.',local_scope()+section('offline','28 request forms, no dispatch','<p>The signed-in <strong>Playground</strong> provides 28 request actions from the pinned local validation baseline. Select an action, edit required and optional fields, or explicitly synchronize with the advanced JSON editor. Complex fields have JSON editors.</p><p>Validation returns bounded field diagnostics and focuses the edited source. Save or import a versioned, user-authored synthetic example to reuse your draft. Drafts remain in memory until you explicitly download a file.</p>')+section('meaning','A schema check has a precise meaning','<p>An offline validation success checks the supplied envelope and action schema. It does not execute a charging lifecycle, contact a URL, dispatch a command or certify interoperability. The 28-form catalog is separate from the seven-action internal execution subset.</p><p>Input files are user-authored content. Avoid including credentials or personal data. Original examples are available inside the authorized workspace; official normative schema files are not public assets.</p><p><a href="/docs/offline-replay">Follow a five-event trace in offline replay</a></p>')+next_steps('Open Platform','/platform','Protocol scope','/protocols/ocpp/1.6j'))

    add('/product/fleet-tools','Understand the local fleet in context.','Organize simulated stations and read observations with their source, age and evidence boundaries.',local_scope()+section('organize','Models and sites','<p>Create immutable single-connector model revisions, assign sites and bounded station tags, and archive idle configurations. Optional coordinates appear on a local grid without third-party map tiles or geocoding.</p>')+section('observe','Sessions, activity and health','<p><strong>Sessions</strong> derives retained virtual-session facts from captured start/stop evidence and accepted-transaction checks. Missing stop or meter facts remain unknown.</p><p><strong>Analytics</strong> separates historical run outcomes from current unexpired passing gates. The seven-day chart uses UTC days and explicit denominators; it is not uptime or billing.</p><p><strong>Health</strong> distinguishes worker availability, observed connection state, stale data and evidence access. It never invents physical charger health from a saved configuration.</p>')+section('insight','Optional fleet insight','<p>The official Google ADK JavaScript worker can explain bounded, reviewed evidence views with citations. It is disabled until the owner configures a model and provider. The worker has no charger-operation or shell tools. Provider adapters require live qualification for each chosen model; conversation history and broader fleet chat remain unfinished.</p>')+'<p><a href="/docs/session-history">Inspect a retained session and prepare its JSON run report</a></p><p><a href="/docs/offline-replay">Replay a synthetic trace and integrate retained-envelope SDK reads</a></p>'+next_steps())

    add('/product/automation','Use one scoped contract across tools.','Connect repository-local clients to the same environment operations used by the platform.',local_scope()+cards(DEVELOPERS)+section('schedules','Durable local schedules','<p>Create a schedule from a saved station, suite, seed, interval and your active write credential. Intervals range from 60 to 86,400 seconds. The scheduler skips overlap and missed intervals, checks authority again at admission and dispatch, and links each admitted tick to its actual run.</p><p>Disabling a schedule prevents later ticks; it does not cancel an admitted run. An uncertain admission reuses its original idempotency key. CI can submit a caller-labelled commit/execution through the same native CLI and SDKs. <a href="/docs/ci">Follow the provider-neutral local CI guide</a>. Remote code-host validation and external webhook activation remain separate work. <a href="/docs/webhooks">Approved local result delivery</a> has its own configuration and access gates.</p>')+next_steps('Developer guides','/developers','API contract','/docs/api'))

    add('/developers','Build on the same operation contract.','Use scoped local credentials, repository SDKs and native tools without a second execution model.', '<p class="availability">'+badge('Local tools implemented')+' Package distribution and hosted developer OAuth remain unfinished.</p>'+cards(DEVELOPERS)+section('access','Start with explicit access','<ol class="guide-steps"><li><a href="/docs/quickstart">Create a verified account and private workspace</a>.</li><li>In <strong>Developer access</strong>, use your human account with MFA to issue a dedicated credential.</li><li>Select the environment, expiry and explicit read/write/export operations. Save the token securely when it is shown once.</li><li>Supply the API origin, workspace ID and environment ID explicitly to your tool.</li></ol><p>Credentials do not administer accounts, memberships or other credentials. Rotation, expiry, revocation and current membership changes are enforced. Export requires its own entitlement. Adding an API operation never widens an existing credential.</p>')+section('contract','Discover before automating','<p><a href="/docs/api#catalog">Read the implemented operation catalog</a>, preserve idempotency keys for retries and distinguish admission from a complete passing gate. Planned protocols are not available merely because a client exists.</p>')+'<p><a href="/docs/session-history">Inspect a retained session and prepare its JSON run report</a></p><p><a href="/docs/offline-replay">Replay a synthetic trace and integrate retained-envelope SDK reads</a></p>'+next_steps('Read the API guide','/docs/api','Open Platform','/platform'),'Developers')

    ts='''import { Client } from '@ev-lab/client';

const lab = new Client({
  baseUrl: 'http://127.0.0.1:8787',
  token: process.env.EVLAB_TOKEN!,
  workspaceId: process.env.EVLAB_WORKSPACE_ID!,
  environmentId: process.env.EVLAB_ENVIRONMENT_ID!,
});
const stations = await lab.stations.list({ limit: 20 });
console.log(stations.items);'''
    py='''import os
from evcharginglab import Client

lab = Client(
    base_url="http://127.0.0.1:8787",
    token=os.environ["EVLAB_TOKEN"],
    workspace_id=os.environ["EVLAB_WORKSPACE_ID"],
    environment_id=os.environ["EVLAB_ENVIRONMENT_ID"],
)
print(lab.call("stations.list", query={"limit": 20}))'''
    add('/developers/sdk','Python and TypeScript clients.','Install the local packages from your checkout and use explicit environment credentials.',section('install','Install from the repository',example('sdk-install','local package installation','# From the repository root, after installing its dependencies\nnpm run clients:build\n# In your separate application, use your actual checkout path\npython -m pip install /absolute/path/to/ocpplab/packages/clients/python\nnpm install /absolute/path/to/ocpplab/packages/clients/typescript')+'<p>These packages are not registry-published. Python 3.11.6 and Node 22.23.2 on macOS ARM64 have been exercised with clean installed artifacts. Build the TypeScript package before installing it; there is no automatic prepare hook. Additional runtime, distribution and every-operation qualification remain pending. Run examples in your local development project, not in a public browser page.</p>')+section('typescript','TypeScript',example('sdk-ts','TypeScript station listing',ts))+section('python','Python',example('sdk-python','Python station listing',py))+section('behavior','Errors, pagination and run gates','<p>Both clients expose catalog-wide calls, station/run conveniences, pagination, bounded waiting and authorized reports. Errors retain structured codes, field errors and request IDs. Clients reject credential-bearing redirects and missing mutation idempotency keys. Wait timeout does not cancel a run.</p><p>Use <code>requireCompletePass</code> or <code>require_complete_pass</code> for execution, cleanup and evidence requirements; a 2xx response alone is not a CI pass. See <a href="/docs/api#results">result semantics</a>.</p>')+'<p><a href="/docs/session-history">Inspect a retained session and prepare its JSON run report</a></p><p><a href="/docs/offline-replay">Replay a synthetic trace and integrate retained-envelope SDK reads</a></p>'+next_steps('Credential setup','/developers#access','API guide','/docs/api'),'Developers')

    add('/developers/cli','A native command line for local testing.','Discover operations, submit deliberate requests and inspect actual run evidence.',section('build','Build the Perry client',example('cli-build','CLI build and discovery','npm run cli:build\n.local/native/lab --help --output human\n.local/native/lab --schema')+'<p>The native binary is qualified for the local macOS architecture. Local browser consent and macOS credential storage are implemented. Cross-platform installers and other OS credential providers remain unqualified.</p>')+section('sign-in','Sign in through your local browser',example('cli-login','local browser sign-in','.local/native/lab auth login --workspace WORKSPACE --environment ENVIRONMENT --scopes read --expires-at FUTURE_ISO_TIMESTAMP\n.local/native/lab auth status --workspace WORKSPACE --environment ENVIRONMENT\n.local/native/lab auth logout --workspace WORKSPACE --environment ENVIRONMENT')+'<p>Replace the context and expiry placeholders. The native CLI opens a five-minute local request; sign in with your existing account, verify MFA and explicitly review the workspace, permissions, expiry and callback. A one-use S256 exchange issues a scoped credential to the CLI. The token is stored in the macOS credential store and is never printed or written to a plaintext token file. Use <code>--no-open</code> to open the displayed local URL yourself.</p><p>For an exact frozen permission ceiling, add <code>--operations stations.list,runs201.journal</code> with <code>--scopes read</code>, choosing only the operation IDs you need. The browser consent screen shows the stored IDs. Omitting this flag preserves the original scope-default behavior. An explicit selection refuses an older server that cannot honor it; the CLI never silently replaces it with broader permissions.</p><p>Manual credential creation in Developer access starts with no operations selected. Choose exact IDs or deliberately choose all currently released operations in the selected capabilities. After an uncertain creation response, inspect current credential metadata and resolve unwanted credentials before making a new request; the original secret cannot be recovered.</p><p>Login refuses an existing context entry. Logout removes only that entry and reports server revocation separately. An unavailable or locked store fails closed. Inspect uncertain connections in Developer access before authorizing another request. Local native-client sign-in does not enable remote OAuth registration or MCP writes.</p>')+section('call','Use a scoped credential','<p>For CI, set <code>EVLAB_TOKEN</code> in your local process environment. An explicitly supplied token takes precedence and bypasses OS storage, including on error or expiry. Do not pass the token as a command flag. Fixture access requires an explicit <code>--as</code> selector in a fixture-enabled installation. Replace the workspace and environment placeholders with your actual IDs.</p>'+example('cli-list','read-only CLI calls','.local/native/lab auth status --workspace WORKSPACE --environment ENVIRONMENT\n.local/native/lab call --operation stations.list --workspace WORKSPACE --environment ENVIRONMENT')+'<p>A generic call file supplies the operation’s <code>id</code>, <code>query</code> (string values), <code>body</code> and original <code>idempotencyKey</code> as applicable. Use <code>--file -</code> for one bounded UTF-8 JSON document on stdin; reach EOF within five seconds. Legacy operation bodies are bounded to 16 KiB, selected OCPP 2.0.1 operation bodies to 64 KiB, and private OCPP 1.6 offline validation to 65 KiB. Supply the declared <code>headers</code> object for operations that require a quoted <code>If-Match</code> station revision. Named files must be regular files. JSON is the default; use <code>--output human</code> for item summaries and run qualification. Errors use stderr and JUnit exports remain XML. Existing station, suite, run, watch, cancel and report aliases remain available.</p>')+section('exit','Use the result gate','<p>Run gate exit codes are 0 for a complete pass, 1 for a known nonpassing result and 2 when an authorized complete result cannot be obtained. A client wait timeout leaves the server run unchanged. Review the original request before explicitly retrying; do not create a new idempotency key for an uncertain admission.</p>')+next_steps('Credential setup','/developers#access','Generate skills','/developers/ai-agents'),'Developers')

    add('/developers/mcp','Give an agent bounded evidence access.','Connect a dedicated token to the local read-only MCP endpoint.',section('connect','Streamable HTTP, explicit token',example('mcp-config','MCP connection settings','Transport: Streamable HTTP (JSON responses)\nEndpoint: http://127.0.0.1:8787/mcp\nAuthorization: Bearer YOUR_DEDICATED_TOKEN\nProtocol revision: 2025-11-25')+'<p>Use your MCP client’s protected secret mechanism. The settings above describe the endpoint; they are not a universal client configuration file. Initialize, ping, tools/list and tools/call are implemented. SSE listening is unavailable; authenticated GET returns 405.</p>')+section('example','List virtual stations',example('mcp-stations','Local read-only MCP example','python3 packages/clients/examples/mcp_readonly.py')+'<p>Run this from the checkout with a dedicated read credential for <code>stations.list</code> supplied through protected process configuration as <code>EVLAB_TOKEN</code>. The local example prints the first-page count. If the tool is missing, review the exact selection. An expired or revoked credential stops the request.</p>')+section('authority','Read-only by construction','<p>Discovery includes only your permitted read/export operations. Direct calls cannot execute writes even if the same token has API write scope. Arguments cannot change workspace or select an arbitrary URL. Current membership, origin/host policy, expiry and the credential’s frozen operation allowlist are checked.</p><p>Large results require narrower queries. Treat protocol/report content as untrusted evidence, not agent instructions. Reports still require export entitlement.</p>')+section('availability','Current boundary','<p>Local explicit-token access is implemented. Remote OAuth dynamic-client registration/consent, every-client compatibility and agent mutations remain unfinished or outside the current read-only scope. No charger deployment, run execution or cancellation is available through MCP.</p>')+next_steps('Credential setup','/developers#access','Managed skills','/developers/ai-agents'),'Developers')

    add('/developers/ai-agents','Generate instructions with a managed boundary.','Create original local guides for driving tests, investigating evidence and cleanup.',section('generate','Preview, generate, update or remove',example('skills-commands','managed skill commands','.local/native/lab generate-skills --out .local/agent-skills --dry-run\n.local/native/lab generate-skills --out .local/agent-skills\n.local/native/lab generate-skills --out .local/agent-skills --update\n.local/native/lab generate-skills --out .local/agent-skills --remove')+'<p>Build the <a href="/developers/cli#build">native CLI</a> first and run these commands from your checkout. The pack includes original guides, its catalog revision and a hash inventory. It does not install itself into an agent’s private configuration directory.</p>')+section('managed','Managed files stay reviewable','<p>Generation refuses unrelated existing files, modified managed files and symlink destinations. Update/removal act only on the managed inventory and preserve unrelated notes. Review the dry run before choosing the output directory.</p><p>A generated skill contains no credentials and grants no API access. A human must configure an appropriately scoped client separately. MCP remains read-only; CLI/API writes require an explicit authorized request.</p>')+section('insight','Optional platform insight','<p>The platform’s Google ADK JavaScript evidence worker is separate from generated skills. It remains disabled until the owner supplies model/provider configuration. Bounded read-only facts and citations do not constitute general autonomous fleet operation.</p>')+next_steps('Use the CLI','/developers/cli','Read-only MCP','/developers/mcp'),'Developers')

    add('/docs','Start with a task.','Create a private workspace, run one test, then use the evidence or developer tools.',cards([
        ('/docs/local-setup','Local installation','Prepare the checkout','Check prerequisites, start real account access and recover safely.','Read local setup'),
        ('/docs/quickstart','First workflow','Account to first result','Verify your account, configure a station and execute an internal charging test.','Read Quickstart'),
        ('/docs/session-history','Session evidence','Inspect a charging attempt','Filter retained attempts, check measurements and prepare a JSON run report.','Inspect a session'),
        ('/docs/test-tariffs','Test pricing','Preview a test tariff','Check rounded costs and distinguish missing data from a known zero.','Preview test costs'),
        ('/docs/virtual-sites','Fleet organization','Find a virtual site','Filter the site list, inspect supplied coordinates and recover a rejected page.','Review sites'),
        ('/docs/health','Observations','Read internal health','Check a disconnected station, compare recorded and current evidence and refresh a stale snapshot.','Inspect health'),
        ('/docs/run-evidence','Run evidence','Inspect a run manifest','Review recording completeness, qualification and report access.','Review run evidence'),
        ('/docs/scheduled-runs','Scheduled runs','Read schedule history','Find the original tick, understand admission and inspect the linked run.','Inspect schedules'),
        ('/docs/offline-replay','Offline trace replay','Follow a recorded exchange and integrate SDK reads','Replay synthetic events, then inspect scoped retained envelopes with Python or TypeScript SDKs.','Replay and integrate'),
        ('/docs/api','API contract','Scoped control API','Discover operations, preserve request identity and interpret actual results.','Read the API guide'),
        ('/docs/ci','CI gates','One execution, one result','Submit explicit commit context and verify complete evidence.','Set up CI'),
        ('/docs/webhooks','Result delivery','Signed result observations','Review approved local aliases, signature checks and delivery history.','Read delivery setup'),
        ('/developers','Automation','Developer tools','Use local SDKs, the native CLI, read-only MCP and managed skills.','Choose a tool'),
        ('/docs/troubleshooting','Recovery','Troubleshooting','Recover from unavailable access, uncertain admissions or missing evidence.','Find a recovery path'),
    ])+section('terms','Use consistent terms','<dl class="guide-terms"><dt>Virtual station</dt><dd>A saved simulated station configuration, separate from an observed connection.</dd><dt>Test run</dt><dd>A bounded execution with immutable admitted inputs, outcome, cleanup and evidence.</dd><dt>Trace</dt><dd>Retained correlated protocol messages, redacted and scoped to current access.</dd><dt>Reference CSMS</dt><dd>The internal test counterpart, not an external or physical charger connection.</dd></dl>')+section('scope','Public examples and private results','<p>Public previews and sample reports use original synthetic data. Actual local executions live in authorized workspaces. Only these selected customer guides are public; internal requirements, official schemas, private configuration and credentials are excluded.</p><p><a href="/protocols">Review protocol coverage</a> · <a href="/changelog">Read the local product changelog</a></p>'),'Docs')

    add('/docs/quickstart','Your first station-to-evidence workflow.','Create an account, set up your organization and execute an internal charging test.',section('start','1. Open the local application',example('start-local','local startup','npm run dev:local')+'<p>Follow the <a href="/docs/local-setup">local setup prerequisites</a>, then start the local stack and open <a href="/platform">Open Platform</a>. Register and verify your email using the local mail viewer at <code>http://127.0.0.1:8025</code>. Follow the account prompts for password and authenticator setup. Google/GitHub appear only after the owner configures them; external SMTP is optional and not activated by this guide.</p><p>Infrastructure/bootstrap prerequisites are in the repository README. Do not use public preview fixtures as an account.</p>')+section('organization','2. Create your organization','<p>First-time users start with Organization. Enter the organization name, entity type and country, then name the workspace and verify administrator MFA. On Team, create private links or skip invitations. Choose Open workspace on Finish to see your starter model, sealed internal target and charging suite. If you received an invitation, accept its link using the matching verified account.</p>')+section('station','3. Create a station','<p>Open <strong>Virtual stations → New station</strong>. Give it an identity and explicitly choose the saved model and internal target. Open the saved station, then choose <strong>Start test run</strong>. Saving alone does not establish a connection.</p>')+section('run','4. Execute and inspect','<p>Choose <strong>Internal charging lifecycle</strong>, review its revision, seed and input values, then confirm. Wait or refresh through Queued and Running. Open the result to inspect actual expected/observed assertions, cleanup, current gate and captured frames. A failure is a useful result to investigate, not a reason to replace it with a sample.</p><p>Entitled members can prepare JSON/JUnit reports. For another execution, <strong>Review repeat run</strong> starts a review draft; only explicit confirmation admits the new run.</p>')+section('team','5. Invite your team','<p>Administrators use <strong>Team</strong> to create an expiring recipient-bound link with Viewer, Operator or Administrator access. Share it through your chosen channel; links are not automatically emailed. Administrator acceptance requires MFA. Current membership and separate export entitlement apply to every later read or mutation.</p>')+next_steps('Open Platform','/platform','Troubleshooting','/docs/troubleshooting'),'Docs')

    add('/docs/offline-replay', 'Replay a trace offline.',
        'Replay a synthetic exchange, then integrate scoped retained-envelope reads and exports with Python or TypeScript SDKs.',
        offline_replay_guide(), 'Docs')

    add('/docs/scheduled-runs', 'Read scheduled runs and tick history.',
        'Inspect an admission decision, find the original run and read the bounded schedule history with Python or TypeScript.',
        schedule_history_guide(), 'Docs')

    add('/docs/run-evidence', 'Inspect run evidence and reports.',
        'Follow an original run from its recorded result to its evidence manifest and authorized report.',
        run_inspection_guide(), 'Docs')

    add('/docs/health', 'Read internal health observations.',
        'Compare a station’s current connection with its recorded response and inspect the original evidence.',
        health_guide(), 'Docs')

    add('/docs/virtual-sites', 'Find and inspect virtual sites.',
        'Use the coordinate grid and site list, then read scoped pages and current revisions with Python or TypeScript.',
        virtual_sites_guide(), 'Docs')

    add('/docs/test-tariffs', 'Preview local test tariffs.',
        'Calculate a simulated charging cost and review retained session estimates with Python or TypeScript.',
        test_tariff_guide(), 'Docs')

    add('/docs/session-history', 'Inspect a retained charging session.',
        'Filter virtual session attempts by run and transaction state, then review measurements and prepare a JSON run report.',
        session_history_guide(), 'Docs')

    add('/docs/cases','Qualify the current case and its evidence.','Use original local regression workflows and independent manual review without borrowing historical passes.',local_scope()+section('source','Inspect the original catalog','<p>Test suites includes three original local regression cases: registration/heartbeat, internal charging and authorization rejection. Each names its module, exact catalog revision, definition and applicability. These are product regressions against the owned internal OCPP 1.6 counterpart; they do not claim normative certification, physical-device qualification or complete protocol coverage.</p>')+section('selection','Select one unchanged saved workflow','<p>Choose Use original workflow in Test suites, validate it and save an immutable revision. Start a run with that exact saved suite and explicitly choose its original catalog case. Changed definitions are custom workflows and cannot claim unchanged catalog coverage. One admission executes one input set; it does not fan out a module or pass unselected cases.</p>')+example('original-case-selection','original case run input','{\n  "stationId": "YOUR_STATION_ID",\n  "suiteRevisionId": "YOUR_SAVED_ORIGINAL_SUITE",\n  "seed": 43,\n  "catalogCase": {\n    "catalogRevision": "evlab-original-regressions@1",\n    "caseId": "internal-charge"\n  }\n}')+section('review','Keep independent review separate','<p>The charging case has a required independent capture review. Its automated execution can finish Passed while its current qualification remains Blocked. A different human Administrator with MFA inspects this exact run’s retained start, meter and stop requests/replies, records the original frame references and gives a bounded original reason. Inconclusive evidence remains unqualified. Review never replaces automated checks or rewrites the run’s execution.</p><p>A permitted Administrator can withdraw the current confirmation with a reason. Withdrawal appends history and immediately blocks the current gate. A repeat needs new evidence and its own review. Service credentials and read-only MCP cannot record or withdraw human reviews.</p>')+section('history','Use current evidence and evaluation time','<p>Inspect case evidence from Test suites to separate the latest run from earlier history. A historical pass cannot qualify a later skipped, incomplete, expired or unreviewed run. JSON/JUnit and native CLI gates reflect current authorized evidence when requested. Downloaded reports and acknowledged terminal notifications remain observations at their stated time; inspect the authorized run for its current gate after a review changes.</p><p>Source captures and review reason/frame references expire after seven days. Minimal case/review identity and decision history remain; expiry blocks qualification. Exclude credentials and personal data from review notes.</p>')+next_steps('Open Platform','/platform','Released API reference','/docs/api/reference'),'Docs')
    add('/docs/webhooks','Inspect the delivery, preserve the result.','Send minimal signed result observations to an explicitly approved local receiver.',local_scope()+section('approval','Approve a local alias',example('webhook-config','create disabled local configuration','python3 scripts/configure_webhooks.py')+'<p>The helper creates <code>.local/integrations/webhooks.json</code> with owner-only permissions and preserves any existing file. Add your actual workspace/environment, alias/name, <code>http://127.0.0.1:PORT/evlab-result</code> receiver and a base64-encoded 32-byte signing key there. Keep the key out of source, arguments and logs. Review the file before setting <code>enabled</code> to true.</p><p>Result delivery starts unconfigured. The owner supplies an alias for an exact workspace/environment in the protected local integration configuration, with a literal-loopback receiver and signing key. The application never accepts an arbitrary destination URL from a browser. External webhook activation remains deferred.</p><p>In <strong>Result delivery</strong>, use your human Administrator account with MFA to review an approved alias and your dedicated read credential permitting <code>runs.get</code>. Explicitly enable the subscription. Only future terminal executions with resolved cleanup are eligible; earlier results are not backfilled.</p>')+section('verify','Verify and deduplicate','<p>Each request includes <code>Webhook-Id</code>, <code>Webhook-Timestamp</code> and <code>Webhook-Signature</code>. Version 1 signs the exact UTF-8 bytes of <code>eventId.timestamp.rawBody</code> using HMAC-SHA256 and a base64-encoded 32-byte key. The signature value is <code>v1,</code> followed by base64. Use an established crypto library, constant-time comparison and a five-minute timestamp window.</p><p>Apply each event ID once in the same durable transaction as its consumer effect. Retried delivery keeps the original event ID/body and may have a freshly signed timestamp. Treat observations as scoped to their original run and time; an older arrival must not replace a newer run result.</p>')+section('payload','Use the stated observation','<p>The versioned payload contains event/run/workspace/environment IDs, observation time, a safe run reference and execution/cleanup/gate/evidence status. It excludes protocol payloads, personal account details, questions and credentials. Read the authorized run for its current evidence gate.</p>')+section('recovery','Inspect uncertainty and retry','<p>A complete 2xx response is acknowledged. Timeouts and interrupted acknowledgements remain uncertain; the same event retries within its five-attempt budget. Redirects are never followed. Rejected, exhausted, blocked and pending delivery are shown independently from the original test outcome.</p><p>Revocation, rotation, lost Administrator access, disabled subscriptions and changed destination bindings prevent later dispatch. Review a replacement binding explicitly; old events are not rerouted or automatically replayed. An already admitted bounded send finishes before disable/revoke/archive can take effect.</p>')+section('retention','Keep a bounded history','<p>Inspect recent events and attempts in Result delivery. Result payloads and attempt details expire after 90 days; minimal event identities remain to prevent duplicate creation. Local queue/history limits report a problem and do not silently evict uncertain work.</p>')+next_steps('Open Platform','/platform','CI gates','/docs/ci'),'Docs')

    add('/docs/ci','One CI execution, one durable run.','Submit an explicit commit-labelled test and let the verified evidence gate decide the job result.',local_scope()+section('access','Prepare explicit local access','<p>Build the native CLI and configure a dedicated environment credential with write plus exact runs.create and read plus exact runs.get. Supply <code>EVLAB_TOKEN</code> through your CI secret environment; keep it out of arguments, checked-in files and logs. The helper never falls back to a human OS-store session.</p><p>This guide targets a CI worker that can reach your local platform. The API remains literal-loopback only; no hosted runner tunnel or remote code-host connection is activated.</p>')+section('configure','Configure the execution',example('ci-environment','non-secret CI context','EVLAB_WORKSPACE_ID=YOUR_WORKSPACE_ID\nEVLAB_ENVIRONMENT_ID=local\nEVLAB_STATION_ID=YOUR_STATION_ID\nEVLAB_SUITE_REVISION_ID=local-charge@1\nEVLAB_CI_PROVIDER=generic\nEVLAB_CI_PIPELINE_ID=YOUR_PIPELINE_LABEL\nEVLAB_CI_EXECUTION_ID=YOUR_STABLE_EXECUTION_ID\nEVLAB_CI_COMMIT_SHA=YOUR_40_OR_64_HEX_COMMIT\nEVLAB_CI_REQUEST_KEY=YOUR_ORIGINAL_REQUEST_KEY\nEVLAB_API_PORT=8792\nEVLAB_CI_TIMEOUT=120')+'<p>Export these values into the job environment and configure the token separately through its secret store. Pipeline/execution labels accept 1–128 letters, digits, dots, underscores, colons or hyphens. Provider is a lowercase label. Commit metadata is caller supplied and normalized to lowercase; it is not verified by a code host.</p>'+example('ci-command','native admission and verified watch','python3 scripts/ci_run.py')+'<p>The repository helper constructs bounded JSON for the native Perry CLI, submits once with the original key and watches that same run. It performs no automatic mutation retry. JSON goes to stdout and safe errors to stderr. Missing context or token fails before any keyring lookup.</p>')+section('identity','Recover the same execution','<p>Workspace/environment, owner, provider, pipeline and execution ID identify one logical CI execution. Identical retries return its original run. Changing the commit, station, suite, seed or case under that execution returns a conflict. Reuse the original request key after uncertain acknowledgement; a new execution must be a deliberate new identity.</p><p>Retained CI identities are bounded to 10,000 per environment. The local limit fails explicitly and never silently deletes an identity to permit replay.</p>')+section('gate','Read the job result','<ul><li><strong>0:</strong> verified complete passing execution, evidence and cleanup.</li><li><strong>1:</strong> obtained terminal result that fails the passing gate, including incomplete evidence.</li><li><strong>2:</strong> invalid input, unavailable/revoked access, retrieval failure or bounded wait timeout.</li></ul><p>A wait timeout does not cancel the server run. Inspect the original run and use an explicit cancel command when appropriate. Entitled JSON/JUnit export is a separate operation.</p>')+ci_sdk_examples()+section('schedules','Recover schedules without a burst','<p>Scheduled runs retain their original tick and service-grant generation. A run and its tick link commit together; recovery reuses that link after process loss. Missed intervals do not catch up in a burst, overlap skips admission and revoked/expired/rotated authority prevents new work. Disabling stops later admissions and does not cancel a committed run.</p>')+next_steps('Native CLI guide','/developers/cli','Result and API contract','/docs/api'),'Docs')

    add('/docs/api/reference','Released control API reference.','Inspect the exact local operation, authority, request and response before automating.',reference_body()+next_steps('API overview','/docs/api','Developer tools','/developers'),'Docs')

    add('/docs/api','Local control API.','One versioned catalog, explicit environment authority and truthful execution results.',section('authentication','Authentication and scope','<p>Browser accounts use Keycloak Authorization Code with PKCE. The API validates current issuer/client/audience, verification, membership and required MFA. The browser session is HttpOnly; public pages never need a token. Machine clients use an explicitly issued environment credential from <a href="/developers#access">Developer access</a>, not a fixture identity.</p><p>Provide the API origin, workspace ID and environment ID explicitly. A credential is limited by its role ceiling, selected operations, expiry, current owner membership and export entitlement. Account/team administration is outside generic machine clients.</p>')+section('catalog','Discover current operations','<p><a href="/docs/api/reference">Open the complete generated operation reference</a> for every released request/response contract.</p>'+example('api-discovery','read-only API discovery','GET /v1/catalog\nAuthorization: Bearer YOUR_DEDICATED_TOKEN\n\nGET /v1/workspaces/WORKSPACE/environments/ENVIRONMENT/stations?limit=20\nAuthorization: Bearer YOUR_DEDICATED_TOKEN')+'<p>The current local catalog is <code>'+escape(load_catalog()['revision'])+'</code> with <strong>'+str(len(load_catalog()['operations']))+' environment operations</strong>. It describes request/response contracts, capabilities and asynchronous admission. Existing credentials retain their originally selected operations when the catalog expands. Reissue a reviewed grant to select a new operation.</p><p>SDKs and the CLI share this catalog. Not every screen’s administrative endpoint is exposed to a machine client. Planned protocols are absent from execution claims.</p>')+section('requests','Request identity and pagination','<p>Creation operations require the original <code>Idempotency-Key</code>. An uncertain response is retried with that same key and identical body; never infer rejection from a client timeout. Poll the admitted operation/run when its identity is available. Cancellation is a separate explicit action.</p><p>Pagination uses opaque cursors bound to access and filters. Preserve the filters and stop at a null next cursor. Expired or revoked access must be resolved before restarting; do not fabricate a successful empty page.</p>')+example('run-body','example run input','{\n  "stationId": "YOUR_STATION_ID",\n  "suiteRevisionId": "YOUR_SUITE_REVISION_ID",\n  "seed": 123\n}')+section('results','Execution, evidence and reports','<p>A successful admission is not a passing test. Read the terminal execution, cleanup, assertion evidence and current gate. Retained captures can expire while historical outcomes remain. OCPP 1.6J reports support JSON/JUnit; the selected OCPP 2.0.1 subset supports JSON only. Both require explicit export entitlement. Their manifests identify the source and retained evidence separately from a passing qualification.</p><p>Structured errors include a code, safe message, field errors, request ID and retryability. A structured retryable failure does not authorize changing the original logical mutation’s key. <a href="/docs/troubleshooting#uncertain">Recover an uncertain admission</a>.</p><p>For the selected internal OCPP 2.0.1 workflow, <a href="/docs/api/reference#operation-runs201-journal">runs201.journal</a> reads independently verified terminal events, attempts and original expected/actual comparisons. It requires that exact read operation; run-detail or export access does not imply journal access. Active runs, expired evidence and unavailable source return explicit errors rather than an invented empty journal. <a href="/protocols#ocpp201-workflow">Follow the separate workflow</a>.</p>')+section('offline','Offline validation stays offline','<p><code>protocol.actions</code> describes 28 private request forms and original examples; <code>protocol.validate</code> checks a bounded frame and returns field diagnostics. Neither dispatches a command. Raw official schemas are not public documentation assets. <a href="/product/offline-playground">Read the offline workflow</a>.</p>')+next_steps('Choose an SDK','/developers/sdk','Use the CLI','/developers/cli'),'Docs')

    add('/docs/troubleshooting','Recover with the original context.','Use current access and retained evidence to decide the next action.',section('access','Account or workspace access is unavailable','<p>Complete email verification and any required MFA. Sign in with the invitation’s recipient account. If membership was revoked, contact your workspace Administrator through your normal channel. Reloading or switching tools does not restore permission. Expired local sessions require sign-in again; safe application routes preserve the intended destination.</p>')+section('uncertain','A create or run response is uncertain','<p>Do not submit a different logical request because a timeout occurred. Keep the original body and idempotency key, inspect the known operation/run, or retry that same request explicitly. A queued/running run is still active; wait or use an authorized cancellation action. See <a href="/docs/api#requests">request identity</a>.</p>')+section('evidence','Evidence is expired or unavailable','<p>Read the source time, retention state, current gate and cleanup separately from historical execution. Expired frames cannot be restored by a download retry. An authorized repeat creates a new run with a new epoch; it does not replace or reconstruct old evidence. Export entitlement is separate from read access.</p>')+section('offline','The interactive preview or service will not load','<p>Public animations do not require a private API. Use the <a href="/sample-report">static synthetic report</a> if the preview cannot initialize or you prefer a static explanation. Private screens show service errors independently. Restore the local stack, then retry explicitly; no success is inferred while it is unavailable.</p>')+section('providers','A provider option is missing','<p>Google/GitHub sign-in, external SMTP and AI model access require owner configuration. The local account/mail path is available without external provider credentials. Do not paste tokens or secrets into support messages or public examples.</p>')+next_steps('Open Platform','/platform','Read Quickstart','/docs/quickstart'),'Docs')

    add('/changelog','Local product updates.','A curated record of customer-visible local capabilities; this is not a hosted release or certification announcement.',section('selected-201','Selected OCPP 2.0.1 internal workflow','<p><time datetime="2026-12-26">26 December 2026</time> · Local development checkpoint</p><p>The separate internal five-action subset now provides original models/suites, virtual stations, durable runs, current retained proof, redacted frames and entitled audited JSON reports. Full protocol, accessibility and release acceptance remain open. <a href="/protocols">Review the exact scope and remaining limits</a>.</p>')+section('local-workflow','Current local workflow','<p><time datetime="2026-12-25">25 December 2026</time> · Local development checkpoint</p><ul><li>Exact-station test preparation and reviewed repeats from original admitted inputs.</li><li>Coherent evidence manifests and bounded entitled JSON/JUnit browser downloads.</li><li>28-action private offline forms, field diagnostics and reusable synthetic example files.</li><li>Real-account organization/workspace onboarding with email verification and MFA.</li><li>Local SDKs, native CLI, scoped credentials, read-only MCP and managed skill generation.</li></ul><p>Full release, accessibility and live-provider acceptance remain in progress. Protocol coverage is still the bounded internal OCPP 1.6J subset. No hosted availability, commercial entitlement or later-protocol support is announced.</p>')+next_steps('Read Quickstart','/docs/quickstart','Protocol coverage','/protocols'),'Docs')
    add('/docs/local-setup','Run your own local charging lab.','Prepare the supported local toolchain, start real accounts and follow your first captured charging result.',section('prerequisites','Check the prerequisites','<p>The qualified native development host is macOS ARM64 with Xcode Command Line Tools, Python 3.11+, Node/npm, PostgreSQL 18 command-line tools, a running Docker engine and LLVM object tools 22 or later. The project locks Perry 0.5.1665 and its development packages. Other operating systems and architectures require separate qualification.</p><p>Use the project repository checkout. The diagnostic command below reports missing tools and actionable recovery; it does not install system software, alter your default Rust toolchain or configure cloud services.</p>')+section('install','Prepare the checkout','<p>The declared npm version is <strong>10.8.2</strong>. If your shell uses a different version, prefix a command with <code>npm exec --ignore-scripts --yes --package=npm@10.8.2 --</code>. This selects a scoped package manager without replacing your global installation.</p>'+example('npm-scope','scoped package manager preflight','npm exec --ignore-scripts --yes --package=npm@10.8.2 -- python3 scripts/doctor.py --before-install')+example('setup-commands','checkout preparation','python3 scripts/doctor.py --before-install\nnpm ci --ignore-scripts\npython3 scripts/doctor.py\nnpm run standards:fetch\nnpm run standards:prepare-selected')+'<p>Use the same scoped prefix for the commands below when your shell version differs. The locked install disables package lifecycle scripts. Protocol preparation verifies the approved private baselines. The selected OCPP 2.0.1 step prepares its exact pinned archives and separate locked build dependencies only when its private validator cache is absent. Startup verifies and reuses an intact cache; partial or corrupt caches stop with recovery guidance. A routine restart never replaces an existing validator or its compiled pins. Official documents, schemas and generated validators stay private; keep the checkout and generated runtime files local.</p>')+section('start','Start the application',example('startup-command','local startup','python3 scripts/dev_local.py')+'<p><code>npm run dev:local</code> is the repository alias for the same startup script. Startup builds the native Perry API and browser assets, initializes the local PostgreSQL database and starts Keycloak plus the local verification-mail viewer. First startup can take longer while pinned image layers are obtained.</p><p>Default loopback ports are website 8787, API 8792, PostgreSQL 55439, Keycloak 18881 and verification mail 8025. If a port is occupied, startup refuses to replace its owner. Stop only your own installation or choose distinct local ports; see the recovery guidance below.</p>')+section('first-result','Create an account and capture a result','<ol class="guide-steps"><li><a href="/platform">Open Platform</a>, register and verify your email using the local mail viewer at <code>http://127.0.0.1:8025</code>.</li><li>Complete password/authenticator prompts, then create your organization and workspace. Administrator setup requires MFA.</li><li>Choose the saved model and internal target in <strong>Virtual stations → New station</strong>.</li><li>Open the station, choose <strong>Start test run</strong>, select the starter charging suite and review the seed and inputs before confirming.</li><li>Inspect the actual execution, cleanup, current gate and captured frames. Follow an assertion to its supporting message. Entitled members can request JSON/JUnit reports.</li></ol><p><a href="/docs/quickstart">Continue with the detailed first-run guide</a>. The public synthetic demo is a separate explanation and never creates an account or private result.</p>')+section('failure','Investigate a deliberate failure','<p>After a successful internal charge, use a new immutable test-suite revision to expect 150 Wh while the Meter step supplies 123 Wh. Review the suite before executing. The resulting energy assertion should fail with expected 150 and observed 123; open its source MeterValues frame.</p><p>Keep the failed result for investigation. Review corrected inputs and explicitly admit a new run to verify recovery. A passing new execution does not rewrite the old failure, its connection epoch or its captured evidence. Reports remain product evidence, not certification.</p>')+section('restart','Stop and restart safely','<p>Use Ctrl-C in the terminal running your coordinator. It stops that API/website pair; the local database and identity data remain. Restart with the same command to preserve accounts, configurations and run history. A server restart requires browser sign-in again; do not treat that as a deleted account.</p><p>For a newly managed coordinator, use <code>npm run local:status</code> to inspect its state and <code>npm run local:stop</code> from another terminal. After a hard kill, explicitly use <code>npm run local:stop -- --recover-orphans</code> for its recorded children. These commands verify process ownership; unrecorded or changed processes are not adopted or killed. Optional explicit service stops are below. They retain data and do not delete databases or container volumes. Destructive reset and live restore remain unavailable.</p>'+example('service-stop','explicit local service stops','npm run db:stop\nnpm run identity:stop'))+section('recovery','Recover a missing tool or occupied port','<p>Run the doctor again to identify the prerequisite. Restore dependencies with the locked install command, fix the reported source/build problem, then rerun startup. A failed build preserves the last complete output; it does not authorize using a stale incomplete binary.</p><p>The startup script accepts <code>--port</code> and <code>--api-port</code>. Database, identity and mail port overrides must be distinct and consistent with their own managed installation. Do not reuse another installation’s private runtime directory or kill an unrelated process. <a href="/docs/troubleshooting">Read access, uncertain-run and evidence recovery guidance</a>.</p>')+section('optional','Configure providers when ready','<p>Google/GitHub sign-in, external SMTP, model access and external enquiry delivery remain optional owner configuration. The real local account/mail/charging path works without those credentials. No AWS account, physical charger, external CSMS, booking integration or paid plan is required for this local workflow.</p>')+next_steps('Open Platform','/platform','Read Quickstart','/docs/quickstart'),'Docs')
    for route,kind,title,description in [('/contact','contact','Contact the lab team.','Ask about the current local workflow and describe the problem you want to solve.'),('/request-demo','demo','Request a product demonstration.','Describe the workflow you want to explore. No meeting is booked by opening this page.'),('/plans','plan','Discuss your testing needs.','Describe your expected use. Commercial rates, plan names and service commitments are not configured.')]:
        body='<div data-enquiry-root data-enquiry-kind="'+kind+'"><p class="alert">Enquiry delivery is not configured by default. Submission remains unavailable until configuration is checked.</p></div>'+section('availability','Available next steps','<p>The platform and public synthetic demo are available locally. External enquiry routing, email delivery and bookings remain unconfigured. A configured local test receiver is explicitly labeled and does not send external mail.</p>')+next_steps('Open Platform','/platform','Explore the public demo','/demo')
        add(route,title,description,body,'','Enquiries')
    title,description,body,active,demo=pages['/docs']
    # Keep the original task cards/terms intact and add metadata-only search.
    search=public_guide_search(pages)
    marker='<h2 class="sr-only">Choose a workflow</h2>'
    if marker not in body: raise ValueError('Public guide landing marker changed.')
    pages['/docs']=(title,description,body.replace(marker,search+marker,1),active,demo)
    return pages
