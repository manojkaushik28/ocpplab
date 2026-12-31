import {onCurrentAuthUnavailable} from './auth.js';
import {api,base} from './context.js';
import {estimateSelection,testTariffInput,type TestTariff,type TestTariffAssociation} from '../../packages/contracts/test_tariffs.js';
import {calculateTestCost,type TestCostBreakdown} from '../../packages/contracts/test_tariff_math.js';

type Request=(path:string,options?:RequestInit)=>Promise<any>;
type Pending={resource:string;body:string;key:string;action:'save'|'retire'};
type Revision={revisionId:string;familyId:string;revision:number;parentRevisionId:string|null;definition:any;createdBy:string;createdAt:string;fingerprint:string;partyContext:any;availability:{revision:0|1;state:'Active'|'Retired';retiredAt:string|null};currentHead?:boolean;binding?:any};
const e=(value:unknown)=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const encode=encodeURIComponent;
const idPattern=/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/;
const errorText=(error:any)=>(error instanceof Error?error.message:'The test-cost observation is unavailable.')+Object.entries(error?.fieldErrors||{}).slice(0,8).map(([field,message])=>' '+field+': '+String(message).slice(0,200)).join('');
const denied=(error:any)=>[401,403].includes(Number(error?.status));
const unknownOutcome=(error:any)=>!Number(error?.status) || Number(error.status)>=500;
const json=(value:unknown,label:string)=>`<pre tabindex="0" role="region" aria-label="${e(label)}"><code>${e(JSON.stringify(value,null,2))}</code></pre>`;
const field=(id:string,label:string,max=100,extra='')=>`<div class="field"><label for="${id}">${label}</label><input id="${id}" maxlength="${max}" ${extra}></div>`;
const status=(id:string,text='')=>`<p id="${id}" role="status" tabindex="-1">${text}</p>`;
const input=(id:string)=>document.getElementById(id) as HTMLInputElement;
const select=(id:string)=>document.getElementById(id) as HTMLSelectElement;
const button=(id:string)=>document.getElementById(id) as HTMLButtonElement;
const announce=(element:HTMLElement,text:string,focus=true)=>{element.textContent=text;if(focus && element.isConnected)element.focus();};
const post=(request:Request,resource:string,body:string,key?:string)=>request(api+'/'+resource,{method:'POST',headers:{'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},body});
const storageKey=(principal:string,part:string)=>principal && api?'evlab-test-cost:'+encode(principal)+':'+api+':'+part:'';
function retain(key:string,value:unknown):boolean{
 try{const text=JSON.stringify(value);if(!key || text.length>65536)return false;sessionStorage.setItem(key,text);return true;}catch{return false;}
}
function restore(key:string):any{
 try{const text=key?sessionStorage.getItem(key):null;if(text && text.length<=65536)return JSON.parse(text);}catch{/* A damaged tab draft grants no authority. */}return null;
}
function pendingValid(value:any,pattern:RegExp):value is Pending{
 if(!value || !pattern.test(value.resource) || typeof value.body!=='string' || value.body.length>16384 || !/^[a-f0-9-]{36}$/.test(value.key) || !['save','retire'].includes(value.action))return false;
 try{const parsed=JSON.parse(value.body);return !!parsed && typeof parsed==='object' && !Array.isArray(parsed);}catch{return false;}
}
function originalTariff():TestTariff{return {format:'local-test-tariff@1',name:'Original station test tariff',description:'Authored arithmetic for the internal virtual workflow.',store:'StationTest',protocol:'OCPP 1.6J',currency:'INR',validFrom:'2026-01-01T00:00:00.000Z',validUntil:null,components:[{kind:'Energy',rate:'8.5'},{kind:'ElapsedTime',rate:'60'},{kind:'Flat',rate:'1'}],tax:{mode:'Exclusive',basisPoints:1800},calculationRevision:'local-test-cost@1'};}
function originalAssociation():TestTariffAssociation{return {format:'local-test-tariff-association@1',name:'Original connector test association',description:'Exact virtual connector and immutable tariff selection.',store:'StationTest',protocol:'OCPP 1.6J',stationId:'',expectedStationRevision:1,evseId:1,connectorId:1,tariffRevisionId:'',validFrom:'2026-01-01T00:00:00.000Z',validUntil:null};}
function validityFields(prefix:string):string{return `<div class="grid2">${field(prefix+'-from','Valid from (UTC)',24,'required placeholder="2026-01-01T00:00:00.000Z"')}${field(prefix+'-until','Valid until (UTC), or leave empty for no upper bound',24,'placeholder="2027-01-01T00:00:00.000Z"')}</div><p class="hint">Start-inclusive / end-exclusive UTC interval. Complete session basis must fit one interval; no proration is implied.</p>`;}
function authoredPreviewFields(prefix:string):string{return `<div class="grid2">${field(prefix+'-energy','Authored energy quantity (Wh)',80,'inputmode="decimal" placeholder="1500"')}${field(prefix+'-elapsed','Authored elapsed quantity (integer ms)',16,'inputmode="numeric" placeholder="90000"')}</div><button class="button" type="button" id="${prefix}-preview">Preview authored quantities</button>${status(prefix+'-preview-status')}<div id="${prefix}-preview-result"></div>`;}
function tariffEditor():string{return `<div class="grid2">${field('tariff-name','Tariff title',100,'required')}${field('tariff-description','Description',500)}</div><div class="field"><label for="tariff-currency">Explicit test currency</label><select id="tariff-currency"><option>INR</option><option>USD</option><option>EUR</option></select></div>${validityFields('tariff')}<fieldset><legend>Configured cost components</legend>${[['Energy','Energy · currency per kWh'],['ElapsedTime','Elapsed capture time · currency per hour'],['Flat','Flat · currency per qualified session']].map(([kind,label])=>`<div class="grid2"><label><input type="checkbox" id="tariff-use-${kind}"> ${label}</label>${field('tariff-rate-'+kind,kind+' rate (plain decimal text)',13,'inputmode="decimal" pattern="(0|[1-9][0-9]{0,5})(\\.[0-9]{1,6})?"')}</div>`).join('')}</fieldset>${field('tariff-tax','Exclusive synthetic tax (integer basis points, including explicit 0)',5,'required inputmode="numeric" pattern="[0-9]{1,5}"')}<p class="hint">Rates remain decimal strings. Each configured line is rounded half up once to minor currency units, then exclusive tax is rounded once on the rounded subtotal. Calculation local-test-cost@1; precision 2.</p><button class="button" type="button" id="tariff-validate">Validate authored definition</button>${authoredPreviewFields('tariff')}`;}
function associationEditor():string{return `<div class="grid2">${field('association-name','Association title',100,'required')}${field('association-description','Description',500)}</div><div class="grid2">${field('association-station-q','Find current virtual station by identity',64,'type="search"')}<div class="field"><label for="association-tariff-q">Find saved tariff by title</label><input id="association-tariff-q" type="search" maxlength="100"></div></div><button class="button" type="button" id="association-choices">Load / retry current scoped choices</button>${status('association-choices-status','Loading current virtual stations and tariff revisions…')}<div class="grid2"><div class="field"><label for="association-station">Exact current virtual station</label><select id="association-station" required><option value="">Choose a station explicitly</option></select></div>${field('association-station-revision','Reviewed station revision',10,'required readonly inputmode="numeric"')}</div><button class="button small" type="button" id="association-adopt-station">Use this reviewed current station revision</button><p id="association-binding" class="hint">No station binding selected.</p><div class="field"><label for="association-tariff">Exact immutable tariff revision</label><select id="association-tariff" required><option value="">Choose a tariff revision explicitly</option></select></div><p class="hint">StationTest · OCPP 1.6J · EVSE 1 / connector 1. Current model, target and tariff fingerprints are sealed by the service. Existing selections never follow a latest revision automatically.</p>${validityFields('association')}`;}
function revisionPanel(prefix:'tariff'|'association',viewer:boolean):string{
 const title=prefix==='tariff'?'Test tariff':'Connector association';
 return `<section class="card" id="${prefix}-panel"><h2>${title} revisions</h2><form id="${prefix}-query"><div class="grid2"><div class="field"><label for="${prefix}-store">Test store</label><select id="${prefix}-store"><option>StationTest</option><option>ProxyTest</option><option>RoamingTest</option></select></div>${field(prefix+'-q','Title contains',100,'type="search"')}${prefix==='association'?field('association-filter-station','Exact station ID filter (optional)',64):''}</div><div class="actions"><button class="button" type="submit">Apply ${title.toLowerCase()} query</button><button class="button" type="button" id="${prefix}-query-retry" hidden>Retry exact query</button></div>${status(prefix+'-query-status','Loading saved revisions…')}</form><div id="${prefix}-results"></div><section id="${prefix}-detail" aria-label="Selected ${title.toLowerCase()} revision"></section>${viewer?'<p class="hint">Viewer access can inspect exact saved definitions and nonpersistent previews. Operational writes require current matching authority.</p>':`<form id="${prefix}-form"><h3>${prefix==='tariff'?'Author an original test tariff':'Associate one virtual connector'}</h3><p id="${prefix}-parent">New revision family</p><fieldset id="${prefix}-fields"><legend class="sr-only">${title} definition</legend>${prefix==='tariff'?tariffEditor():associationEditor()}<div class="actions"><button class="button" type="button" id="${prefix}-new">Start a new family from this draft</button><button class="button primary" type="submit" id="${prefix}-save">Save immutable ${title.toLowerCase()}</button></div></fieldset><button class="button" type="button" id="${prefix}-resolve" hidden>Resolve exact original request</button>${status(prefix+'-save-status')}${status(prefix+'-storage-status')}<div id="${prefix}-receipt"></div><div id="${prefix}-pending"></div></form>`}</section>`;
}
export function testTariffsScreen(viewer:boolean):string{
 return `<div class="console-page-heading"><div><h1>Test tariffs and connector associations</h1><p>Immutable local test definitions and reproducible retrospective calculations.</p></div><a class="button" href="${base}/sessions">Investigate retained sessions</a></div><div class="alert">Simulated · StationTest · Approved internal OCPP 1.6J workflow. WorkspaceTest is a scope namespace, not a registered roaming party. These resources send no protocol commands and produce no bill or payment transaction.</div><p>Save an exact tariff, explicitly associate a current virtual connector, then select that association from a retained session. A new revision leaves old definitions, bindings and sealed estimates unchanged.</p>${revisionPanel('tariff',viewer)}${revisionPanel('association',viewer)}`;
}
function breakdownMarkup(value:TestCostBreakdown|null|undefined):string{
 if(!value)return '<p><strong>Total: Unknown (null).</strong> Missing source or price is never zero. A partial component is not the session total.</p>';
 return `<p><strong>${e(value.currency)} ${e(value.total)}</strong> · Precision ${e(value.precision)} · ${e(value.revision)}</p><div class="table-scroll" tabindex="0" role="region" aria-label="Exact test-cost arithmetic · Scrollable table"><table><caption class="sr-only">Exact component arithmetic and rounding</caption><thead><tr><th>Component / rate</th><th>Exact quantity</th><th>Minor-unit arithmetic</th><th>Rounded amount</th></tr></thead><tbody>${value.components.map(line=>`<tr><td>${e(line.kind)}<small>${e(line.rate)} ${e(value.currency)}/${line.kind==='Energy'?'kWh':line.kind==='ElapsedTime'?'hour':'session'}</small><small>Rate scaled ×10⁶: ${e(line.rateScaled6)}</small></td><td>${e(line.quantity)} ${e(line.quantityUnit)}${line.quantityScaled6===null?'':`<small>Quantity scaled ×10⁶: ${e(line.quantityScaled6)}</small>`}</td><td><span class="mono">${e(line.numerator)} / ${e(line.denominator)}</span><small>Quotient ${e(line.quotient)} · Remainder ${e(line.remainder)}</small></td><td>${e(value.currency)} ${e(line.amount)}<small>${e(line.amountMinor)} minor units · ${e(line.rounding)}</small><small>${line.roundedUp?'Rounded up':'Not rounded up'}${line.tie?' · Exact half tie':''}</small></td></tr>`).join('')}</tbody></table></div><dl><div class="kv"><dt>Subtotal after line rounding</dt><dd>${e(value.currency)} ${e(value.subtotal)} · ${e(value.subtotalMinor)} minor units</dd></div><div class="kv"><dt>Exclusive synthetic tax</dt><dd>${e(value.tax.basisPoints)} basis points · ${e(value.currency)} ${e(value.tax.amount)}<small>${e(value.tax.numerator)} / ${e(value.tax.denominator)} · Quotient ${e(value.tax.quotient)} · Remainder ${e(value.tax.remainder)} · ${e(value.tax.rounding)}${value.tax.roundedUp?' · Rounded up':''}${value.tax.tie?' · Exact half tie':''}</small></dd></div><div class="kv"><dt>Final total</dt><dd>${e(value.currency)} ${e(value.total)} · ${e(value.totalMinor)} minor units</dd></div></dl><p class="hint">Component order: ${e(value.componentOrder.join(' → '))}. No quantity or rate is first rounded to whole kWh, hours or currency precision. Known rounded zero is not a claim of free charging.</p>`;
}
function revisionMarkup(item:Revision):string{
 return `<h3 tabindex="-1">${e(item.definition.name)} · Revision ${e(item.revision)}</h3><p>${e(item.definition.description)}</p><dl><div class="kv"><dt>Exact revision / family</dt><dd>${e(item.revisionId)}<small>${e(item.familyId)} · Parent ${e(item.parentRevisionId??'None')}</small></dd></div><div class="kv"><dt>Availability</dt><dd>${e(item.availability.state)} · Availability revision ${e(item.availability.revision)}${typeof item.currentHead==='boolean'?' · '+(item.currentHead?'Current family head':'Historical revision'):''}<small>${e(item.availability.retiredAt??'No retirement recorded')}</small></dd></div><div class="kv"><dt>Local scope / source</dt><dd>Simulated · ${e(item.definition.store)} · ${e(item.definition.protocol)}<small>${e(item.partyContext.kind)} · ${e(item.partyContext.workspaceId)} / ${e(item.partyContext.environmentId)}</small></dd></div><div class="kv"><dt>Validity</dt><dd>${e(item.definition.validFrom)} → ${e(item.definition.validUntil??'No upper bound')}</dd></div><div class="kv"><dt>Fingerprint / creation</dt><dd class="mono">${e(item.fingerprint)}<small>${e(item.createdBy)} · ${e(item.createdAt)}</small></dd></div></dl>${item.binding?`<h4>Association-time binding</h4>${json(item.binding,'Exact association-time station, model, target and tariff binding')}`:''}<details><summary>Original immutable definition</summary>${json(item.definition,'Original immutable test definition')}</details>`;
}
function currentScope(scope:any):boolean{
 return '/v1/workspaces/'+scope?.workspaceId+'/environments/'+scope?.environmentId===api;
}
function checkRevision(item:Revision,prefix:'tariff'|'association'):void{
 const availability=item?.availability;
 if(!item || typeof item.revisionId!=='string' || !idPattern.test(item.revisionId) ||
    !Number.isSafeInteger(item.revision) || item.revision<1 || item.partyContext?.kind!=='WorkspaceTest' ||
    !currentScope(item.partyContext) || item.definition?.store!=='StationTest' || item.definition.protocol!=='OCPP 1.6J' ||
    item.definition.format!==(prefix==='tariff'?'local-test-tariff@1':'local-test-tariff-association@1') ||
    typeof item.definition.name!=='string' || !['Active','Retired'].includes(availability?.state) ||
    availability.revision!==(availability.state==='Active'?0:1)){
  throw new Error('The exact scoped revision is unavailable or incomplete.');
 }
}
function checkPricePage(page:any,prefix:'tariff'|'association',params:URLSearchParams):void{
 const store=params.get('store'),available=store==='StationTest';
 if(page?.revision!=='local-test-price-catalog@1' || page.query?.store!==store ||
    page.query.q!==(params.get('q')??'').trim() || (prefix==='association' && page.query.stationId!==(params.get('stationId')??'')) ||
    page.source?.store!==store || page.source.status!==(available?'Available':'NotImplemented') ||
    !Array.isArray(page.items) || page.returnedCount!==page.items.length || page.items.length>200 ||
    (available ? !Number.isSafeInteger(page.matchedCount) || page.matchedCount<page.items.length ||
      page.truncated!==(page.matchedCount>page.items.length) || page.truncated && page.items.length!==200
      : page.matchedCount!==null || page.items.length!==0 || page.truncated!==false)){
  throw new Error('The revision list response is incomplete. Check the selected store and retry.');
 }
 for(const item of page.items)checkRevision(item,prefix);
 if(new Set(page.items.map((item:Revision)=>item.revisionId)).size!==page.items.length){
  throw new Error('The revision list contains duplicate identities. Retry the exact query.');
 }
}
function checkStationChoices(page:any,params:URLSearchParams):void{
 const source=Array.isArray(page?.sources) && page.sources.length===1?page.sources[0]:null;
 if(page?.revision!=='local-fleet-inventory@1' || !currentScope(page.scope) || page.completeness!=='Complete' ||
    page.query?.source!=='Simulated' || page.query.q!==(params.get('q')??'').trim() ||
    page.query.limit!==200 || page.query.sort!=='created-desc' ||
    ['connection','modelRevisionId','targetRevisionId','siteId','tag'].some(key=>page.query[key]) ||
    source?.source!=='Simulated' || source.status!=='Available' || source.matchedCount!==page.matchedCount ||
    !Array.isArray(page.items) || page.returnedCount!==page.items.length || page.items.length>200 ||
    !Number.isSafeInteger(page.matchedCount) || page.matchedCount<page.items.length ||
    (page.nextCursor===null ? page.matchedCount!==page.items.length :
      typeof page.nextCursor!=='string' || !page.nextCursor || page.items.length!==200 || page.matchedCount<=page.items.length) ||
    page.items.some((row:any)=>row?.source!=='Simulated' || typeof row.id!=='string' || !idPattern.test(row.id) || row.archivedAt!==null) ||
    new Set(page.items.map((row:any)=>row.id)).size!==page.items.length){
  throw new Error('Current virtual station choices are unavailable or incomplete.');
 }
}
function listMarkup(page:any,prefix:string,viewer:boolean):string{
 const count=page.matchedCount===null || page.matchedCount===undefined?'Unknown':e(page.matchedCount);
 return `<p class="alert"><strong>${e(page.source?.store??page.query?.store??'Store unknown')} · ${e(page.source?.status??'Unknown')}</strong> ${e(page.source?.meaning??'No source availability description returned.')}</p><p>${e(page.returnedCount??page.items.length)} returned / ${count} matching revisions.${page.truncated?' Newest 200 shown. Narrow the query.':''} Unavailable stores have Unknown counts.</p>${page.items.length?`<div class="table-scroll" role="region" tabindex="0" aria-label="Saved ${prefix} revisions · Scrollable table"><table><caption class="sr-only">Saved ${prefix} revisions</caption><thead><tr><th>Title / exact revision</th><th>Profile / binding</th><th>Availability / validity</th><th>Action</th></tr></thead><tbody>${page.items.map((item:Revision)=>`<tr><td>${e(item.definition.name)}<small>${e(item.definition.description)}</small><small class="mono">${e(item.revisionId)} · Family revision ${e(item.revision)}</small></td><td>${e(item.definition.store)} · ${e(item.definition.protocol)}${item.definition.currency?`<small>${e(item.definition.currency)} · ${e(item.definition.calculationRevision)}</small>`:`<small>Station ${e(item.definition.stationId)} @${e(item.definition.expectedStationRevision)}</small><small>Tariff ${e(item.definition.tariffRevisionId)} · EVSE 1 / connector 1</small>`}</td><td>${e(item.availability.state)}${typeof item.currentHead==='boolean'?`<small>${item.currentHead?'Current family head':'Historical revision'}</small>`:''}<small>${e(item.definition.validFrom)} → ${e(item.definition.validUntil??'No upper bound')}</small></td><td><button class="button small" type="button" data-review="${e(item.revisionId)}">Review revision ${e(item.revision)}</button>${viewer?'':`<button class="button small" type="button" data-revise="${e(item.revisionId)}">Prepare next revision</button>`}</td></tr>`).join('')}</tbody></table></div>`:'<p>No revisions returned by this query. An unavailable store is not an empty inventory.</p>'}`;
}
function wireAuthoredPreview(request:Request,prefix:string,definition:()=>TestTariff,isCurrent:()=>boolean,onDenied:()=>void):void{
 const action=button(prefix+'-preview'),message=document.getElementById(prefix+'-preview-status')!,result=document.getElementById(prefix+'-preview-result')!;let generation=0,busy=false;
 const edited=()=>{generation++;result.replaceChildren();result.setAttribute('data-stale','true');message.textContent='Quantities changed. The previous authored arithmetic is stale until explicitly previewed again.';};
 input(prefix+'-energy').addEventListener('input',edited);input(prefix+'-elapsed').addEventListener('input',edited);
 action.addEventListener('click',async()=>{if(busy)return;const ownerForm=action.closest('form');if(ownerForm && !ownerForm.reportValidity())return;const own=++generation,definitionText=JSON.stringify(definition()),body=JSON.stringify({definition:JSON.parse(definitionText),quantities:{...(input(prefix+'-energy').value!==''?{energyWh:input(prefix+'-energy').value}:{}),...(input(prefix+'-elapsed').value!==''?{elapsedMs:input(prefix+'-elapsed').value}:{})}});busy=true;action.disabled=true;result.replaceChildren();result.setAttribute('data-stale','true');message.textContent='Calculating explicit authored quantities. Nothing is persisted or dispatched.';
  try{const value=await post(request,'test-tariffs/preview',body);if(own!==generation || !isCurrent() || !action.isConnected)return;if(definitionText!==JSON.stringify(definition())){message.textContent='The definition changed while its example was calculating. The delayed result did not replace the current draft preview.';return;}if(value?.source!=='AuthoredPreview' || value.state!=='Known' || value.persisted!==false ||
      value.dispatched!==false || value.breakdown?.currency!==definition().currency || typeof value.breakdown.total!=='string'){
    throw new Error('The authored calculation is incomplete. No total is available.');
   }
   result.innerHTML=`<h4>Authored quantity example</h4><p>${e(value.source)} · ${e(value.state)}. ${e(value.meaning)}</p>${breakdownMarkup(value.breakdown)}<details><summary>Exact authored preview JSON</summary>${json(value,'Authored test quantity preview JSON')}</details>`;result.removeAttribute('data-stale');announce(message,'Authored example calculated. This is not captured session evidence or a saved estimate.');}
  catch(error){
   if(denied(error))onDenied();
   else if(own===generation && isCurrent() && action.isConnected)announce(message,errorText(error)+' No current total is available. Retry these explicit quantities.');
  }
  finally{busy=false;if(action.isConnected)action.disabled=false;}
 });
}
type EditorConfig={prefix:'tariff'|'association';endpoint:string;initial:()=>any;read:()=>any;fill:(definition:any)=>void;ready?:()=>boolean;afterFill?:()=>void;observed?:(item:Revision)=>void};
type EditorBinding={changed:()=>void;refreshControls:()=>void;locked:()=>boolean;load:()=>Promise<void>};
function bindRevisionPanel(request:Request,viewer:boolean,principal:string,onDenied:()=>void,config:EditorConfig):EditorBinding{
 const p=config.prefix,root=document.getElementById(p+'-panel')!,query=document.getElementById(p+'-query') as HTMLFormElement,results=document.getElementById(p+'-results')!,detail=document.getElementById(p+'-detail')!,queryStatus=document.getElementById(p+'-query-status')!,retry=button(p+'-query-retry');
 const form=document.getElementById(p+'-form') as HTMLFormElement|null,fields=document.getElementById(p+'-fields') as HTMLFieldSetElement|null,saveStatus=document.getElementById(p+'-save-status'),storageStatus=document.getElementById(p+'-storage-status'),save=form?button(p+'-save'):null,resolve=form?button(p+'-resolve'):null;
 const key=storageKey(principal,p),resourcePattern=new RegExp('^'+config.endpoint+'(?:/[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}/(?:revisions|retire))?$');
 let parent='',busy=false,pending:Pending|null=null,uncertain=false,dirty=true,queryGeneration=0,detailGeneration=0,draftGeneration=0,hasResults=false,lastQuery=new URLSearchParams({store:'StationTest'}),selected:Revision|null=null;
 const locked=()=>busy || uncertain;
 const refreshControls=()=>{if(form)form.setAttribute('aria-busy',String(busy));if(fields)fields.disabled=locked();if(save)save.disabled=!dirty || !!config.ready && !config.ready();if(resolve){resolve.hidden=!uncertain;resolve.disabled=busy;}root.querySelectorAll<HTMLButtonElement>('[data-revise],[data-retire]').forEach(control=>control.disabled=viewer || locked() || !!control.dataset.retire && selected?.availability.state!=='Active');const note=document.getElementById(p+'-pending');if(note)note.innerHTML=pending?`<details><summary>Retained exact original ${e(pending.action)} request</summary><p class="mono">${e(pending.resource)}</p>${json(JSON.parse(pending.body),'Retained original request body')}</details>`:'';};
 const persist=()=>{if(!form)return true;const ok=retain(key,{format:'local-test-cost-tab@1',definition:config.read(),parent,pending});if(storageStatus)storageStatus.textContent=ok?'Draft and original mutation request retained in this principal/workspace/environment tab.':'Tab storage unavailable. A new mutation will not be dispatched until its original request can be retained.';return ok;};
 const changed=()=>{draftGeneration++;dirty=true;refreshControls();persist();if(p==='tariff'){document.getElementById('tariff-preview-result')?.replaceChildren();document.getElementById('tariff-preview-result')?.setAttribute('data-stale','true');const message=document.getElementById('tariff-preview-status');if(message)message.textContent='Draft changed. Any previous authored preview is stale.';}};
 const fill=(definition:any,revision='')=>{parent=revision;config.fill(definition);document.getElementById(p+'-parent')!.textContent=revision?'Next immutable revision from '+revision:'New revision family';if(save)save.textContent=revision?'Save next immutable revision':'Save immutable '+(p==='tariff'?'test tariff':'connector association');dirty=true;config.afterFill?.();refreshControls();};
 const invalidateDetail=()=>{
  detailGeneration++;
  selected=null;
  detail.replaceChildren();
  detail.setAttribute('data-stale','true');
 };
 const load=async(params=new URLSearchParams(lastQuery),focus=false)=>{
  invalidateDetail();
  results.replaceChildren();
  const own=++queryGeneration;lastQuery=new URLSearchParams(params);query.setAttribute('aria-busy','true');query.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(control=>control.disabled=true);results.setAttribute('data-stale','true');queryStatus.textContent=hasResults?'Refreshing query. Previous rows and counts are stale.':'Loading saved revisions…';
  try{const page=await request(api+'/'+config.endpoint+'?'+params);if(own!==queryGeneration || !root.isConnected)return;checkPricePage(page,p,params);if(config.observed)page.items.forEach(config.observed);results.innerHTML=listMarkup(page,p,viewer);results.removeAttribute('data-stale');hasResults=true;retry.hidden=true;queryStatus.textContent='Current scoped revision query loaded.';if(focus)queryStatus.focus();refreshControls();}
  catch(error){if(denied(error))return onDenied();if(own!==queryGeneration || !root.isConnected)return;retry.hidden=false;announce(queryStatus,errorText(error)+' Store count is Unknown. Retry the exact query.');}
  finally{if(own===queryGeneration && root.isConnected){query.setAttribute('aria-busy','false');query.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(control=>control.disabled=false);}}
 };
 const inspect=async(id:string,revise=false)=>{
  invalidateDetail();
  const own=detailGeneration,stamp=draftGeneration;queryStatus.textContent='Loading exact revision '+id+'…';
  try{const item:Revision=await request(api+'/'+config.endpoint+'/'+encode(id));if(own!==detailGeneration || !root.isConnected)return;checkRevision(item,p);if(item.revisionId!==id)throw new Error('The exact selected revision was not returned.');config.observed?.(item);selected=item;detail.innerHTML=revisionMarkup(item)+(viewer?'':`<button class="button" type="button" data-retire="${e(item.revisionId)}" ${item.availability.state!=='Active'?'disabled':''}>Retire this exact revision</button><p class="hint">Retirement preserves history and existing sealed estimates. It prevents new selections.</p>`)+(p==='tariff'?`<section aria-label="Authored arithmetic from selected revision">${authoredPreviewFields('selected-tariff')}</section>`:'');detail.removeAttribute('data-stale');if(stamp===draftGeneration && !locked())detail.querySelector<HTMLElement>('h3')!.focus();
   if(p==='tariff')wireAuthoredPreview(request,'selected-tariff',()=>item.definition,()=>own===detailGeneration,onDenied);
   if(revise && !viewer){if(stamp!==draftGeneration || locked()){announce(saveStatus!,'Your draft changed or an original request is unresolved. The delayed revision review did not replace it.',false);return;}fill(item.definition,item.revisionId);changed();input(p+'-name').focus();}refreshControls();
  }catch(error){if(denied(error))return onDenied();if(own===detailGeneration && root.isConnected)announce(queryStatus,errorText(error)+' No current revision detail is available. Retry Review for that exact revision.');}
 };
 query.addEventListener('submit',event=>{event.preventDefault();const params=new URLSearchParams({store:select(p+'-store').value,q:input(p+'-q').value});if(p==='association' && input('association-filter-station').value)params.set('stationId',input('association-filter-station').value);void load(params,true);});retry.addEventListener('click',()=>void load(lastQuery,true));query.addEventListener('input',()=>{queryStatus.textContent='Unapplied query edits. Previous rows and counts still belong to the last successful query.';});
 const submit=async(action:'save'|'retire'='save',retirement?:Revision)=>{
  if(viewer || !form || busy || !uncertain && action==='save' && (!form.reportValidity() || config.ready && !config.ready()))return;
  if(!pending){if(action==='retire' && (!retirement || retirement.availability.state!=='Active' || retirement.availability.revision!==0))return;const body=JSON.stringify(action==='retire'?{expectedAvailabilityRevision:0}:config.read());if(new TextEncoder().encode(body).byteLength>16384){announce(saveStatus!,'Keep the original test definition within the 16 KiB request bound.');return;}pending={resource:config.endpoint+(action==='retire'?'/'+retirement!.revisionId+'/retire':parent?'/'+parent+'/revisions':''),body,key:crypto.randomUUID(),action};}
  if(!persist()){if(!uncertain)pending=null;refreshControls();announce(saveStatus!,uncertain?'The unresolved original request remains retained in memory. Restore scoped tab storage before resolving it; no replay was dispatched.':'Original request could not be retained in scoped tab storage. Nothing was dispatched. Restore tab storage before retrying.');return;}
  const original=pending;busy=true;refreshControls();announce(saveStatus!,uncertain?'Resolving the exact retained request…':'Recording immutable '+original.action+' request…');
  try{const saved:Revision=await post(request,original.resource,original.body,original.key);if(!form.isConnected)return;if(typeof saved.revisionId!=='string' || !saved.definition)throw new Error('The service did not return a complete immutable revision receipt.');config.observed?.(saved);pending=null;uncertain=false;if(original.action==='save'){fill(saved.definition,saved.revisionId);dirty=false;}document.getElementById(p+'-receipt')!.innerHTML=`<p><strong>${original.action==='retire'?'Retirement recorded':'Immutable revision saved'}:</strong> <span class="mono">${e(saved.revisionId)}</span>. Existing associations and estimates were not rewritten.</p>`;persist();announce(saveStatus!,'Original request recorded. Review the receipt; no protocol action was dispatched.');void load();}
  catch(error){if(denied(error))return onDenied();if(!form.isConnected)return;uncertain=unknownOutcome(error);if(!uncertain)pending=null;persist();announce(saveStatus!,errorText(error)+(uncertain?' Outcome uncertain. Resolve the retained original resource, body and key before editing or another write.':' Draft retained and editable. Review fields, current references and authority before a new request.'));}
  finally{busy=false;refreshControls();}
 };
 root.addEventListener('click',event=>{const target=(event.target as Element).closest<HTMLButtonElement>('button');if(!target)return;if(target.dataset.review)void inspect(target.dataset.review);if(target.dataset.revise && !viewer && !locked())void inspect(target.dataset.revise,true);if(target.dataset.retire && selected?.revisionId===target.dataset.retire && !locked())void submit('retire',selected);});
 if(form && !viewer){
  fill(config.initial());const saved=restore(key);if(saved?.format==='local-test-cost-tab@1' && saved.definition && typeof saved.parent==='string' && (!saved.parent || idPattern.test(saved.parent))){try{fill(saved.definition,saved.parent);if(pendingValid(saved.pending,resourcePattern)){pending=saved.pending;uncertain=true;}announce(saveStatus!,uncertain?'An unresolved original request was restored. Resolve it before editing or saving another request.':'Scoped tab draft restored. Nothing was saved by restoring it.');}catch{fill(config.initial());announce(saveStatus!,'The saved draft could not be restored. No saved resource or pending command was replayed.');}}
  form.addEventListener('input',changed);form.addEventListener('change',changed);form.addEventListener('submit',event=>{event.preventDefault();void submit();});resolve!.addEventListener('click',()=>void submit());button(p+'-new').addEventListener('click',()=>{if(locked())return;fill(config.read());changed();announce(saveStatus!,'New family draft. Existing immutable revisions are unchanged.');});
  if(p==='tariff'){
   wireAuthoredPreview(request,'tariff',config.read,()=>!uncertain,onDenied);
   button('tariff-validate').addEventListener('click',async()=>{if(locked() || !form.reportValidity())return;const stamp=draftGeneration;busy=true;refreshControls();try{await post(request,'test-tariffs/validate',JSON.stringify(config.read()));if(form.isConnected && stamp===draftGeneration)announce(saveStatus!,'Definition validated. Nothing persisted or dispatched.');}catch(error){if(denied(error))return onDenied();if(form.isConnected && stamp===draftGeneration)announce(saveStatus!,errorText(error));}finally{busy=false;refreshControls();}});
  }refreshControls();persist();
 }
 void load();return {changed,refreshControls,locked,load:()=>load()};
}
export function bindTestTariffs(request:Request,viewer:boolean,principal:string):void{
 const panel=document.getElementById('tariff-panel');
 if(!panel)return;
 const onDenied=()=>{
  if(!panel.isConnected || panel.dataset.denied)return;
  panel.dataset.denied='true';
  document.getElementById('association-panel')?.remove();
  panel.innerHTML='<h2 tabindex="-1">Current test-price access is unavailable</h2><p>Reload this workspace after access is restored. A retained request must be resolved before editing.</p><a class="button" href="'+e(base)+'/test-tariffs">Check current access</a>';
  panel.querySelector('h2')!.focus();
 };
 const unsubscribe=onCurrentAuthUnavailable(onDenied);
 window.addEventListener('pagehide',unsubscribe,{once:true});
 const readTariff=():TestTariff=>({format:'local-test-tariff@1',name:input('tariff-name').value,description:input('tariff-description').value,store:'StationTest',protocol:'OCPP 1.6J',currency:select('tariff-currency').value as TestTariff['currency'],validFrom:input('tariff-from').value,validUntil:input('tariff-until').value || null,components:(['Energy','ElapsedTime','Flat'] as const).filter(kind=>input('tariff-use-'+kind).checked).map(kind=>({kind,rate:input('tariff-rate-'+kind).value})),tax:{mode:'Exclusive',basisPoints:Number(input('tariff-tax').value)},calculationRevision:'local-test-cost@1'});
 const syncRates=()=>{for(const kind of ['Energy','ElapsedTime','Flat']){const rate=input('tariff-rate-'+kind);rate.disabled=!input('tariff-use-'+kind).checked;rate.required=!rate.disabled;}};
 const fillTariff=(v:TestTariff)=>{for(const [field,value] of [['name',v.name],['description',v.description],['from',v.validFrom],['until',v.validUntil??''],['tax',String(v.tax.basisPoints)]])input('tariff-'+field).value=value;select('tariff-currency').value=v.currency;for(const kind of ['Energy','ElapsedTime','Flat']){const line=v.components.find(component=>component.kind===kind);input('tariff-use-'+kind).checked=!!line;input('tariff-rate-'+kind).value=line?.rate??'';}syncRates();};
 const observedTariff=(item:Revision)=>{
  if(!sourcesReady || item.availability?.state!=='Retired' || !tariffs.some(row=>row.revisionId===item.revisionId))return;
  tariffs=tariffs.map(row=>row.revisionId===item.revisionId?item:row);
  const option=Array.from(select('association-tariff').options).find(row=>row.value===item.revisionId);
  if(option){option.disabled=true;option.textContent=item.definition.name+' · '+item.revisionId+' · Retired';}
  describeBinding();
  associationBinding.refreshControls();
 };
 bindRevisionPanel(request,viewer,principal,onDenied,{prefix:'tariff',endpoint:'test-tariffs',initial:originalTariff,read:readTariff,fill:fillTariff,observed:observedTariff});
 if(!viewer)for(const kind of ['Energy','ElapsedTime','Flat'])input('tariff-use-'+kind).addEventListener('change',syncRates);
 let stations:any[]=[],tariffs:Revision[]=[],sourcesReady=false,sourceGeneration=0,associationBinding:EditorBinding;
 const preserveOptions=(control:HTMLSelectElement,items:Array<{value:string;label:string;disabled?:boolean}>,placeholder:string)=>{const previous=control.value;control.innerHTML=`<option value="">${placeholder}</option>`+items.map(item=>`<option value="${e(item.value)}" ${item.disabled?'disabled':''}>${e(item.label)}</option>`).join('');if(previous && !items.some(item=>item.value===previous))control.add(new Option('Retained exact selection · '+previous+' · Not in current choices',previous));control.value=previous;};
 const currentStation=()=>stations.find(item=>item.id===select('association-station').value);
 const currentTariff=()=>tariffs.find(item=>item.revisionId===select('association-tariff').value);
 const ready=()=>{
  const station=currentStation();
  return sourcesReady && !!station && String(station.revision)===input('association-station-revision').value &&
   currentTariff()?.availability.state==='Active';
 };
 const describeBinding=()=>{if(viewer)return;const row=currentStation();document.getElementById('association-binding')!.textContent=row?`Reviewed current station @${row.revision}; draft expects @${input('association-station-revision').value || 'not selected'}. Model ${row.modelRevisionId}; target ${row.targetRevisionId}. ${String(row.revision)===input('association-station-revision').value?'No revision substitution.':'The expected revision is retained. Explicitly adopt the reviewed current revision to change it.'}`:'Exact selection is retained, but no current station observation is loaded for it. No replacement is selected.';
  if(select('association-tariff').value && currentTariff()?.availability.state!=='Active'){
   document.getElementById('association-binding')!.textContent+=' Choose an active tariff from current results. The retained tariff is unavailable or retired.';
  }
  button('association-adopt-station').disabled=!sourcesReady || !row || String(row.revision)===input('association-station-revision').value;
 };
 const fillAssociation=(v:TestTariffAssociation)=>{for(const [field,value] of [['name',v.name],['description',v.description],['from',v.validFrom],['until',v.validUntil??''],['station-revision',String(v.expectedStationRevision)]])input('association-'+field).value=value;for(const [field,value] of [['station',v.stationId],['tariff',v.tariffRevisionId]]){const control=select('association-'+field);if(value && !Array.from(control.options).some(option=>option.value===value))control.add(new Option('Retained exact selection · '+value,value));control.value=value;}describeBinding();};
 const readAssociation=():TestTariffAssociation=>({format:'local-test-tariff-association@1',name:input('association-name').value,description:input('association-description').value,store:'StationTest',protocol:'OCPP 1.6J',stationId:select('association-station').value,expectedStationRevision:Number(input('association-station-revision').value),evseId:1,connectorId:1,tariffRevisionId:select('association-tariff').value,validFrom:input('association-from').value,validUntil:input('association-until').value || null});
 associationBinding=bindRevisionPanel(request,viewer,principal,onDenied,{prefix:'association',endpoint:'test-tariff-associations',initial:originalAssociation,read:readAssociation,fill:fillAssociation,ready,afterFill:describeBinding});
 if(viewer)return;
 const invalidateChoices=()=>{
  sourcesReady=false;
  stations=[];
  tariffs=[];
  preserveOptions(select('association-station'),[],'Choose a station explicitly');
  preserveOptions(select('association-tariff'),[],'Choose an exact tariff revision explicitly');
  describeBinding();
  associationBinding.refreshControls();
 };
 const loadChoices=async()=>{
  if(associationBinding.locked())return;const own=++sourceGeneration;invalidateChoices();const message=document.getElementById('association-choices-status')!;message.textContent='Refreshing scoped choices. Prior station/tariff observations are stale; exact draft references are retained.';message.setAttribute('data-stale','true');button('association-choices').disabled=true;
  const stationQuery=new URLSearchParams({source:'Simulated',q:input('association-station-q').value,limit:'200'});
  const tariffQuery=new URLSearchParams({store:'StationTest',q:input('association-tariff-q').value});
  const values=await Promise.allSettled([request(api+'/inventory/stations?'+stationQuery),request(api+'/test-tariffs?'+tariffQuery)]);
  if(values.some(value=>value.status==='rejected' && denied(value.reason)))return onDenied();
  if(own!==sourceGeneration || !message.isConnected)return;
  try{
   const [stationPage,tariffPage]=values;
   if(stationPage.status==='rejected')throw stationPage.reason;
   if(tariffPage.status==='rejected')throw tariffPage.reason;
   const sp=stationPage.value,tp=tariffPage.value;
   checkStationChoices(sp,stationQuery);
   checkPricePage(tp,'tariff',tariffQuery);
   stations=sp.items.filter((row:any)=>row.protocol==='OCPP 1.6J' && row.definitionState==='Available' && Number.isSafeInteger(row.revision) && row.revision>=1 && row.modelRevisionId && row.targetRevisionId);
   tariffs=tp.items;
   preserveOptions(select('association-station'),stations.map(row=>({value:row.id,label:row.identity+' · @'+row.revision+' · '+row.modelRevisionId+' / '+row.targetRevisionId})),'Choose a station explicitly');
   preserveOptions(select('association-tariff'),tariffs.map(row=>({value:row.revisionId,label:row.definition.name+' · '+row.revisionId+' · '+row.definition.currency+' · '+row.availability.state,disabled:row.availability.state!=='Active'})),'Choose an exact tariff revision explicitly');
   sourcesReady=true;
   message.removeAttribute('data-stale');
   announce(message,`${stations.length} eligible station choices; ${tp.returnedCount??tp.items.length} tariff revisions / ${tp.matchedCount??'Unknown'} matching. ${sp.nextCursor || tp.truncated?'Only this bounded newest page is offered; narrow the query.':''} No station, revision or tariff was selected automatically.`,document.activeElement===document.body);
   describeBinding();
  }
  catch(error){announce(message,errorText(error)+' Choices remain stale; counts Unknown for failed sources. Retry explicitly. Exact draft references were not replaced.');}
  finally{if(message.isConnected){button('association-choices').disabled=false;associationBinding.refreshControls();}}
 };
 button('association-choices').addEventListener('click',()=>void loadChoices());select('association-tariff').addEventListener('change',describeBinding);select('association-station').addEventListener('change',()=>{const row=stations.find(item=>item.id===select('association-station').value);input('association-station-revision').value=row?String(row.revision):'';describeBinding();associationBinding.changed();});button('association-adopt-station').addEventListener('click',()=>{const row=stations.find(item=>item.id===select('association-station').value);if(!sourcesReady || !row || associationBinding.locked())return;input('association-station-revision').value=String(row.revision);associationBinding.changed();describeBinding();});
 for(const name of ['association-station-q','association-tariff-q'])input(name).addEventListener('input',()=>{sourceGeneration++;invalidateChoices();button('association-choices').disabled=false;document.getElementById('association-choices-status')!.textContent='Unapplied choice filters. Load current choices before saving. Exact selected references are retained.';});
 void loadChoices();
}

export function sessionCostMarkup(sessionId:string,viewer:boolean):string{
 return `<section class="card" id="session-test-cost" data-session="${e(sessionId)}" style="overflow-wrap:anywhere"><h2>Retrospective test cost</h2><p>Simulated session attempt · ${e(sessionId)}. Select one exact association revision. This separate calculation does not replace original measurements, establish an agreed historical price or alter the run verdict.</p><form id="session-cost-form"><fieldset id="session-cost-fields"><legend class="sr-only">Explicit association selection</legend><div class="field"><label for="session-cost-association">Exact connector association revision</label><select id="session-cost-association"><option value="">No association selected · inspect Unknown</option></select></div><div class="actions"><button class="button" type="submit" id="session-cost-preview">Preview selected association</button>${viewer?'':'<button class="button primary" type="button" id="session-cost-save" disabled>Seal this Known estimate</button>'}</div></fieldset><button class="button" type="button" id="session-cost-refresh">Load / retry current associations and saved estimates</button>${status('session-cost-sources','Loading exact association choices and original saved estimates…')}${viewer?'':'<button class="button" type="button" id="session-cost-resolve" hidden>Resolve exact original estimate save</button>'}${status('session-cost-status')}${status('session-cost-storage')}<div id="session-cost-preview-result"></div><div id="session-cost-pending"></div></form><h3>Original sealed estimates</h3><p class="hint">These are immutable retrospective test calculations. Detail and JSON download recheck current evidence authority and retention. Download additionally requires an explicit export entitlement.</p><div id="session-cost-records"></div><section id="session-cost-original" aria-label="Original sealed session estimate"></section><a href="${base}/test-tariffs">Inspect tariff and connector revisions</a></section>`;
}
function observationMarkup(value:any):string{
 const basis=value.basis??{},reasons:Record<string,string>={
  NO_ASSOCIATION:'Select an exact connector association to calculate a test cost.',
  ASSOCIATION_INELIGIBLE:'The selected association does not match the currently eligible connector binding.',
  SOURCE_INCOMPLETE:'Required original session evidence is incomplete.',
  START_NOT_ACCEPTED:'The original start was not confirmed as accepted.',
  STOP_NOT_ACKNOWLEDGED:'A qualifying normal stop acknowledgment is unavailable.',
  AMBIGUOUS_CORRELATION:'The original request and response correlation is ambiguous.',
  LEGACY_PROVENANCE:'Required original model, target or connector provenance is unavailable.',
  ENERGY_UNAVAILABLE:'A qualifying exact whole-register energy delta is unavailable.',
  TIME_UNAVAILABLE:'A qualifying captured elapsed-time interval is unavailable.',
  PRECISION_UNSUPPORTED:'The source precision is outside this calculation profile.',
  VALIDITY_BOUNDARY:'The complete session basis does not fit one selected validity interval.',
  CALCULATION_LIMIT:'The calculation exceeds the reviewed exact-arithmetic bounds.'
 };
 const codes=Array.isArray(value.reasonCodes)?value.reasonCodes.map(String):[],known=value.state==='Known';
 const reasonMarkup=codes.length?`<ul>${codes.map((code:string)=>`<li>${e(reasons[code]??code.replace(/_/g,' ').toLowerCase())}<small>Code: ${e(code)}</small></li>`).join('')}</ul>`:known?'':'<p>The retained source or exact tariff selection is insufficient for a definitive total.</p>';
 const partial=known?'':value.components.filter((line:any)=>line.state==='Known').map((line:any)=>
  `<p>Partial component · ${e(line.kind)} · ${e(value.tariff?.definition.currency)} ${e(line.amount)}</p>`).join('');
 const result=known?`<p><strong>Known retrospective test estimate</strong></p>${breakdownMarkup(value.breakdown)}${reasonMarkup}`:`<div class="alert warn">${breakdownMarkup(null)}${reasonMarkup}${partial}</div>`;
 return `${result}<h4>Quantity and capture-time summary</h4><dl><div class="kv"><dt>Source / protocol</dt><dd>${e(value.source??basis.source??'Unknown')} · ${e(basis.protocol??'Unknown')}<small>${e(value.calculationKind??'RetrospectiveTest')}</small></dd></div><div class="kv"><dt>Qualified energy / elapsed time</dt><dd>${basis.energyWh===null || basis.energyWh===undefined?'Unknown':e(basis.energyWh)+' Wh'} · ${basis.elapsedMs===null || basis.elapsedMs===undefined?'Unknown':e(basis.elapsedMs)+' ms'}<small>Clock: ${e(basis.clock??'Unknown')}</small></dd></div><div class="kv"><dt>Original outbound captures</dt><dd>${e(basis.startedAt??'Unknown')} → ${e(basis.stoppedAt??'Unknown')}</dd></div><div class="kv"><dt>Exact association / tariff</dt><dd class="mono">${e(value.association?.revisionId??'Not selected / unavailable')}<small>${e(value.tariff?.revisionId??'Unavailable')}</small></dd></div></dl>${value.tariff?`<p>Tariff validity ${e(value.tariff.definition.validFrom)} → ${e(value.tariff.definition.validUntil??'No end date')} · ${e(value.tariff.definition.currency)}. Association validity ${e(value.association.definition.validFrom)} → ${e(value.association.definition.validUntil??'No end date')}.</p>`:''}<p class="hint">${basis.clock==='ElapsedCaptureTime'?'ElapsedCaptureTime uses the original qualifying outbound request captures. Chart ranges, payload simulation clocks and reply latency do not replace this basis. ':''}This is a retrospective test calculation, not a bill or a price agreed when the run started. A cost result does not change the original run verdict.</p><details><summary>Inspect retained quantity and capture-time basis</summary><p>${e(value.meaning??'Original retained evidence for this separate test calculation.')}</p><p class="mono">Evidence fingerprint: ${e(value.evidenceFingerprint??'Unavailable')}</p>${json(value.basis??null,'Original retained quantity and capture-time basis')}</details><details><summary>Inspect configured component states</summary>${json(value.components??null,'Known, Unknown or NotConfigured component observations')}</details><details><summary>Inspect exact cost observation JSON</summary>${json(value,'Exact retained-session test-cost observation')}</details>`;
}
type SessionAttempt={id:string;stationId:string};
type Estimate={id:string;sessionId:string;associationRevisionId:string;evidenceFingerprint:string;createdAt:string;createdBy:string;payloadState?:string};
const fingerprint=(value:unknown)=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
function checkEstimateList(page:any,sessionId:string):Estimate[]{
 if(page?.revision!=='local-session-cost-list@1'||page.source!=='Simulated'||page.sessionId!==sessionId||
    page.limit!==200||!Array.isArray(page.items)||page.items.length>200||page.returnedCount!==page.items.length||
    !Number.isSafeInteger(page.matchedCount)||page.matchedCount<page.returnedCount||
    page.truncated!==(page.matchedCount>page.returnedCount)||page.truncated&&page.returnedCount!==200||
    page.items.some((item:any)=>item?.revision!=='local-session-cost-estimate@1'||item.sessionId!==sessionId||
     typeof item.id!=='string'||!idPattern.test(item.id)||typeof item.associationRevisionId!=='string'||!idPattern.test(item.associationRevisionId)||!fingerprint(item.evidenceFingerprint)||
     !['Available','Unavailable'].includes(item.payloadState))||
    new Set(page.items.map((item:Estimate)=>item.id)).size!==page.items.length){
  throw new Error('The saved estimate list is incomplete or belongs to another attempt.');
 }
 return page.items;
}
function validateObservation(value:any,session:SessionAttempt,associationId:string|null,reviewed?:Revision){
 const basis=value?.basis,association=value?.association,tariff=value?.tariff;
 const invalid=()=>{throw new Error('The exact session cost observation could not be verified.');};
 if(value?.revision!=='local-session-cost-preview@1'||value.source!=='Simulated'||value.calculationKind!=='RetrospectiveTest'||
    value.sessionId!==session.id||basis?.sessionId!==session.id||basis.stationId!==session.stationId||!currentScope(basis.scope)||
    basis.source!=='Simulated'||basis.protocol!=='OCPP 1.6J'||!fingerprint(value.evidenceFingerprint)||
    !Array.isArray(value.reasonCodes)||!Array.isArray(value.components)||value.components.length!==3||
    !['Known','Unknown'].includes(value.state))invalid();
 if(associationId===null){
  if(association!==null||tariff!==null||value.state!=='Unknown'||!value.reasonCodes.includes('NO_ASSOCIATION'))invalid();
 }else{
  checkRevision(association,'association');checkRevision(tariff,'tariff');
  if(association.revisionId!==associationId||association.definition.stationId!==session.stationId||
     association.definition.tariffRevisionId!==tariff.revisionId||
     !fingerprint(association.fingerprint)||!fingerprint(tariff.fingerprint)||
     association.binding?.tariffFingerprint!==tariff.fingerprint||
     reviewed&&(association.fingerprint!==reviewed.fingerprint||tariff.revisionId!==reviewed.definition.tariffRevisionId))invalid();
 }
 if(value.state==='Unknown'){
  if(value.breakdown!==null||!value.reasonCodes.length||value.components.some((line:any)=>
   !['Known','Unknown','NotConfigured'].includes(line?.state)||line.state!=='Known'&&(line.amount!==null||line.amountMinor!==null)))invalid();
  return;
 }
 if(value.reasonCodes.length||association.currentHead!==true||association.availability.state!=='Active'||
    tariff.availability.state!=='Active'||basis.clock!=='ElapsedCaptureTime'||basis.wireIntegrity!=='Complete'||
    basis.originalBinding?.state!=='Known'||!fingerprint(basis.inventoryFingerprint))invalid();
 const definition=testTariffInput(tariff.definition);
 const exact=calculateTestCost({currency:definition.currency,components:definition.components,basisPoints:definition.tax.basisPoints,
  ...(basis.energyWh===null?{}:{energyWh:basis.energyWh}),...(basis.elapsedMs===null?{}:{elapsedMs:basis.elapsedMs})});
 const amount=value.breakdown;
 if(amount?.revision!==exact.revision||amount.currency!==exact.currency||amount.precision!==exact.precision||
    amount.total!==exact.total||amount.totalMinor!==exact.totalMinor||amount.taxMinor!==exact.taxMinor||
    amount.tax?.amount!==exact.tax.amount||amount.subtotal!==exact.subtotal||amount.subtotalMinor!==exact.subtotalMinor||
    !Array.isArray(amount.components)||amount.components.length!==exact.components.length||
    exact.components.some((expected,index)=>Object.entries(expected).some(([key,v])=>amount.components[index]?.[key]!==v)))invalid();
}
function verifiedRecord(record:any,session:SessionAttempt,expected:Pick<Estimate,'associationRevisionId'|'evidenceFingerprint'>,id?:string){
 if(record?.revision!=='local-session-cost-estimate@1'||typeof record.id!=='string'||!idPattern.test(record.id)||
    id&&record.id!==id||record.sessionId!==session.id||record.associationRevisionId!==expected.associationRevisionId||
    record.evidenceFingerprint!==expected.evidenceFingerprint||record.observation?.evidenceFingerprint!==expected.evidenceFingerprint||
    record.observation?.state!=='Known')throw new Error('The original sealed estimate could not be verified.');
 validateObservation(record.observation,session,expected.associationRevisionId);
}
function estimateRows(items:Estimate[]){
 if(!items.length)return '<p>No sealed estimate metadata returned for this retained attempt.</p>';
 const rows=items.map(item=>`<tr><td>${e(item.id)}<small>${e(item.createdAt)} · ${e(item.createdBy)}</small></td>
 <td>${e(item.associationRevisionId)}<small class="mono">${e(item.evidenceFingerprint)}</small></td><td>
 ${item.payloadState==='Available'?`<button class="button small" type="button" data-cost-detail="${e(item.id)}">Inspect original estimate</button>
 <button class="button small" type="button" data-cost-export="${e(item.id)}">Download entitled original JSON</button>`:'Original payload unavailable'}</td></tr>`).join('');
 return `<div class="table-scroll" role="region" tabindex="0" aria-label="Original sealed session estimates · Scrollable table">
 <table><caption class="sr-only">Original sealed session estimates</caption><thead><tr><th>Saved estimate / calculation time</th>
 <th>Exact association / basis fingerprint</th><th>Action</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function originalMarkup(record:any){
 return `<h4 tabindex="-1">Original sealed estimate ${e(record.id)}</h4><p>Original calculation time ${e(record.createdAt)} · Created by ${e(record.createdBy)}.</p>
 <p>Association ${e(record.associationRevisionId)} · Evidence fingerprint ${e(record.evidenceFingerprint)}</p>${observationMarkup(record.observation)}`;
}
export async function bindSessionCost(request:Request,session:SessionAttempt,viewer:boolean,principal:string):Promise<void>{
 const root=document.getElementById('session-test-cost');
 if(!root||root.dataset.session!==session.id)return;
 const form=document.getElementById('session-cost-form') as HTMLFormElement;
 const fields=document.getElementById('session-cost-fields') as HTMLFieldSetElement;
 const choice=select('session-cost-association'),message=document.getElementById('session-cost-status')!;
 const sourceStatus=document.getElementById('session-cost-sources')!,storageStatus=document.getElementById('session-cost-storage')!;
 const result=document.getElementById('session-cost-preview-result')!,records=document.getElementById('session-cost-records')!;
 const original=document.getElementById('session-cost-original')!,save=viewer?null:button('session-cost-save');
 const resolve=viewer?null:button('session-cost-resolve'),refresh=button('session-cost-refresh');
 const resource='session-history/'+encode(session.id)+'/cost-estimates',key=storageKey(principal,'session:'+session.id);
 const params=new URLSearchParams({store:'StationTest',stationId:session.stationId});
 let pending:Pending|null=null,busy=false,loading=false,detailGeneration=0,preview:any=null;
 let choices:Revision[]=[],estimates:Estimate[]=[],role='',hasAccess=false;
 const active=()=>root.isConnected&&!root.dataset.denied&&location.pathname===base+'/sessions/'+encode(session.id);
 const unavailable=()=>{
  if(!active())return;
  root.dataset.denied='true';
  root.innerHTML='<h2 tabindex="-1">Current session cost access is unavailable</h2><p>Reload this session after access is restored. An unresolved original request stays in its account’s tab storage.</p><a class="button" href="'+e(location.pathname+location.search)+'">Check current access</a>';
  root.querySelector('h2')!.focus();
 };
 const unsubscribe=onCurrentAuthUnavailable(unavailable);
 window.addEventListener('pagehide',unsubscribe,{once:true});
 async function checkAccess(){
  const [account,environment]=await Promise.all([request('/api/auth/session'),request(api)]);
  if(!active())return;
  if(!principal||account?.identity!==principal||!currentScope(environment)||
     !(viewer?environment.role==='Viewer':['Operator','Administrator'].includes(environment.role))||
     role&&environment.role!==role){
   unavailable();return;
  }
  role=environment.role;hasAccess=true;
 }
 const available=()=>choices.find(row=>row.revisionId===choice.value&&row.availability.state==='Active'&&row.currentHead===true);
 const controls=()=>{
  if(!active())return;
  form.setAttribute('aria-busy',String(busy||loading));
  fields.disabled=busy||!!pending;
  refresh.disabled=loading||busy;
  choice.disabled=loading;
  button('session-cost-preview').disabled=loading||!hasAccess||!!choice.value&&!available();
  if(save)save.disabled=busy||loading||!!pending||!hasAccess||preview?.state!=='Known'||preview.association.revisionId!==choice.value||!available();
  if(resolve){resolve.hidden=!pending;resolve.disabled=busy||loading||!hasAccess;}
  document.getElementById('session-cost-pending')!.innerHTML=pending?
   `<details><summary>Retained exact original estimate save</summary><p>${e(pending.resource)}</p>${json(JSON.parse(pending.body),'Original estimate save request')}</details>`:'';
 };
 const persist=()=>{
  const ok=retain(key,{format:'local-session-test-cost-tab@1',sessionId:session.id,associationRevisionId:choice.value,pending});
  storageStatus.textContent=ok?'Selection and original save request retained in this principal/session tab.':'Scoped tab storage unavailable. A new estimate will not be dispatched until its exact original request can be retained.';
  return ok;
 };
 const retained=restore(key);
 if(retained?.format==='local-session-test-cost-tab@1'&&retained.sessionId===session.id){
  const id=retained.associationRevisionId;
  if(typeof id==='string'&&idPattern.test(id)){
   choice.add(new Option('Retained exact selection · '+id,id));choice.value=id;
  }
  const original=retained.pending;
  if(original?.resource===resource&&original.action==='save'&&typeof original.body==='string'&&original.body.length<1024&&
     typeof original.key==='string'&&/^[a-f0-9-]{36}$/.test(original.key)){
   try{
    const input=estimateSelection(JSON.parse(original.body),true);
    if(input.associationRevisionId===choice.value)pending=original;
   }catch{/* A corrupt record cannot authorize replay. */}
  }
  if(pending)announce(message,viewer?'Unresolved original save retained. Viewer access cannot resolve it.':'Unresolved original estimate save restored. Resolve that exact body, resource and key before another calculation.',false);
 }
 const clearPreview=()=>{preview=null;result.replaceChildren();};
 choice.addEventListener('change',()=>{
  clearPreview();
  message.textContent='Association selection changed. Preview this exact selection before saving.';
  controls();persist();
 });
 async function load(keepOriginal=false){
  if(!active()||busy||loading)return;
  loading=true;hasAccess=false;detailGeneration++;
  clearPreview();choices=[];estimates=[];records.replaceChildren();
  if(!keepOriginal)original.replaceChildren();
  controls();
  sourceStatus.textContent='Refreshing association choices and saved metadata…';
  try{
   await checkAccess();if(!active())return;
   const [associations,history]=await Promise.allSettled([
    request(api+'/test-tariff-associations?'+params),request(api+'/'+resource)
   ]);
   if(!active())return;
   if([associations,history].some(response=>response.status==='rejected'&&
      (denied(response.reason)||[404,410].includes(response.reason?.status)))){unavailable();return;}
   const warnings:string[]=[];
   const current=choice.value;
   try{
    if(associations.status!=='fulfilled')throw new Error();
    const page=associations.value;
    checkPricePage(page,'association',params);
    if(page.items.some((row:Revision)=>row.definition.stationId!==session.stationId||
       !fingerprint(row.fingerprint)||!idPattern.test(row.definition.tariffRevisionId)))throw new Error();
    choices=page.items;
    warnings.push(`${page.returnedCount} association revision(s) / ${page.matchedCount} matching${page.truncated?' · Newest 200 only':''}. No automatic selection.`);
   }catch{warnings.push('Association choices unavailable. Count Unknown.');}
   choice.innerHTML='<option value="">No association selected · inspect Unknown</option>'+choices.map(row=>
    `<option value="${e(row.revisionId)}" ${row.availability.state!=='Active'||row.currentHead!==true?'disabled':''}>${e(row.definition.name)} · ${e(row.revisionId)} · ${e(row.availability.state)}${row.currentHead!==true?' · Historical':''} · Tariff ${e(row.definition.tariffRevisionId)}</option>`).join('');
   if(current&&!choices.some(row=>row.revisionId===current))choice.add(new Option('Retained exact selection · '+current+' · Not in current choices',current));
   choice.value=current;
   if(current&&!available())warnings.push('The selected revision is unavailable or retired. Choose an active association before calculating.');
   try{
    if(history.status!=='fulfilled')throw new Error();
    estimates=checkEstimateList(history.value,session.id);
    records.innerHTML=estimateRows(estimates);
    warnings.push(`${estimates.length} saved estimate(s) returned${history.value.truncated?' · Newest 200 only':''}.`);
   }catch{warnings.push('Saved estimate metadata unavailable. Count Unknown.');}
   sourceStatus.textContent=warnings.join(' ')+' Use Load / retry to refresh failed observations.';
  }catch(error){
   if(!active())return;
   if(denied(error)){unavailable();return;}
   sourceStatus.textContent='Session cost access could not be verified. Use Load / retry.';
  }finally{
   loading=false;controls();
   if(active()&&!keepOriginal&&document.activeElement===document.body)sourceStatus.focus();
  }
 }
 async function previewCost(){
  if(!active()||busy||loading||pending||!hasAccess)return;
  const selected=choice.value||null,reviewed=available();
  if(selected&&!reviewed)return;
  busy=true;clearPreview();controls();
  message.textContent='Reading the full retained attempt and exact association. Measurement chart range is not used.';
  try{
   await checkAccess();if(!active())return;
   const value=await post(request,'session-history/'+encode(session.id)+'/cost-preview',JSON.stringify({associationRevisionId:selected}));
   if(!active()||(choice.value||null)!==selected)return;
   validateObservation(value,session,selected,reviewed);
   result.innerHTML=observationMarkup(value);
   preview=value;
   announce(message,value.state==='Known'?'Known retrospective test preview loaded. Sealing it is a separate explicit action.':'Unknown preview loaded. Definitive amounts remain null. Inspect the reasons and original basis.');
  }catch(error:any){
   if(!active())return;
   if(denied(error)||[404,410].includes(error?.status)){unavailable();return;}
   announce(message,errorText(error)+' No current total is available. Retry the exact selection.');
  }finally{busy=false;controls();}
 }
 async function saveEstimate(){
  if(!active()||viewer||busy||loading||!hasAccess)return;
  const resolving=!!pending;
  if(!pending){
   if(preview?.state!=='Known'||preview.association.revisionId!==choice.value||!available())return;
   pending={resource,body:JSON.stringify({associationRevisionId:choice.value,expectedEvidenceFingerprint:preview.evidenceFingerprint}),key:crypto.randomUUID(),action:'save'};
  }
  if(!persist()){
   if(!resolving)pending=null;
   controls();announce(message,'Restore tab storage before retrying. No request was sent.');return;
  }
  const mutation=pending;
  detailGeneration++;busy=true;controls();
  announce(message,resolving?'Resolving the retained original estimate save…':'Sealing the reviewed Known observation…');
  let dispatched=false;
  try{
   await checkAccess();if(!active())return;
   dispatched=true;
   const saved=await post(request,mutation.resource,mutation.body,mutation.key);
   if(!active())return;
   const input=JSON.parse(mutation.body);
   verifiedRecord(saved,session,{associationRevisionId:input.associationRevisionId,evidenceFingerprint:input.expectedEvidenceFingerprint});
   if(saved.createdBy!==principal)throw new Error('The original estimate owner could not be verified.');
   pending=null;clearPreview();persist();
   original.innerHTML=originalMarkup(saved);
   announce(message,'Original immutable estimate saved. The displayed record is the sealed observation.');
   busy=false;void load(true);
  }catch(error:any){
   if(!active())return;
   if(denied(error)||[404,410].includes(error?.status)){unavailable();return;}
   if(!resolving&&(!dispatched||!unknownOutcome(error))){
    pending=null;clearPreview();persist();
    announce(message,errorText(error)+' Review a fresh preview before a new save.');
   }else announce(message,'Save outcome unconfirmed. Resolve the retained original request without changing its key or selection.');
  }finally{busy=false;controls();}
 }
 async function inspectOriginal(id:string,exporting:boolean){
  const expected=estimates.find(item=>item.id===id&&item.payloadState==='Available');
  if(!active()||!expected||loading||busy)return;
  const own=++detailGeneration;
  original.replaceChildren();
  message.textContent=exporting?'Rechecking export entitlement and original evidence retention…':'Reading the exact original sealed estimate…';
  try{
   await checkAccess();if(own!==detailGeneration||!active())return;
   const record=await request(api+'/session-cost-estimates/'+encode(id)+(exporting?'/export':''));
   if(own!==detailGeneration||!active())return;
   verifiedRecord(record,session,expected,id);
   if(record.createdAt!==expected.createdAt||record.createdBy!==expected.createdBy)throw new Error('The original estimate metadata changed.');
   original.innerHTML=originalMarkup(record);
   if(exporting){
    const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)+'\n'],{type:'application/json'}));
    try{
     const anchor=document.createElement('a');anchor.href=url;anchor.download='session-test-estimate-'+id+'.json';anchor.click();
    }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
    announce(message,'Entitled original sealed-estimate JSON download requested.');
   }else{
    announce(message,'Original sealed estimate loaded. Current evidence authority and retention were rechecked.',false);
    original.querySelector<HTMLElement>('h4')!.focus();
   }
  }catch(error:any){
   if(own!==detailGeneration||!active())return;
   if(error?.status===403&&exporting)announce(message,'Current export entitlement is unavailable. No download was requested.');
   else if(denied(error)||[404,410].includes(error?.status))unavailable();
   else announce(message,'The original estimate could not be verified. No current amount is displayed. Retry that exact record.');
  }
 }
 form.addEventListener('submit',event=>{event.preventDefault();void previewCost();});
 refresh.addEventListener('click',()=>void load());
 save?.addEventListener('click',()=>void saveEstimate());
 resolve?.addEventListener('click',()=>void saveEstimate());
 records.addEventListener('click',event=>{
  const target=(event.target as Element).closest<HTMLButtonElement>('button');
  if(target?.dataset.costDetail)void inspectOriginal(target.dataset.costDetail,false);
  if(target?.dataset.costExport)void inspectOriginal(target.dataset.costExport,true);
 });
 controls();persist();await load();
}
