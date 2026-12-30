"""Original semantic HTML composed for both public pages and console previews."""
from html import escape
import re

ICONS = {
 'bolt':'M13 2 3 14h8l-1 8 11-13h-8l1-7Z',
 'arrow':'M5 12h14m-5-5 5 5-5 5',
 'sun':'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
 'trace':'M3 6h18M3 12h13M3 18h8M18 17l2 2 3-4',
 'replay':'M4 5v5h5M4 10a8 8 0 1 1 1 7M11 9l5 3-5 3Z',
 'location':'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 'chart':'M4 20V4m0 16h17M9 16v-5m5 5V7m5 9V4',
 'key':'M13 11a5 5 0 1 1 0-7 5 5 0 0 1 0 7ZM6 11l-4 4v6h4v-3h3v-3l2-2',
 'book':'M4 4h16v16H4zM8 4v16m4-11h4m-4 4h4',

 'station':'M6 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17M4 21h14M8 6h6v5H8zM18 7l2 2v7a2 2 0 0 1-4 0',
 'grid':'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 'check':'m5 12 4 4L19 6',
 'activity':'M3 12h4l3-8 4 16 3-8h4',
 'file':'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M8 13h8m-8 4h6',
 'code':'m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18',
 'play':'m8 5 11 7-11 7V5Z',
 'pause':'M7 5v14M17 5v14',
 'reset':'M3 10a9 9 0 1 1 1 8M3 4v6h6',
 'step':'m5 5 10 7-10 7V5Zm14 0v14',
 'moon':'M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z',
 'menu':'M4 6h16M4 12h16M4 18h16',
 'close':'m6 6 12 12M6 18 18 6',
 'shield':'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Zm-4 9 3 3 5-6',
 'layers':'m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
 'settings':'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1 1-3Z',
 'user':'M20 21v-2a6 6 0 0 0-6-6h-4a6 6 0 0 0-6 6v2m8-18a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
 'search':'M21 21l-6-6M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z',
 'clock':'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2',
 'plus':'M12 5v14M5 12h14',
 'external':'M14 3h7v7m0-7L10 14M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5'
}

def icon(name, size=18):
 return f'''<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="{ICONS[name]}"/></svg>'''

def badge(label, tone='', dot=False):
 return f'''<span class="badge {tone}">{"<span class=dot></span>" if dot else ""}{escape(label)}</span>'''

def button(label, href, primary=False, small=False):
 return f'''<a class="button{" primary" if primary else ""}{" small" if small else ""}" href="{href}">{label}</a>'''

def brand():
 return f'''<a class="brand" href="/" aria-label="EV Lab home"><span class="brand-mark ev-lab-icon" aria-hidden="true"></span><span>EV Lab</span></a>'''

def theme_button():
 return f'''<button type="button" class="button quiet theme-toggle" aria-label="Switch color theme" data-theme-toggle>{icon('moon',18)}{icon('sun',18)}</button>'''

def header(active=''):
 nav=''.join(f'<a href="{url}"'+(' aria-current="page"' if active==name else '')+f'>{name}</a>' for name,url in [('Product','/product'),('Protocols','/protocols'),('Developers','/developers'),('Docs','/docs')])
 return f'''<a class="skip" href="#main-content">Skip to content</a><header class="site-header"><div class="container header-inner">{brand()}<nav class="public-nav" id="public-navigation" aria-label="Main navigation">{nav}<a class="mobile-signin" href="/login">Sign in</a></nav><div class="header-actions">{theme_button()}{button('Open Platform','/platform',True,True)}<button class="button mobile-menu" aria-label="Open navigation" aria-expanded="false" aria-controls="public-navigation" id="menu-toggle">{icon('menu',18)}</button></div></div></header>'''

def footer():
 return f'''<footer class="site-footer"><div class="container"><div class="footer-inner"><div>{brand()}<p style="margin:12px 0 0;font-size:11px">A focused workspace for charging validation.</p></div><nav class="footer-links" aria-label="Footer"><a href="/product">Product</a><a href="/protocols">Protocol coverage</a><a href="/docs/quickstart">Quickstart</a><a href="/sample-report">Sample report</a><a href="/developers">Developer tools</a><a href="/changelog">Changelog</a><a href="/faq">FAQ</a><a href="/contact">Contact</a></nav></div><div class="footer-bottom"><span>EV Lab · Local installation</span><span>Selected internal OCPP subsets · Full release acceptance pending.</span></div></div></footer>'''

