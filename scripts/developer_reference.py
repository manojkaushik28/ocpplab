"""Render only reviewed original control DTOs from a current generated catalog."""
import hashlib,json,re
from html import escape as e
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SOURCES={*('packages/contracts/'+name+'.ts' for name in ['session_states','fleet_deployment_schemas','assistant_history','assistant_history_schema','catalog','operation_schemas','reference','local','triggers','test_price_schemas','ocpp201_schemas','ocpp201_runtime','ocpp201_capability','ocpp201_device','ocpp201_device_journal_capability','ocpp201_device_journal_schema','ocpp201_device_workflow_schema','trace_import_records','trace_payload_records','trace_payload_projection','imported_trace','operation_limits']),'scripts/generate_clients.py','packages/contracts/client_dispositions.json'}
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def load_catalog(root=ROOT):
 path=root/'packages/clients/operations.json';record=json.loads((root/'packages/clients/catalog-provenance.json').read_text())
 if record.get('version')!=1 or set(record.get('sources',{}))!=SOURCES or any(digest(root/name)!=value for name,value in record['sources'].items()) or record.get('catalogSha256')!=digest(path):raise RuntimeError('Generated API reference is stale. Run npm run clients:generate before publishing it.')
 catalog=json.loads(path.read_text());ids=[op['id'] for op in catalog['operations']]
 if not ids or len(ids)!=len(set(ids)) or any(not re.fullmatch('[a-z][A-Za-z0-9]*\\.[a-z][A-Za-z0-9]*',id) for id in ids):raise RuntimeError('Unreviewed API reference identity.')
 return catalog

