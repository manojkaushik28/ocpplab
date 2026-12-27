/* All catalogues are generated from the canonical Markdown by build.py. */
'use strict';
const D = JSON.parse(document.getElementById('viewer-data').textContent);
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TABS = [
 ['start','Start here','Overview and reading order'],
 ['business','Business requirements','Business needs, value and acceptance'],
 ['requirements','Functional requirements','Detailed behavior by product domain'],
 ['capabilities','Capabilities','Domains and requirement relationships'],
 ['journeys','Journeys','User workflows, screens and failure paths'],
 ['protocols','Protocol coverage','Versions, roles, actions and evidence'],
 ['delivery','Build plan','Releases, implementation slices and checks'],
 ['decisions','Decisions','Open choices, owners and approval gates'],
 ['docs','All documents','Searchable Markdown and page contents']
];
const narrowNavigation = matchMedia('(max-width: 639px)');
function setNavigationExpanded(expanded) {
 $('#navigation').hidden = narrowNavigation.matches && !expanded;
 $('#navigation-toggle').setAttribute('aria-expanded', String(!$('#navigation').hidden));
}

const docs = Object.fromEntries(D.docs.map(d=>[d.id,d]));
const records = Object.fromEntries([...D.business,...D.requirements,...D.scenarios,...D.decisions].map(r=>[r.id,r]));
const state = {tab:'start',doc:'README.md',anchor:'',businessQuery:'',businessRelease:'all',reqQuery:'',reqDomain:'all',reqRelease:'all',docQuery:'',coverageQuery:'',coverageVersion:'all',journey:0};
let returnFocus = null, detailHistory = [];
const source = (file,label='Read canonical source',anchor='') => `<a href="${esc(docURL(file,anchor))}">${esc(label)} ↗</a>`;
const docURL = (file,anchor='') => '#doc='+encodeURIComponent(file)+(anchor?'&anchor='+encodeURIComponent(anchor):'');
const badge = (text,pending=false) => `<span class="badge${pending?' pending':''}">${esc(text)}</span>`;
const ref = id => D.definitions[id] ? `<button class="link-button" data-record="${esc(id)}">${esc(id)}</button>` : esc(id);
const refs = ids => `<div class="chips">${[...new Set(ids)].map(ref).join('')}</div>`;
const rich = text => esc(String(text||'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\b(?:BR-\d{2}|FR-[A-Z]+-\d{3}|SCN-\d{2}|AC-\d{2}|NFR-\d{2}|DEC-\d{2}|STD-\d{2}|WF-\d{2})\b/g,id=>ref(id));
const field = (title,text) => `<section><h3>${esc(title)}</h3><p>${rich(text)}</p></section>`;
const card = (record,summary,meta='') => `<button class="card interactive" data-record="${esc(record.id)}"><span class="id">${esc(record.id)}</span><span class="card-title">${esc(record.title)}</span><p>${richPlain(summary)}</p><div class="chips">${badge(meta||record.release||'Draft')}</div></button>`;
const richPlain = text => esc(String(text||'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[\*`]/g,''));
const table = (headers,rows,render=rich) => `<div class="table-scroll" tabindex="0" role="region" aria-label="${esc(headers.join(' / '))}"><table><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(c=>'<td>'+render(c)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
function searchField(id,label,value,placeholder='Search titles, IDs and content') {return `<div class="field grow"><label for="${id}">${label}</label><input id="${id}" type="search" value="${esc(value)}" placeholder="${placeholder}"></div>`;}
function selectField(id,label,value,options){return `<div class="field"><label for="${id}">${label}</label><select id="${id}">${options.map(([v,t])=>`<option value="${esc(v)}"${v===value?' selected':''}>${esc(t)}</option>`).join('')}</select></div>`;}
const releaseOptions = [['all','All releases'],['R0','R0 · First charge'],['R1','R1 · Interoperability'],['R2','R2 · Advanced testing']];
const empty = '<div class="empty" role="status">No matches. Clear the search or choose a different filter.</div>';
function count(id,n,label){$(id).textContent=`${n} ${label}${n===1?'':'s'}`;}
function renderStart(){
 $('#main').innerHTML=`<div class="notice warning"><strong>Selected internal subsets have recorded qualification.</strong> Full release acceptance remains pending. ${source('94_implementation_status.md','Read current implementation')} · ${source('90_decision_log.md','Review remaining gates')}</div><div class="grid four">${[[D.business.length,'Business outcomes'],[D.requirements.length,'Functional requirements'],[D.scenarios.length,'Acceptance scenarios'],[D.decisions.filter(d=>d.status!=='Accepted').length,'Open decisions']].map(([n,label])=>`<div class="card"><div class="stat-number">${n}</div><div class="stat-label">${label}</div></div>`).join('')}</div><div class="section-label">Choose your reading path</div><div class="grid four">${[['01','Product & business','Scope, outcomes and release decisions','00_business_requirements.md'],['02','Engineering','Architecture, contracts and lifecycles','06_architecture_and_monorepo.md'],['03','QA & integration','Protocol scope and acceptance evidence','10_delivery_and_acceptance.md'],['04','Administration','Permissions, limits and recovery','08_security_and_permissions.md']].map(([n,title,description,file])=>`<a class="card interactive" href="${docURL(file)}"><span class="step-index">${n} / READING PATH</span><span class="card-title">${title}</span><p>${description}</p></a>`).join('')}</div><div class="section-label">The first useful slice</div><div class="grid two"><section class="card"><h3>A complete charge, with evidence.</h3><p>Start with a seeded environment and an internal reference CSMS. Boot a virtual station, authorize a token, complete a transaction, then inspect a repeatable failed assertion.</p><div class="flow-steps"><span>Seed</span><span>Connect</span><span>Charge</span><span>Inspect</span></div>${refs(['BR-01','FR-SIM-003','SCN-01','SCN-03'])}<p>${source('01_scope_and_release_plan.md','Read the R0 boundary')}</p></section><section class="card"><h3>Documentation consistency</h3>${D.checks.map(c=>`<div class="check"><span class="check-icon" aria-hidden="true">✓</span><div><b>${esc(c.title)}</b><p>${esc(c.detail)}</p></div></div>`).join('')}<p>${source('98_documentation_review.md','Review findings and unresolved choices')}</p></section></div><div class="section-label">Explore the workspace domains</div><div class="grid four">${D.domains.map(d=>`<a class="card interactive" href="${docURL(d.source)}"><span class="card-title">${esc(d.title)}</span><p>${d.requirements.length} functional requirements</p></a>`).join('')}</div>`;
}
function renderBusiness(){
 $('#main').innerHTML=`<p class="hint">Each business requirement has a clear title and a description of what the business needs. Open it to read the business value, owner, expected outcome, scope and acceptance criteria.</p><div class="toolbar">${searchField('business-search','Find a business need',state.businessQuery)}${selectField('business-release','Proposed release',state.businessRelease,releaseOptions)}<span id="business-count" class="result-count" role="status"></span></div><div id="business-results" class="grid three"></div>`;
 $('#business-search').oninput=e=>{state.businessQuery=e.target.value;updateBusiness()};$('#business-release').onchange=e=>{state.businessRelease=e.target.value;updateBusiness()}; updateBusiness();
}
function updateBusiness(){const q=state.businessQuery.toLowerCase().trim();const rows=D.business.filter(b=>(!q||JSON.stringify(b).toLowerCase().includes(q))&&(state.businessRelease==='all'||b.release.includes(state.businessRelease)));$('#business-results').innerHTML=rows.map(b=>card(b,b.fields.Description,b.release)).join('')||empty;count('#business-count',rows.length,'business need');}
function renderRequirements(){
 $('#main').innerHTML=`<p class="hint">Each functional requirement describes the behavior the platform must provide. Open it for inputs, rules, permissions, failure handling, data effects and acceptance criteria, together with its business and verification links.</p><div class="toolbar">${searchField('requirement-search','Find a requirement',state.reqQuery)}${selectField('requirement-domain','Domain',state.reqDomain,[['all','All domains'],...D.domains.map(d=>[d.id,d.title])])}${selectField('requirement-release','Proposed release',state.reqRelease,releaseOptions)}<span id="requirement-count" class="result-count" role="status"></span></div><div id="requirement-results" class="grid three"></div>`;
 $('#requirement-search').oninput=e=>{state.reqQuery=e.target.value;updateRequirements()};$('#requirement-domain').onchange=e=>{state.reqDomain=e.target.value;updateRequirements()};$('#requirement-release').onchange=e=>{state.reqRelease=e.target.value;updateRequirements()};updateRequirements();
}
function updateRequirements(){const q=state.reqQuery.toLowerCase().trim();const rows=D.requirements.filter(r=>(!q||JSON.stringify(r).toLowerCase().includes(q))&&(state.reqDomain==='all'||r.domain===state.reqDomain)&&(state.reqRelease==='all'||r.release.includes(state.reqRelease)));$('#requirement-results').innerHTML=rows.map(r=>card(r,r.fields.Description,r.release)).join('')||empty;count('#requirement-count',rows.length,'requirement');}
function renderCapabilities(){
 $('#main').innerHTML=`<p class="hint">${D.domains.length} logical domains connect business outcomes to functional behavior. These are documentation ownership boundaries; they do not imply independently deployed services.</p><div class="grid two">${D.domains.map(d=>{const rs=D.requirements.filter(r=>r.domain===d.id);const bs=[...new Set(rs.flatMap(r=>r.business))];return `<section class="card domain-card"><span class="id">${d.requirements.length} REQUIREMENTS</span><h3>${esc(d.title)}</h3><p class="path">docs/${esc(d.source)}</p><div class="section-label">Business outcomes</div>${refs(bs)}<div class="section-label">Functional behavior</div><div class="chips">${rs.map(r=>`<button class="link-button" data-record="${r.id}">${r.id} · ${esc(r.title)}</button>`).join('')}</div><p>${source(d.source,'Open domain specification')}</p></section>`}).join('')}</div><div class="section-label">Complete requirement-to-evidence mapping</div>${source('91_traceability.md','Open the traceability register')}`;
}
function renderJourneys(){
 const j=D.journeys[state.journey];const bits=j.identity.split(' / ');const frefs=[...new Set((j.evidence.match(/SCN-\d{2}/g)||[]))];
 $('#main').innerHTML=`<div class="toolbar">${selectField('journey-select','Choose a journey',String(state.journey),D.journeys.map((j,i)=>[String(i),j.identity]))}</div><div class="card"><span class="id">${esc(bits[0])}</span><h2>${esc(j.title)}</h2><p class="muted">${esc(j.description)}</p><p><strong>Primary actor:</strong> ${esc(j.actor)}</p><div class="flow-steps">${j.flow.split(' → ').map(x=>`<span>${richPlain(x)}</span>`).join('')}</div><div class="detail-grid">${field('Main flow and decision',j.flow)}${field('Failure and recovery',j.failure)}${field('Evidence and outcome',j.evidence)}</div>${refs(frefs)}<p class="detail-source">${source('02_user_journeys.md','Screen routes, states and low-fidelity layouts','route-action-and-state-map')}</p></div><div class="section-label">Verification scenarios</div><div class="grid two">${frefs.filter(id=>records[id]).map(id=>card(records[id],records[id].fields.Description)).join('')}</div>`;
 $('#journey-select').onchange=e=>{state.journey=Number(e.target.value);renderJourneys()};
}
function renderProtocols(){
 $('#main').innerHTML=`<div class="notice warning"><strong>Verified support: none.</strong> Planned rows describe proposed coverage. Edition, errata and schema artifacts require review before implementation. ${source('92_standards_and_glossary.md','Standards candidates and pinning gaps')}</div><div class="toolbar">${searchField('coverage-search','Filter coverage',state.coverageQuery,'Search action, module, profile or direction')}${selectField('coverage-version','Protocol version',state.coverageVersion,[['all','All versions'],...['1.6J','2.0.1','2.1','2.1.1','2.2.1','2.3.0'].map(v=>[v,v])])}<span id="coverage-count" class="result-count" role="status"></span></div><div id="coverage-results"></div>`;
 $('#coverage-search').oninput=e=>{state.coverageQuery=e.target.value;updateProtocols()};$('#coverage-version').onchange=e=>{state.coverageVersion=e.target.value;updateProtocols()};updateProtocols();
}
function updateProtocols(){
 const q=state.coverageQuery.toLowerCase().trim();let n=0;
 const blocks=D.tables['03_capability_and_protocol_coverage.md'].map((t,i)=>{const rows=t.rows.filter(r=>{const version=r[0].split(' / ')[0];return (!q||r.join(' ').toLowerCase().includes(q))&&(state.coverageVersion==='all'||version===state.coverageVersion||(i===1&&r[0].startsWith('Each of'))||(i===3&&r[0]==='All'))});n+=rows.length;return rows.length?`<h3>${['OCPP core actions','OCPP optional profiles and boundaries','OCPI core modules and directions','OCPI optional modules and topology'][i]||'Coverage'}</h3>${table(t.headers,rows)}`:''});
 $('#coverage-results').innerHTML=blocks.join('')||empty;count('#coverage-count',n,'coverage row');
}
function renderDelivery(){
 const releases=D.tables['01_scope_and_release_plan.md'][0];
 $('#main').innerHTML=`<div class="notice"><strong>Release acceptance remains pending.</strong> All ${D.acceptance.length} acceptance evidence slots are Not run. Release acceptance needs actual results and named approvers.</div><section class="card"><h2>Complete development plan</h2><p>All 106 original tasks are assigned to 12 execution waves. Each task records its current subset, remaining work, dependencies, owner gates and closure evidence.</p><p>${source('14_development_execution_plan.md','Master execution plan')} · ${source('21_complete_task_plan.md','All 106 task checklists')} · ${source('15_development_backlog.md','Backlog and requirement mappings')}</p></section><div class="timeline">${releases.rows.map(r=>`<section class="card release-card"><span class="release-index">PROPOSED RELEASE</span><h3>${esc(r[0])} · ${esc(r[1])}</h3><p>${rich(r[2])}</p><details class="source-panel"><summary>Boundary and sign-off</summary><p><strong>Included scope:</strong> ${rich(r[3])}</p><p><strong>Deferred:</strong> ${rich(r[4])}</p><p><strong>Sign-off:</strong> ${rich(r[5])}</p></details></section>`).join('')}</div><div class="section-label">Ordered implementation slices</div><div class="grid two">${D.slices.map((s,i)=>`<button class="card interactive" data-slice="${i}"><span class="id">${esc(s.id)}</span><span class="card-title">${esc(s.title)}</span><p>${esc(s.description)}</p><div class="chips">${badge('Proposed')}${badge('QA handover')}</div></button>`).join('')}</div><div class="section-label">Acceptance scenarios</div><div class="grid three">${D.scenarios.map(s=>card(s,s.fields.Description,'Not run')).join('')}</div><p class="detail-source">${source('10_delivery_and_acceptance.md','Acceptance register and design walkthroughs')} · ${source('11_deployment_and_operations.md','Operations and recovery')}</p>`;
}
function renderDecisions(){
 $('#main').innerHTML=`<div class="notice warning"><strong>${D.decisions.filter(d=>d.status!=='Accepted').length} open decisions · ${D.decisions.filter(d=>d.status==='Accepted').length} accepted.</strong> Named approvers, stack, standards pins, budgets and release boundaries need explicit review. ${source('90_decision_log.md','Decision log and approval template')}</div><div class="grid three">${D.decisions.map(d=>card(d,d.description,d.status)).join('')}</div><div class="section-label">Standards readiness</div>${table(D.tables['92_standards_and_glossary.md'][0].headers,D.tables['92_standards_and_glossary.md'][0].rows)}`;
}
function renderDocs(){
 const d=docs[state.doc];
 $('#main').innerHTML=`<div class="toolbar">${searchField('document-search','Search all documentation',state.docQuery,'Search titles, IDs or full text')}${selectField('document-select','Document',state.doc,D.docs.map(d=>[d.id,d.title]))}<span id="document-count" class="result-count" role="status"></span></div><div id="document-hits"></div><div class="document-grid"><article class="article" id="article">${d?`<div class="path">docs/${esc(d.id)} · ${d.words.toLocaleString()} words</div>${d.body}`:`<h1>Document not found</h1><p>The requested document is not embedded in this viewer.</p>${source('README.md','Open the documentation index')}`}</article><aside class="toc" aria-label="On this page">${d?`<details class="contents-panel"${matchMedia('(min-width: 900px)').matches?' open':''}><summary>On this page</summary><div class="contents-links">`+d.headings.filter(h=>h.level===2||h.level===3).map(h=>`<a class="${h.level===3?'sub':''}" href="${esc(docURL(d.id,h.anchor))}">${esc(h.title)}</a>`).join('')+'</div></details>':''}</aside></div>`;
 $('#document-search').oninput=e=>{state.docQuery=e.target.value;updateDocs()};$('#document-select').onchange=e=>{if(e.target.value)location.hash=docURL(e.target.value)};updateDocs();
 if(state.anchor) requestAnimationFrame(()=>document.getElementById(state.anchor)?.scrollIntoView({block:'start'}));
}
function updateDocs(){
 const q=state.docQuery.toLowerCase().trim();const matches=D.docs.filter(d=>!q||d.search.includes(q));
 $('#document-select').innerHTML=(matches.some(d=>d.id===state.doc)?'':'<option value="">Choose a matching document</option>')+matches.map(d=>`<option value="${esc(d.id)}"${d.id===state.doc?' selected':''}>${esc(d.title)}</option>`).join('');
 $('#document-count').textContent=`${matches.length} of ${D.docs.length} documents`;
 $('#document-hits').innerHTML=!q?'':matches.length?`<div class="doc-hits">${matches.map(d=>`<a class="link-button" href="${docURL(d.id)}">${esc(d.title)}</a>`).join('')}</div>`:empty;
}
function showDetail(id,title,body,push=true){
 const dialog=$('#detail');
 if(dialog.open&&push) detailHistory.push({id:$('#detail-id').textContent,title:$('#detail-title').textContent,body:$('#detail-body').innerHTML,scroll:dialog.scrollTop});
 if(!dialog.open){returnFocus=document.activeElement;detailHistory=[];dialog.showModal()}
 $('#detail-id').textContent=id;$('#detail-title').textContent=title;$('#detail-body').innerHTML=body;$('#detail-back').hidden=!detailHistory.length;dialog.scrollTop=0;$('#detail-close').focus();
}
function openRecord(id){
 const r=records[id];
 if(!r){const loc=D.definitions[id];if(loc)location.hash=docURL(loc.source,loc.anchor);return}
 if(id.startsWith('DEC-')){showDetail(id,r.title,`<section class="detail-description"><h3>Description</h3><p>${esc(r.description)}</p></section><div class="detail-grid">${field('Options to consider',r.options)}${field('Recommendation and rationale',r.recommendation)}${field('Proposed owner',r.owner)}${field('Blocking gate / status',r.gate)}</div><p class="detail-source">${source('90_decision_log.md')}</p>`);return}
 const b=id.startsWith('BR-');const scenario=id.startsWith('SCN-');
 const related=b?D.requirements.filter(x=>x.business.includes(id)):scenario?D.requirements.filter(x=>x.scenarios.includes(id)):[];
 const description=r.fields.Description?`<section class="detail-description"><h3>Description</h3><p>${rich(r.fields.Description)}</p></section>`:'';
 const fields=Object.entries(r.fields).filter(([key])=>key!=='Description').map(([key,value])=>field(key,value)).join('');
 let connections='';
 if(!b&&!scenario)connections=`<div class="section-label">Business need and verification</div>${refs([...r.business,...r.scenarios,...r.scenarios.map(s=>s.replace('SCN-','AC-'))])}`;
 if(related.length) connections=`<div class="section-label">Connected requirements</div><div class="chips">${related.map(x=>`<button class="link-button" data-record="${x.id}">${x.id} · ${esc(x.title)}</button>`).join('')}</div>`;
 showDetail(id,r.title,`${description}<div class="detail-grid">${fields}</div>${connections}<p class="detail-source">${source(r.source,'Read canonical definition',r.anchor)}</p>`);
}
function openSlice(index){const s=D.slices[index];if(!s)return;showDetail(s.id,s.title,`<p class="detail-intro">${esc(s.description)}</p><div class="detail-grid">${field('Owning paths and prerequisites',s.paths)}${field('Expected interface and fixtures',s.interface)}${field('Negative cases and verification',s.verification)}${field('Demo steps',s.demo)}</div><p class="detail-source">${source('10_delivery_and_acceptance.md','Ordered slice plan','ordered-implementation-slices')}</p>`);}
function closeDetail(){if($('#detail').open)$('#detail').close();}
$('#detail').addEventListener('close',()=>{detailHistory=[];if(returnFocus?.isConnected)returnFocus.focus();returnFocus=null});
$('#detail-close').onclick=closeDetail;
$('#detail-back').onclick=()=>{const prev=detailHistory.pop();if(prev){showDetail(prev.id,prev.title,prev.body,false);$('#detail').scrollTop=prev.scroll}};
$('#detail').addEventListener('click',e=>{if(e.target===$('#detail')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDetail()}});
document.addEventListener('click',e=>{if(e.target.closest('.skip')){e.preventDefault();$('#main').focus();$('#main').scrollIntoView({block:'start'});return}const el=e.target.closest('[data-record],[data-slice]');if(el){if(el.dataset.record)openRecord(el.dataset.record);else openSlice(Number(el.dataset.slice))}});
function route(){
 closeDetail();const hash=location.hash.slice(1);let tab;
 if(hash.startsWith('doc=')) {const p=new URLSearchParams(hash);state.doc=p.get('doc')||'README.md';state.anchor=p.get('anchor')||'';state.anchor=D.anchorAliases?.[state.doc+'#'+state.anchor]||state.anchor;tab='docs'}
 else {tab=hash||'start';state.anchor=''}
 if(tab==='reqs')tab='requirements';if(tab==='build')tab='delivery';
 state.tab=tab;
 $('#navigation').innerHTML=TABS.map(([key,label,description],i)=>`<button type="button" class="nav-item" data-nav="${key}"${tab===key?' aria-current="page"':''}><b><span class="nav-number">${i} ·</span> ${esc(label)}</b><span class="nav-description">${esc(description)}</span></button>`).join('');
 $('#navigation-current').textContent=TABS.find(([key])=>key===tab)?.[1]||'Choose a section';
 setNavigationExpanded(false);
 const label=TABS.find(([key])=>key===tab);$('#page-title').textContent=label?label[1]:'Page not found';$('#section-number').textContent=label?`DOCUMENTATION / 0${TABS.indexOf(label)}`:'DOCUMENTATION';
 document.title=`${label?label[1]:'Page not found'} · EV Charging Lab docs`;
 const views={start:renderStart,business:renderBusiness,requirements:renderRequirements,capabilities:renderCapabilities,journeys:renderJourneys,protocols:renderProtocols,delivery:renderDelivery,decisions:renderDecisions,docs:renderDocs};
 if(views[tab])views[tab]();else $('#main').innerHTML=`<div class="empty">This view does not exist. <a href="#start">Return to Start here</a>.</div>`;
 if(!state.anchor)window.scrollTo(0,0);
}
$('#navigation').addEventListener('click',e=>{const btn=e.target.closest('[data-nav]');if(btn){const target=btn.dataset.nav==='docs'?docURL(state.doc):'#'+btn.dataset.nav;if(location.hash!==target)location.hash=target;else route();requestAnimationFrame(()=>$('#main').focus({preventScroll:true}))}});
$('#navigation-toggle').onclick=()=>setNavigationExpanded($('#navigation-toggle').getAttribute('aria-expanded')!=='true');
narrowNavigation.addEventListener('change',()=>setNavigationExpanded(false));
window.addEventListener('hashchange',route);
let theme='light';try{const stored=localStorage.getItem('ocpplab-docs-theme');theme=['light','dark'].includes(stored)?stored:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch{}
function applyTheme(){document.documentElement.dataset.theme=theme;$('#theme').textContent=theme==='dark'?'Light mode':'Dark mode';$('#theme').setAttribute('aria-pressed',String(theme==='dark'))}
$('#theme').onclick=()=>{theme=theme==='dark'?'light':'dark';applyTheme();try{localStorage.setItem('ocpplab-docs-theme',theme)}catch{}};
$('#print').onclick=()=>window.print();
$('#meta').textContent=`Draft · ${D.revision} · ${D.docs.length} documents · ${D.domains.length} domains · ${D.scenarios.length} acceptance scenarios`;
applyTheme();route();