def document(title, description, body, active='', console=False, demo=False):
 code_index=0
 def code_region(_match):
  nonlocal code_index
  code_index+=1
  return '<pre tabindex="0" role="region" aria-label="'+escape(title,quote=True)+' · Code '+str(code_index)+'">'
 body=re.sub(r'<pre>',code_region,body)
 scripts='<script type="module" src="/assets/apps/website/src/bridge.js"></script>'
 if 'data-enquiry-root' in body: scripts += '<script type="module" src="/assets/apps/website/src/enquiries.js"></script>'
 if console: scripts += '<script defer src="/assets/apps/console/loading_watchdog.js"></script><script type="module" src="/assets/apps/console/client.js"></script>'
 if 'id="local-access"' in body: scripts += '<script type="module" src="/assets/apps/console/development_login.js"></script>'
 if 'id="account-access"' in body: scripts += '<script type="module" src="/assets/apps/console/login.js"></script>'
 if 'id="platform-access"' in body: scripts += '<script type="module" src="/assets/apps/console/onboarding.js"></script>'
 if 'id="developer-consent"' in body: scripts += '<meta name="referrer" content="no-referrer"><script type="module" src="/assets/apps/console/developer_consent.js"></script>'
 # Guided setup has its own account controls and no public navigation.
 guided = 'id="setup-shell"' in body
 content = body if console else ('' if guided else header(active))+'<main id="main-content" tabindex="-1">'+body+'</main>'+('' if guided else footer())
 # The bridge module loads the generated Perry engine only after installing FFI.
 return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="{escape(description,quote=True)}"><meta name="robots" content="noindex,nofollow"><meta name="color-scheme" content="light dark"><title>{escape(title)} · EV Lab</title><link rel="icon" href="/assets/brand/ev-lab-icon.png" type="image/png"><link rel="stylesheet" href="/assets/tokens.css"><link rel="stylesheet" href="/assets/site.css">{scripts}</head><body{' class="console-body"' if console else ''}>{content}<dialog id="frame-dialog" aria-labelledby="frame-dialog-title"><div class="dialog-head split"><h2 id="frame-dialog-title">Message detail</h2><button class="button quiet small" data-close-dialog aria-label="Close message detail">{icon('close')}</button></div><div class="dialog-body" id="frame-dialog-body"></div></dialog></body></html>'''

def preview(expanded=False):
 steps=''.join(f'<button disabled class="step-button" data-demo-action="{10+i}" aria-label="Show {name.lower()} step"'+(' aria-current="step"' if i==0 else '')+f'><span class="step-number">{i+1}</span>{name}</button>' for i,name in enumerate(['Connect','Authorize','Start','Meter','Stop','Inspect']))
 bars=''.join(f'<i style="height:{12+(i*7)%23}px"></i>' for i in range(36))
 return f'''<div data-demo-root class="preview-shell"><h2 class="sr-only">Synthetic charging workflow</h2><div class="preview-chrome"><span class="window-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="preview-title"><span class="mono">EV Lab</span><span>/</span> Pilot workspace</span>{badge('Synthetic preview','accent')}</div><div class="preview-body"><div class="preview-rail" aria-hidden="true">{icon('grid',16)}<span class="selected">{icon('station',16)}</span>{icon('layers',16)}{icon('activity',16)}{icon('settings',16)}</div><section class="preview-workspace" aria-label="Sample virtual station"><div class="split"><h3>Virtual stations</h3>{badge('OCPP 1.6J sample')}</div><p class="section-desc">Local environment · Internal reference CSMS</p><div class="preview-tabs" aria-hidden="true"><span>Station overview</span><span>Session</span><span>Evidence</span></div><div class="station-heading"><span class="station-icon">{icon('station',23)}</span><span><strong>LAB-AC-001</strong><small>Generic AC · Connector 1 · Simulated</small></span><span class="station-state"><span class="badge good" data-demo-status><span class="dot"></span>Available</span></span></div><div class="session-metrics"><div><div class="metric-label">Power</div><div class="value"><span data-demo-power>0</span> <small>kW</small></div></div><div><div class="metric-label">Energy</div><div class="value"><span data-demo-energy>0</span> <small>Wh</small></div></div><div><div class="metric-label">Logical elapsed</div><div class="value mono" style="font-size:22px" data-demo-time>00:01</div></div></div><div class="session-footer"><span data-demo-session>No active session</span><span>Sample data</span></div><div class="energy-bars" aria-hidden="true">{bars}</div></section><section class="preview-messages" aria-label="Sample protocol messages"><div class="messages-head">Messages<span><span data-demo-count>3</span> frames · Correlated</span></div><div class="message-list" data-demo-messages><p style="padding:20px;font-size:12px;color:var(--muted)">Loading the interactive preview. <a href="/sample-report">Read the static sample report</a>.</p></div></section></div><div class="demo-controls"><div class="actions"><button disabled class="button primary small" data-demo-action="1" data-play>{icon('play',13)}<span>Play workflow</span></button><button disabled class="button small" data-demo-action="3" data-step>{icon('step',13)}Step</button><button disabled class="button quiet small" data-demo-action="4">{icon('reset',13)}Reset</button></div><nav class="demo-steps" aria-label="Preview steps">{steps}</nav></div><div class="demo-explanation"><p data-demo-description>The virtual station boots. Step through the workflow to see its status and messages update together.</p><a href="{'/sample-report' if expanded else '/demo'}">{'View sample report' if expanded else 'Explore full demo'} →</a></div>{sample_results(True) if expanded else ''}<p class="motion-note" data-motion-note hidden>Reduced motion: static preview. Use Step or choose a workflow step, or <a href="/sample-report">read the static report</a>.</p><p class="sr-only" role="status" aria-live="polite" data-demo-announcement></p><div class="alert warn" data-demo-error hidden>The interactive preview could not start. <a href="/sample-report">Read the static sample report</a>.</div></div>'''