def schema(code,label,id):return f'<details class="api-contract"><summary>{e(label)}</summary><pre id="{e(id)}" tabindex="0" role="region" aria-label="{e(label)}"><code>{e(json.dumps(code,indent=2))}</code></pre></details>'
def reference_body(root=ROOT):
 catalog=load_catalog(root);groups={}
 for op in catalog['operations']:groups.setdefault(op['id'].split('.')[0],[]).append(op)
 group_names={'testtariffs':'Original test tariffs','testtariffassociations':'Virtual connector tariff associations','sessioncost':'Retrospective retained-session test costs','authorizationcatalog':'Synthetic authorization catalogs','authorizationstate':'Run-owned authorization observations','stationinvestigation':'Station investigation','modelcatalog':'Original simulator models','sessionhistory':'Retained session history','sites':'Sites and locations','fleet':'Fleet inventory','cases':'Original regression cases','stations':'Virtual stations','models':'Station models','suites':'Test suites','runs':'Test runs','protocol':'Private offline validation','operations':'Admission operations','models201':'OCPP 2.0.1 models','targets201':'OCPP 2.0.1 internal targets','stations201':'OCPP 2.0.1 virtual stations','suites201':'OCPP 2.0.1 typed suites','runs201':'OCPP 2.0.1 retained runs','protocol201':'OCPP 2.0.1 offline payload validation'}
 group_names.update({'assistantHistory':'Private owner conversations','traceImports':'Sanitized offline trace imports','deviceProfile201':'Local device profile','devicePlans201':'Immutable device comparison plans','deviceTests201':'Assessed local device sessions','deviceRuns201':'Device session lifecycle','deviceControls201':'Confirmed local device commands','deviceResults201':'Retained device journals'})
 navigation='<nav class="api-reference-groups" aria-label="Operation groups">'+''.join('<a href="#group-'+e(group)+'">'+e(group_names.get(group,group.title()))+'</a>' for group in groups)+'</nav>'
 filtering='<div class="field api-reference-filter" data-api-reference-filter hidden><label for="api-operation-filter">Find an operation</label><input type="search" id="api-operation-filter" maxlength="100" placeholder="Name, method, path or capability" aria-describedby="api-operation-count"><p role="status" id="api-operation-count">Showing '+str(len(catalog['operations']))+' operations.</p></div>'
 parts=['<p class="availability">Current local contract · <code>'+e(catalog['revision'])+'</code> · '+str(len(catalog['operations']))+' environment operations · Full release acceptance pending</p>',
  '<p>Use a dedicated environment credential and explicit workspace/environment IDs. Query values are strings. Admission, execution, cleanup and a complete passing evidence gate are separate. These are original control API schemas; private normative OCPP files are excluded.</p>',navigation,filtering]
 for group,operations in groups.items():
  parts.append('<section class="guide-section api-reference-group" aria-labelledby="group-'+e(group)+'"><h2 id="group-'+e(group)+'">'+e(group_names.get(group,group.title()))+'</h2>')
  for op in operations:
   anchor='operation-'+op['id'].replace('.','-');path='/v1/workspaces/{workspaceId}/environments/{environmentId}'+('/'+op['path'] if op['path'] else '')
   search=' '.join([op['id'],op['title'],op['method'],path,op['capability']]).lower()
   parts.append('<details class="api-reference-operation" id="'+e(anchor)+'" data-api-operation data-search="'+e(search,quote=True)+'"><summary><code>'+e(op['id'])+'</code> · '+e(op['title'])+'</summary><p><strong>'+e(op['method'])+'</strong> <code class="api-path">'+e(path)+'</code></p><p>Required capability: <strong>'+e(op['capability'])+'</strong> · Success: <strong>'+str(op['successStatus'])+'</strong>'+(' · Accepted asynchronous work; poll its authorized run/operation.' if op['asynchronous'] else '')+'</p>')
   if op.get('idempotency'):parts.append('<p>Requires your original <code>Idempotency-Key</code>. No automatic mutation retry; identical retries resolve original work and conflicting input is rejected.</p>')
   if op['id'] in {'traceImports.validateCreate','traceImports.projection','traceImports.reviewProjection','traceImports.exportProjection'}:parts.append('<p>Opt-in local trace processing and sanitized fields only. These operations are excluded from MCP and automatic model retrieval. Payload-schema checks do not prove source identity, complete protocol behavior or device effects; raw input is never retained.</p>')
   if op.get('paginated'):parts.append('<p>Preserve filters and the returned opaque cursor. A null next cursor ends the page sequence.</p>')
   if op.get('query'):parts.append(schema(op['querySchema'],op['id']+' query contract',anchor+'-query'))
   if op.get('headers'):parts.append(schema(op['headers'],op['id']+' request header contract',anchor+'-headers'))
   if op.get('body'):parts.append(schema(op['body'],op['id']+' request body contract',anchor+'-body'))
   else:parts.append('<p>This operation does not accept a request body.</p>')
   parts.append(schema(op['response'],op['id']+' response contract',anchor+'-response'))
   if op['id']=='runs.report':parts.append('<p><code>format=junit</code> returns entitled XML; JSON is the default. Expired or unentitled evidence cannot be exported.</p>')
   if op['id'] in ['events.list','runs.events']:parts.append('<p>Use opaque event checkpoints. Unsupported numeric high-water marks are not a safe resume method.</p>')
   parts.append('</details>')
  parts.append('</section>')
 parts.append('<section class="guide-section"><h2 id="errors">Shared errors and retries</h2><p>Errors carry a safe code/message, field diagnostics, request ID and retryability. A retryable error never authorizes changing a mutation’s original logical key. Unavailable or incomplete results block CI; a client wait timeout does not cancel the run.</p>')
 parts.append(schema(catalog['operations'][0]['errors'],'Shared control error contract','shared-control-errors')+'</section>')
 parts.append('<section class="guide-section"><h2 id="boundaries">Separate administrative and client boundaries</h2><dl class="guide-terms">'+''.join('<dt>'+e(key)+'</dt><dd>'+e(value)+'</dd>' for key,value in catalog['exclusions'].items())+'</dl><p>Read-only MCP does not expose write operations. Human account/team/credential/result-delivery administration uses its own access gates.</p></section>')
 parts.append('<section class="guide-section"><h2 id="compatibility">Qualified local use</h2><p>The native source-built CLI and OS store are qualified on the local macOS ARM64 architecture. Python/TypeScript SDKs are repository packages; there is no registry installer or Linux/Windows binary claim.</p><details><summary>Advertised compatible client revisions</summary><ul>'+''.join('<li><code>'+e(v)+'</code></li>' for v in catalog['supportedClientRevisions'])+'</ul></details><p>Review <a href="/developers/cli">CLI authentication and output</a>, <a href="/developers/sdk">SDK setup</a>, <a href="/docs/ci">CI gates</a> and <a href="/docs/webhooks">approved local delivery</a>. Hosted providers, additional OS/client compatibility and whole release acceptance remain unqualified until tested.</p></section>')
 return ''.join(parts)