def sample_results(pending=False):
 return f'''<section class="sample-result" aria-label="Sample assertions"><div class="split"><h3 style="font-size:15px;margin:0">Sample run · Full charging lifecycle</h3><label class="failure-toggle"><input type="checkbox" data-failure-toggle {"disabled" if pending else ""}>Show a failed check</label></div><div class="sample-findings"><button {"disabled" if pending else ""} class="finding" data-open-frame="boot-result">{badge('Pending' if pending else '✓ Pass','' if pending else 'good')}<span><strong>Station boot accepted</strong><small>{"Loading synthetic preview." if pending else "Expected Accepted · Observed Accepted"}</small></span>{icon('arrow',16)}</button><button {"disabled" if pending else ""} class="finding" data-open-frame="meter" data-meter-finding>{badge('Pending' if pending else '✓ Pass','' if pending else 'good')}<span><strong>Energy matches the expected sample</strong><small>{"Step through Meter to inspect the observed energy." if pending else "Expected 123 Wh · Observed 123 Wh"}</small></span>{icon('arrow',16)}</button><button {"disabled" if pending else ""} class="finding" data-open-frame="stop-result">{badge('Pending' if pending else '✓ Pass','' if pending else 'good')}<span><strong>Transaction stop acknowledged</strong><small>{"Step through Stop to inspect the acknowledgment." if pending else "Sample session completed · No live transport"}</small></span>{icon('arrow',16)}</button></div></section>'''

def feature_cards():
 visuals=[f'<div class="mini-stack"><div class="mini-row">{icon("station",20)}<span>LAB-AC-001<br><small>Generic AC · Simulated</small></span>{badge("Available","good",True)}</div><div class="mini-row">{icon("station",20)}<span>LAB-AC-002<br><small>Generic AC · Simulated</small></span>{badge("Offline")}</div></div>',f'<div class="mini-stack"><div class="mini-check">{icon("check",14)}Station boot accepted</div><div class="mini-check">{icon("check",14)}Transaction started</div><div class="mini-check">{icon("check",14)}Meter values captured</div></div>', '<div class="mini-code">CALL · sample-meter<br><span style="color:var(--ink)">MeterValues</span><br>transactionId: 41<br>energy: 123 Wh</div>']
 items=[('01 · Simulate','Start with a virtual station','Understand the connection, connector state and charging session in one place.','/product/virtual-stations'),('02 · Validate','Make each check repeatable','Follow a versioned scenario and inspect its expected and observed outcomes.','/product/test-runs'),('03 · Investigate','Follow the evidence','Move from a finding to its correlated request, response and session context.','/product/evidence')]
 return '<div class="grid3">'+''.join(f'<article class="card feature-card"><div class="feature-visual" aria-hidden="true">{v}</div><div class="feature-copy"><span class="eyebrow">{k}</span><h3>{t}</h3><p>{d}</p><a class="text-link" href="{url}">Explore the workflow →</a></div></article>' for v,(k,t,d,url) in zip(visuals,items))+'</div>'

def home():
 return f'''<section class="hero"><div class="container"><div class="hero-copy"><div><div class="eyebrow">Build confidence before the field trial</div><h1>Validate charging workflows.<br><span>See the evidence.</span></h1></div><div><p class="hero-description">Create virtual stations, run repeatable checks, and investigate failures through correlated protocol evidence.</p><div class="actions">{button('Open Platform '+icon('arrow',15),'/platform',True)}{button('Read Quickstart','/docs/quickstart')}</div><p class="hero-note">{icon('shield',13)}Create an account and set up your organization. Explore the demo anytime.</p></div></div><div class="hero-bottom">{badge('Local execution available','accent')}<span><strong>OCPP 1.6J + OCPP 2.0.1</strong> internal subsets · Full acceptance pending</span><span class="divider">·</span><span>Virtual station → Reference CSMS → Test evidence</span></div></div></section><section class="preview-section"><div class="container"><div class="preview-caption"><span>One charging workflow. Every step connected.</span><span>Simulated preview · No live charger connection</span></div>{preview()}</div></section><section class="section"><div class="container"><div class="section-intro"><div><span class="eyebrow">From a station to an answer</span><h2>A clear path through<br>your charging tests.</h2></div><p>Follow the current local workflow through our product guides and clearly labeled synthetic previews.</p></div>{feature_cards()}</div></section><div class="quote-strip"><div class="container">One station. One scenario. A traceable result.</div></div><section class="section tint"><div class="container"><div class="report-preview"><div class="report-copy"><span class="eyebrow">Evidence, with context</span><h2>Find the message<br>behind the result.</h2><p>A test result is useful when you can explain it. See what was expected, what happened, and which message supports the finding.</p><ul><li>{icon('check',17)}Expected and observed values together</li><li>{icon('check',17)}Correlated station and transaction messages</li><li>{icon('check',17)}Explicit scope and synthetic-data labels</li></ul>{button('Inspect sample report '+icon('arrow',15),'/sample-report')}</div><div class="mini-report"><div class="split"><h3 style="margin:0">Full charging lifecycle</h3>{badge('Synthetic')}</div><div class="report-status"><strong>3 / 3</strong><span class="muted">Illustrative checks<br><small>No runtime qualification implied</small></span></div><div class="report-case"><span>Station boot accepted</span>{badge('✓ Pass','good')}</div><div class="report-case"><span>Energy matches expected sample</span>{badge('✓ Pass','good')}</div><div class="report-case"><span>Transaction stop acknowledged</span>{badge('✓ Pass','good')}</div><a class="text-link" href="/demo?failure=1" style="display:inline-block;margin-top:18px">See a failed assertion →</a></div></div></div></section><section class="section"><div class="container"><div class="section-intro"><div><span class="eyebrow">Protocol scope</span><h2>Precise versions.<br>Honest coverage.</h2></div><p>Qualification is specific to a version, action and workflow. Planned coverage is always labeled.</p></div><div class="grid2"><article class="card protocol-card">{badge('Local internal subset','accent')}<h3>OCPP 1.6J</h3><p>Virtual charging station ↔ Internal reference CSMS</p><div class="protocol-direction"><span>Illustrative request</span><span>Station → CSMS</span></div><pre>[2, "sample-boot", "BootNotification", {{
  "chargePointVendor": "Lab",
  "chargePointModel": "Generic AC"
}}]</pre><a class="text-link" href="/protocols/ocpp/1.6j">Review exact scope →</a></article><article class="card protocol-card">{badge('Selected local scope')}<h3>Beyond the first charge</h3><p>The selected OCPP 2.0.1 internal five-action subset is available locally. OCPI and physical testing remain planned, with separate qualification required.</p><div class="stack" style="margin:26px 0"><div class="split">OCPP 2.0.1{badge('Local · Five actions')}</div><div class="split">OCPI 2.2.1{badge('Planned · R1')}</div><div class="split">Physical lab testing{badge('Planned · R1')}</div></div><a class="text-link" href="/protocols">View coverage and limitations →</a></article></div></div></section><section class="section"><div class="container"><div class="section-intro"><div><span class="eyebrow">For developers</span><h2>The same contract.<br>Your choice of tool.</h2></div><p>Local Python and TypeScript SDKs, a native CLI, read-only MCP and managed skills use explicit environment access. Registry distribution and hosted OAuth remain unfinished.</p></div><div class="actions">{button('Explore developer tools','/developers',True)}{button('Read the API guide','/docs/api')}</div></div></section><section class="section" style="padding-top:0"><div class="container"><div class="closing"><div><h2>See a charging test from start to finish.</h2><p>Step through the sample, inspect its evidence, then explore the quickstart.</p></div><div class="actions">{button('Explore Demo '+icon('arrow',15),'/demo',True)}{button('Quickstart','/docs/quickstart')}</div></div></div></section>'''

def page_heading(title,desc,eyebrow='EV Lab'):
 return f'''<section class="page-hero"><div class="container"><span class="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{desc}</p></div></section>'''

def demo_page():
 return page_heading('Follow a complete charging workflow.','Connect a virtual station, authorize a sample token, start and stop a session, then inspect the messages behind the result.','Interactive product preview')+f'''<section class="section" style="padding-top:32px"><div class="container"><div class="preview-caption"><span>Simulated preview · Synthetic data · No live charger connection</span><span>Perry-powered workflow</span></div>{preview(True)}<div id="sample-evidence" class="alert" style="margin-top:24px">These messages illustrate the intended OCPP 1.6J workflow. No live protocol adapter or accepted interoperability result is represented. <a href="/protocols">Review qualification status</a>.</div></div></section>'''

def protocols():
 rows=[('OCPP 1.6J','Virtual station / internal reference CSMS','Local subset implemented · Acceptance pending','/protocols/ocpp/1.6j'),('OCPP 2.0.1','Virtual station / owned internal counterpart','Local five-action subset · Full acceptance pending','/docs/api/reference'),('OCPI 2.2.1','Sandbox CPO / eMSP','R1 · Planned',None),('OCPP 2.1','Separately reviewed subset','R2 · Planned',None),('OCPI 2.1.1 / 2.3.0','Separately reviewed modules','R2 · Planned',None)]
 table=''.join('<tr><td>'+ (f'<a href="{url}">{v}</a>' if url else v)+f'</td><td>{role}</td><td>{badge(status)}</td></tr>' for v,role,status,url in rows)
 return page_heading('Coverage you can verify.','Version names describe a scope, not a blanket support claim. Qualification requires reviewed artifacts and accepted lifecycle evidence.','Protocol coverage')+f'''<section class="section"><div class="container"><div class="alert warn" style="margin-bottom:24px">Complete protocol qualification is pending. The local OCPP 1.6J lifecycle and separate OCPP 2.0.1 internal five-action subset are implemented; public previews remain synthetic. Physical and external targets are not enabled.</div><div class="table-scroll" tabindex="0" role="region" aria-label="Protocol coverage table"><table><caption class="sr-only">Current and planned protocol coverage</caption><thead><tr><th>Version</th><th>Intended role / boundary</th><th>Status</th></tr></thead><tbody>{table}</tbody></table></div><h2 id="ocpp201-workflow">OCPP 2.0.1 local workflow</h2><p>The selected Edition 4 / November 2026 errata / appendices v1.5 baseline supports BootNotification, Heartbeat, Authorize, StatusNotification and TransactionEvent in an owned internal test. In the platform, open <strong>OCPP 2.0.1 lab</strong>, save original model and suite revisions, create a virtual station and admit a run. Inspect recorded outcome, current retained evidence, redacted frames and an explicitly entitled audited JSON report. Source availability and cleanup remain separate from a passing result.</p><p>Retained event/attempt journals and authored expected/actual comparisons are available for completed runs with verified original source and exact journal access. Broader actions/profiles, physical equipment and external targets remain unfinished. No complete protocol support or certification is claimed. <a href="/docs/api/reference#operation-runs201-create">Review the exact run admission contract</a>, <a href="/docs/api/reference#operation-runs201-journal">inspect the journal contract</a> or <a href="/platform">Open Platform</a>.</p><p class="protocol-note">Optional profiles, formal certification, external endpoints and physical hardware require separate qualification.</p><div class="actions" style="margin-top:28px">{button('Explore the 1.6J sample','/demo',True)}{button('Read the workflow guide','/docs/quickstart')}</div></div></section>'''

def article_page(title,desc,body,eyebrow='Documentation'):
 return page_heading(title,desc,eyebrow)+f'''<section class="section" style="padding-top:36px"><div class="container"><article class="article">{body}</article></div></section>'''

def report():
 return page_heading('The finding and its evidence.','An illustrative report for one virtual station, one transaction and three checks. All data and outcomes below are synthetic.','Sample report')+f'''<section class="section" style="padding-top:32px"><div class="container"><div class="split" style="margin-bottom:24px"><div class="actions">{badge("Synthetic example","accent")}{badge("Not certification")}</div><button class="button no-print" data-print>Print report</button></div><h2 class="sr-only">Sample scope</h2><div class="grid3"><div class="card"><span class="eyebrow">Scope</span><h3 style="margin:12px 0 6px">OCPP 1.6J sample</h3><small>Generic AC · Connector 1</small></div><div class="card"><span class="eyebrow">Counterpart</span><h3 style="margin:12px 0 6px">Reference CSMS</h3><small>Illustrative data · No connection</small></div><div class="card"><span class="eyebrow">Session</span><h3 style="margin:12px 0 6px">Transaction 41</h3><small>01:04 logical time · 123 Wh</small></div></div><div class="card" style="margin-top:24px">{sample_results()}<p class="muted" style="font-size:12px;margin:20px 0 0">Select a finding to inspect its sample frame. Schema validation and runtime acceptance are not claimed.</p></div><div class="actions" style="margin-top:24px">{button('Replay the demo','/demo',True)}{button('Read Quickstart','/docs/quickstart')}</div></div></section>'''

CONSOLE_PREFIX='/w/pilot/e/local'
CONSOLE_NAV=[('overview','Overview','grid'),('stations','Virtual stations','station'),('suites','Test suites','layers'),('runs','Test runs','play'),('traces','Protocol traces','trace'),('playground','Playground','code'),('trace-replay','Offline trace replay','replay'),('health','Health','activity'),('settings','Settings','settings'),('team','Team','grid'),('developer-access','Developer access','key'),('webhooks','Result delivery','activity'),('models','Station models','layers'),('test-authorizations','Test authorization','shield'),('test-tariffs','Test tariffs','layers'),('sites','Sites','location'),('sessions','Sessions','activity'),('analytics','Analytics','chart'),('schedules','Scheduled runs','play'),('assistant','Fleet insight','activity'),('ocpp201','OCPP 2.0.1 lab','station'),('device-journal','Device journal','book'),('device-commands','Local device commands','station')]

def console_page(screen, prefix=CONSOLE_PREFIX):
 active='sessions' if screen=='session-detail' else 'runs' if screen=='run-detail' else 'stations' if screen=='station-detail' else screen.split('/')[0]
 navigation=CONSOLE_NAV
 def nav_link(item):
  slug,name,ico=item
  return f'<a href="{prefix}/{slug}"'+(' aria-current="page"' if active==slug else '')+f'>{icon(ico,20)}<span>{name}</span></a>'
 groups=[
  ('Operations', ['overview','stations','sessions','runs','health','analytics']),
  ('Testing', ['suites','playground','ocpp201','device-commands','schedules']),
  ('Evidence', ['traces','trace-replay','device-journal','assistant']),
  ('Configuration', ['sites','models','test-authorizations','test-tariffs']),
  ('Workspace', ['team','developer-access','webhooks','settings'])
 ]
 links={item[0]:item for item in navigation}
 grouped=[(title,[links[slug] for slug in slugs if slug in links]) for title,slugs in groups]
 nav=''.join('<div class="console-nav-group"><span class="nav-group-label">'+label+'</span>'+''.join(nav_link(item) for item in items)+'</div>' for label,items in grouped if items)
 options=''.join(f'<optgroup label="{label}">'+''.join(f'<option value="{prefix}/{slug}"'+(' selected' if active==slug else '')+f'>{name}</option>' for slug,name,_ in items)+'</optgroup>' for label,items in grouped if items)
 return f'''<a class="skip" href="#main-content">Skip to content</a><div class="console-layout"><aside class="console-sidebar">{brand()}<div class="sidebar-actions"><a class="sidebar-new" hidden href="{prefix}/stations/new">{icon('plus',18)}<span>New station</span></a></div><nav class="console-nav" aria-label="Workspace">{nav}</nav><div class="sidebar-footer"><a class="sidebar-guide" href="/docs/quickstart">{icon('book',18)}<span>Quickstart guide</span></a><button class="sidebar-account" id="account-security" aria-labelledby="account-label current-identity current-role"><span class="account-avatar" data-account-avatar aria-hidden="true">E</span><span><span id="account-label" class="sr-only">Open account</span><span id="current-identity">Checking access…</span><small id="current-role"></small></span>{icon('arrow',16)}</button></div></aside><div class="console-main"><header class="console-topbar"><div class="context-switch"><a href="/platform" data-workspace-name>Workspaces</a><span>/</span><span data-environment-name>Environment</span>{badge('Preview' if prefix.startswith('/demo/') else 'Local')}</div><div class="actions"><a class="workspace-role" href="/protocols">Protocol scope</a>{theme_button()}<a class="button small mobile-account" href="/account">Account</a><button class="button small" id="sign-out">Sign out</button></div></header><div class="mobile-console-nav"><label for="console-nav-select">Workspace section</label><select id="console-nav-select">{options}</select></div><main class="console-content" id="main-content" tabindex="-1" data-console-screen="{screen}"><div class="console-page-heading"><div><h1>{dict((slug,name) for slug,name,_ in CONSOLE_NAV).get(active,'Workspace')}</h1><p>Loading your workspace…</p></div></div><div class="card" aria-busy="true"><span class="sr-only">Loading workspace</span><div class="skeleton"></div><div class="skeleton"></div></div><noscript><div class="alert">The console requires JavaScript. <a href="/sample-report">Read the static sample report</a>.</div></noscript></main></div></div>'''

def account_layout(title, description, target='platform-access'):
 return f'''<section class="account-layout">
 <header><h1>{escape(title)}</h1><p>{escape(description)}</p></header>
 <div id="{target}"><p role="status">Loading account access…</p></div>
 </section>'''

def onboarding_layout():
 return f'''<section id="setup-shell" class="account-layout">
 <div class="setup-bar">{brand()}<div class="setup-tools">{theme_button()}
 <button type="button" class="button quiet" id="setup-signout" disabled>Sign out</button></div></div>
 <div id="platform-access"><h1>Set up EV Lab</h1><p role="status">Checking your account…</p></div>
 </section>'''

def login():
 return f'''<section class="access-entry">
 <header class="access-intro">
   <h1>Test a charging session.<br><span>Trace every message.</span></h1>
   <p>EV Lab connects virtual stations to a local test system so your team can reproduce failures and review the evidence.</p>
 </header>
 <section class="access-panel" aria-labelledby="access-heading">
   <h2 id="access-heading">Sign in to EV Lab</h2>
   <div id="account-access"><p role="status">Checking sign-in options…</p></div>
 </section>
 <nav class="access-explore" aria-label="Explore EV Lab">
   <a href="/demo">{icon('play',22)}<span>Try a charging session<small>Step through a simulated charge.</small></span>{icon('arrow')}</a>
   <a href="/sample-report">{icon('file',22)}<span>Inspect a sample report<small>Follow a check back to its protocol message.</small></span>{icon('arrow')}</a>
   <a href="/docs/quickstart">{icon('book',22)}<span>Set up your workspace<small>Start with a virtual station and a test suite.</small></span>{icon('arrow')}</a>
 </nav>
 </section>'''

def account_page(title, description, target='platform-access'):
 return page_heading(title, description, 'EV Lab')+f'<section class="section" style="padding-top:32px"><div class="container"><div class="card" id="{target}" aria-live="polite"><p>Loading account access…</p></div></div></section>'

def faq_content():
 return '<h2>Can I connect a real charger?</h2><p>Physical and external test connections are outside the current local boundary. <a href="/protocols">Review protocol scope</a>.</p><h2>Which protocols work locally?</h2><p>The seven-action OCPP 1.6J internal lifecycle executes against our reference CSMS. A separate OCPP 2.0.1 internal subset executes BootNotification, Heartbeat, Authorize, StatusNotification and TransactionEvent with retained terminal journals. The private OCPP 1.6 validator offers 28 offline request forms. Full protocol qualification, broader actions, physical and external targets remain pending. <a href="/protocols#ocpp201-workflow">Review the exact local scope</a>.</p><h2>Is the preview live?</h2><p>No. It uses bundled synthetic data with a Perry-compiled browser workflow engine. It sends no charger commands. <a href="/docs/quickstart">Start a real local run</a> in your private workspace.</p><h2>Can I book a demo?</h2><p>External bookings and enquiry delivery are unconfigured. The <a href="/request-demo">demo enquiry page</a> shows its current availability; a local test receiver never books a meeting. <a href="/demo">Explore the public interactive demo</a> immediately.</p><h2>Is the sample report certification?</h2><p>No. It illustrates product evidence. <a href="/product/evidence">Read about actual evidence and reports</a>.</p><h2>Are SDKs and MCP available?</h2><p>Repository-local clients, a native CLI, read-only MCP and generated skills are implemented. Registry distribution and hosted developer OAuth remain unfinished. <a href="/developers">Choose a developer tool</a>.</p>'

def public_pages():
 from website_content import content_pages
 return {
 **content_pages(),
 '/':('Charging validation, with evidence','Explore a virtual charging workflow and inspect correlated sample evidence.',home(),'',True),
 '/demo':('Interactive charging demo','Step through a complete synthetic charging workflow.',demo_page(),'Product',True),
 '/protocols':('Protocol coverage','Planned versions, exact boundaries and qualification status.',protocols(),'Protocols',False),
 '/protocols/ocpp/1.6j':('OCPP 1.6J scope','Internal execution subset, separate offline validation and explicit limitations.',article_page('OCPP 1.6J: the first workflow.','Virtual station to internal reference CSMS. Local subset implemented; full qualification pending.','<div class="alert warn">The official local baseline is pinned. The internal lifecycle executes natively; complete release acceptance and protocol qualification remain pending.</div><h2>Selected lifecycle</h2><p>Boot → Authorize → StartTransaction → MeterValues → StopTransaction. Heartbeat and connector status keep the connection context visible.</p><h2>Illustrative request and response</h2><pre>[2,"sample-boot","BootNotification",{\n  "chargePointVendor":"Lab",\n  "chargePointModel":"Generic AC"\n}]\n\n[3,"sample-boot",{\n  "status":"Accepted",\n  "currentTime":"2026-12-22T09:00:00Z",\n  "interval":60\n}]</pre><h2>Boundary</h2><p>This is a synthetic example. No schema or certification verdict is implied. Physical devices, external CSMS targets and optional profiles are not included in this preview.</p>'+'<h2>Offline validation is a separate feature</h2><p>The private playground offers 28 request forms and original synthetic examples. Offline schema success does not mean those actions execute or interoperate. The internal execution subset is seven actions: BootNotification, Heartbeat, StatusNotification, Authorize, StartTransaction, MeterValues and StopTransaction.</p><p><a href="/product/offline-playground">Review offline validation</a> · <a href="/docs/quickstart">Run the actual local workflow</a></p>'+button('Follow the synthetic sample','/demo',True)),'Protocols',False),
 '/sample-report':('Sample test report','Synthetic checks with linked protocol frames.',report(),'Product',False),
 '/faq':('Frequently asked questions','Answers about the preview, versions, hardware and reports.',article_page('Clear answers before you start.','Scope and limitations of the current local product.',faq_content()),'',False),
 '/login':('Sign in','Sign in or create your EV Lab account.',login(),'',False),
 '/auth/callback':('Completing sign-in','Return securely to EV Lab.',account_page('Completing sign-in.','Verifying your account.','account-access'),'',False),
 '/developer/authorize':('Authorize local CLI','Review the exact workspace and permissions requested by your native CLI.',account_page('Authorize local CLI access.','Review and explicitly approve or deny the CLI you started.','developer-consent'),'',False),
 '/platform':('Your workspaces','Choose your organization and workspace.',account_layout('Workspaces','Choose a workspace or create an organization.'),'',False),
 '/onboarding':('Set up EV Lab','Create your organization and first private workspace.',onboarding_layout(),'',False),
 '/account':('Account and security','Manage optional account MFA and your identity settings.',account_layout('Account','Manage your profile and security settings.'),'',False),
 '/invite':('Accept invitation','Join an explicitly assigned workspace.',account_layout('Join a workspace','Accept an invitation with your verified email address.'),'',False),
 '/dev-login':('Developer fixtures','Explicit developer mode only.',account_page('Developer fixture access.','Only available when the developer identity mode is explicitly enabled.','local-access'),'',False),
 }
