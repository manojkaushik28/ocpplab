import {ENERGY_BOUNDS,ENERGY_PLAN_REVISION,EnergyPlanError,parseEnergyPlan,simulateEnergyPlan,type EnergyPlan,type EnergySimulationResult} from '../../packages/contracts/energy_simulation.js';
export type EnergyPlanningAccess='Planner'|'ReadOnly'|'Denied'|'Unavailable'|'Stale';
export type EnergySimulationContext=Readonly<{scopeKey:string;access:EnergyPlanningAccess;snapshotAt:string;site:Readonly<{id:string;revision:number;label:string}>|null;connectors:readonly Readonly<{id:string;label:string;limitW:number}>[];initialPlan?:unknown}>;
export type EnergySimulationController={readPlan():EnergyPlan;simulate():EnergySimulationResult;setContext(context:EnergySimulationContext):void;dispose():void};
let serial=0;
const escape=(v:unknown)=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
function contextCopy(raw:EnergySimulationContext):EnergySimulationContext{
 const bad=()=>{throw new EnergyPlanError('INPUT_INVALID','context');};
 if(!raw||typeof raw.scopeKey!=='string'||raw.scopeKey.length>256||!raw.scopeKey||!['Planner','ReadOnly','Denied','Unavailable','Stale'].includes(raw.access)||typeof raw.snapshotAt!=='string'||!Number.isFinite(Date.parse(raw.snapshotAt))||new Date(raw.snapshotAt).toISOString()!==raw.snapshotAt)bad();
 if(!Array.isArray(raw.connectors)||raw.connectors.length>ENERGY_BOUNDS.connectors)throw new EnergyPlanError('INPUT_BOUND','context.connectors');
 const validId=(id:unknown)=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(id)&&!id.endsWith('\n');
 if(raw.site&&(!validId(raw.site.id)||!Number.isSafeInteger(raw.site.revision)||raw.site.revision<1||typeof raw.site.label!=='string'||raw.site.label.length>160))bad();
 const connectors=raw.connectors.map(c=>{if(!c||!validId(c.id)||typeof c.label!=='string'||c.label.length>160||!Number.isSafeInteger(c.limitW)||c.limitW<1||c.limitW>ENERGY_BOUNDS.powerW)bad();return Object.freeze({id:c.id,label:c.label,limitW:c.limitW});});
 if(new Set(connectors.map(c=>c.id)).size!==connectors.length)bad();
 return Object.freeze({scopeKey:raw.scopeKey,access:raw.access,snapshotAt:raw.snapshotAt,site:raw.site?Object.freeze({id:raw.site.id,revision:raw.site.revision,label:raw.site.label}):null,connectors:Object.freeze(connectors),...(raw.initialPlan===undefined?{}:{initialPlan:parseEnergyPlan(raw.initialPlan)})});
}
function integer(value:string,field:string):number{if(!/^(?:0|[1-9][0-9]*)$/.test(value)||value.endsWith('\n'))throw new EnergyPlanError('UNIT_RANGE',field);return Number(value);}
function curve(value:string,field:string){const chunks=value.split(',');if(!value.trim()||chunks.length>ENERGY_BOUNDS.curveSegments)throw new EnergyPlanError('CURVE_INVALID',field);return chunks.map(part=>{const m=/^\s*([0-9]+):([0-9]+)\s*$/.exec(part);if(!m)throw new EnergyPlanError('CURVE_INVALID',field);return{fromBasisPoints:Number(m[1]),limitW:Number(m[2])};});}
function boundPlan(plan:EnergyPlan,context:EnergySimulationContext){
 if(!context.site||!context.connectors.length||!['Planner','ReadOnly'].includes(context.access))throw new EnergyPlanError('REFERENCE_INVALID','context');
 const allowed=new Map(context.connectors.map(c=>[c.id,c.limitW]));
 for(const c of plan.connectors)if(!allowed.has(c.id)||c.limitW>allowed.get(c.id)!)throw new EnergyPlanError('REFERENCE_INVALID','connectors');
 return plan;
}
/** Offline DOM component. No request callback, fetch, socket, timer or dispatch API. */
export function mountEnergySimulation(root:HTMLElement,initial:EnergySimulationContext):EnergySimulationController{
 const prefix='energy-'+(++serial);let context=contextCopy(initial),disposed=false,last:EnergySimulationResult|null=null,loaded:EnergyPlan|null=null,planningConnectors=context.connectors;
 const find=<T extends Element>(name:string)=>root.querySelector<T>('[data-energy="'+name+'"]')!;
 const eligible=()=>context.site!==null&&context.connectors.length>0&&['Planner','ReadOnly'].includes(context.access);
 const requireLive=()=>{if(disposed||!eligible())throw new EnergyPlanError('REFERENCE_INVALID','context');};
 const message=(text:string,error=false)=>{const e=find<HTMLElement>('status');e.textContent=text;e.setAttribute('role',error?'alert':'status');};
 const clearResult=()=>{last=null;find<HTMLElement>('result').replaceChildren();};
 function addVehicle(value?:EnergyPlan['vehicles'][number]){
  if(context.access!=='Planner'||!eligible())return;
  const body=find<HTMLTableSectionElement>('vehicles');if(body.children.length>=ENERGY_BOUNDS.vehicles){message('At most '+ENERGY_BOUNDS.vehicles+' virtual EVs fit this local plan.',true);return;}
  const index=body.children.length+1,used=new Set(Array.from(body.querySelectorAll<HTMLInputElement>('[data-ev="id"]')).map(v=>v.value));let fresh=1;while(used.has('EV-'+fresh))fresh++;const row=document.createElement('tr');row.dataset.ev='true';
  const cell=(name:string,label:string,v:string)=>`<td><input aria-label="EV row ${index}: ${label}" data-ev="${name}" value="${escape(v)}" ${name==='id'?'maxlength="64"':'inputmode="numeric" maxlength="10"'} required></td>`;
  row.innerHTML=cell('id','identifier',value?.id||'EV-'+fresh)+`<td><select aria-label="EV row ${index}: connector" data-ev="connectorId">${planningConnectors.map(c=>`<option value="${escape(c.id)}"${value?.connectorId===c.id?' selected':''}>${escape(c.label)} (${c.limitW} W)</option>`).join('')}</select></td>`+
   cell('arrivalSeconds','base arrival seconds',value===undefined?'':String(value.arrivalSeconds))+cell('arrivalSpreadSeconds','arrival spread seconds',value===undefined?'':String(value.arrivalSpreadSeconds))+cell('departureSeconds','departure seconds',value===undefined?'':String(value.departureSeconds))+cell('capacityWh','battery capacity Wh',value===undefined?'':String(value.capacityWh))+cell('initialWh','initial energy Wh',value===undefined?'':String(value.initialWh))+cell('targetWh','target energy Wh',value===undefined?'':String(value.targetWh))+cell('maxPowerW','EV power limit W',value===undefined?'':String(value.maxPowerW))+`<td><input aria-label="EV row ${index}: curve SOC basis points colon watts" data-ev="curve" value="${escape(value?.curve.map(c=>c.fromBasisPoints+':'+c.limitW).join(',')||'')}" placeholder="0:7000,8000:3000" maxlength="160" required></td><td><button type="button" class="button small" data-remove>Remove EV ${index}</button></td>`;
  row.querySelector<HTMLButtonElement>('[data-remove]')!.addEventListener('click',()=>{row.remove();clearResult();message('EV removed from this page-only plan.');(find<HTMLElement>('vehicles').querySelector<HTMLInputElement>('input')||find<HTMLButtonElement>('add')).focus();});body.append(row);if(value===undefined)row.querySelector<HTMLInputElement>('[data-ev="id"]')!.focus();
 }
 function fill(plan:EnergyPlan){
  loaded=boundPlan(plan,context);planningConnectors=plan.connectors.map(c=>({...c,label:context.connectors.find(v=>v.id===c.id)!.label}));for(const key of ['seed','durationSeconds','stepSeconds','siteLimitW']as const)find<HTMLInputElement>(key).value=String(plan[key]);
  find<HTMLElement>('vehicles').replaceChildren();for(const e of plan.vehicles)addVehicle(e);
  // Read-only plans are text, with no editable reconstruction or hidden mutation.
  if(context.access==='ReadOnly')find<HTMLElement>('readonly').textContent=JSON.stringify(plan,null,2);
  clearResult();
 }
 function readPlan():EnergyPlan{
  requireLive();if(context.access==='ReadOnly'){if(!loaded)throw new EnergyPlanError('INPUT_INVALID','plan');return loaded;}
  const vehicles=Array.from(find<HTMLElement>('vehicles').querySelectorAll<HTMLElement>('[data-ev="true"]')).map((row,n)=>{
   const value=(name:string)=>(row.querySelector('[data-ev="'+name+'"]')as HTMLInputElement|HTMLSelectElement).value;
   const numbers:Record<string,number>={};for(const name of ['arrivalSeconds','arrivalSpreadSeconds','departureSeconds','capacityWh','initialWh','targetWh','maxPowerW'])numbers[name]=integer(value(name),'vehicles['+n+'].'+name);
   return{id:value('id'),connectorId:value('connectorId'),...numbers,curve:curve(value('curve'),'vehicles['+n+'].curve')};
  });
  const values:Record<string,number>={};for(const name of ['seed','durationSeconds','stepSeconds','siteLimitW'])values[name]=integer(find<HTMLInputElement>(name).value,name);
  return boundPlan(parseEnergyPlan({format:ENERGY_PLAN_REVISION,flow:'ChargeOnly',...values,connectors:planningConnectors.map(c=>({id:c.id,limitW:c.limitW})),vehicles}),context);
 }
 function showInterval(index:number){
  if(!last||!last.intervals.length)return;const sample=last.intervals[index],e=find<HTMLElement>('sample');
  find<HTMLInputElement>('cursor').value=String(index);find<HTMLElement>('position').textContent=`Interval ${index+1} of ${last.intervals.length}: [${sample.startSeconds}, ${sample.endSeconds}) logical seconds.`;
  e.innerHTML=`<p>Requested ${sample.requestedW} W · allocated ${sample.allocatedW} W · simulated delivery ${sample.deliveredWs} watt-seconds. Not measured power.</p><div class="table-scroll"><table><caption>Virtual EV state for selected logical interval</caption><thead><tr>${['EV','Start state','Requested W','Allocated W','Delivered Ws','End battery Ws','End SOC (0.01% truncated)'].map(v=>'<th scope="col">'+v+'</th>').join('')}</tr></thead><tbody>${sample.vehicles.map(v=>`<tr><th scope="row">${escape(v.id)}</th><td>${v.phase}</td><td>${v.requestedW}</td><td>${v.allocatedW}</td><td>${v.deliveredWs}</td><td>${v.endEnergyWs}</td><td>${(v.endSoCBasisPoints/100).toFixed(2)}%</td></tr>`).join('')}</tbody></table></div>`;
 }
 function render(result:EnergySimulationResult){
  last=result;const e=find<HTMLElement>('result');
  if(result.status==='Empty'){e.innerHTML='<h3>Empty plan</h3><p>No EVs were simulated. Add explicit arrivals; an empty plan is not a successful charging session.</p>';return;}
  const peak=Math.max(result.siteLimitW,...result.intervals.map(v=>v.requestedW)),width=600,height=140;
  const points=(kind:'allocatedW'|'requestedW')=>result.intervals.flatMap(v=>[`${(v.startSeconds/result.durationSeconds*width).toFixed(2)},${(height-v[kind]/peak*height).toFixed(2)}`,`${(v.endSeconds/result.durationSeconds*width).toFixed(2)},${(height-v[kind]/peak*height).toFixed(2)}`]).join(' ');
  e.innerHTML=`<h3>Offline simulation result</h3><p>${result.totalDeliveredWs} watt-seconds delivered in the model (${(result.totalDeliveredWs/3600).toFixed(3)} Wh, display rounded). Unmet target energy: ${result.unmetWs} watt-seconds. No power was measured.</p><svg viewBox="0 0 ${width} ${height}" width="100%" height="160" role="img" aria-labelledby="${prefix}-chart-title"><title id="${prefix}-chart-title">Logical requested and allocated power; values available in the interval table below</title><polyline points="${points('requestedW')}" fill="none" stroke="currentColor" stroke-dasharray="4 4"/><polyline points="${points('allocatedW')}" fill="none" stroke="currentColor" stroke-width="2"/></svg><p class="muted">Dashed: requested W. Solid: allocated W. Charge-only ideal battery model; no losses or real charger behavior. Boundary-limited intervals may leave power unused; no sub-second redistribution.</p><label for="${prefix}-cursor">Select logical interval</label><input id="${prefix}-cursor" data-energy="cursor" type="range" min="0" max="${result.intervals.length-1}" value="0"><div class="actions"><button class="button" type="button" data-energy="previous">Previous interval</button><button class="button" type="button" data-energy="next">Next interval</button></div><p data-energy="position" aria-live="polite"></p><section data-energy="sample"></section><div class="table-scroll"><table><caption>Virtual EV target outcomes</caption><thead><tr><th scope="col">EV</th><th scope="col">Seeded arrival s</th><th scope="col">Departure s</th><th scope="col">Delivered Ws</th><th scope="col">Unmet Ws</th><th scope="col">Target outcome</th></tr></thead><tbody>${result.vehicles.map(v=>`<tr><th scope="row">${escape(v.id)}</th><td>${v.arrivalSeconds}</td><td>${v.departureSeconds}</td><td>${v.deliveredWs}</td><td>${v.unmetWs}</td><td>${v.targetMet?'Target met in model':'Target unmet in model'}</td></tr>`).join('')}</tbody></table></div>`;
  find<HTMLInputElement>('cursor').addEventListener('input',event=>showInterval(Number((event.currentTarget as HTMLInputElement).value)));
  for(const [name,direction]of [['previous',-1],['next',1]]as const)find<HTMLButtonElement>(name).addEventListener('click',()=>{const next=Math.max(0,Math.min(result.intervals.length-1,Number(find<HTMLInputElement>('cursor').value)+direction));showInterval(next);});
  showInterval(0);
 }
 function simulate(){const plan=readPlan(),result=simulateEnergyPlan(plan);render(result);message(result.status==='Empty'?'Empty local plan.':'Logical simulation complete. No charger was contacted.');return result;}
 function error(error:unknown){message(error instanceof EnergyPlanError?error.message+' Field: '+error.field:'The local plan is unavailable.',true);const status=find<HTMLElement>('status');status.tabIndex=-1;status.focus();}
 function setup(){
  planningConnectors=context.connectors;root.innerHTML=`<section class="card"><h2>Virtual EV energy plan</h2><p>Offline logical simulation · not measured power · no protocol commands or network activation. Saved virtual stations may be offline.</p><p data-energy="binding"></p><p data-energy="status" role="status" aria-live="polite"></p><form data-energy="form"><div class="grid2">${[['siteLimitW','Site limit (W)'],['seed','Reproducible unsigned seed'],['durationSeconds','Logical duration (seconds, up to 86400)'],['stepSeconds','Maximum logical step (seconds)']].map(([key,label])=>`<div class="field"><label for="${prefix}-${key}">${label}</label><input id="${prefix}-${key}" data-energy="${key}" inputmode="numeric" maxlength="10" required></div>`).join('')}</div><p>Limits bound this model only; logical duration does not change the actual five-minute run budget. At most ${ENERGY_BOUNDS.vehicles} EVs / ${ENERGY_BOUNDS.connectors} selected connectors / ${ENERGY_BOUNDS.intervals} intervals. No truncation.</p><div class="table-scroll"><table><caption>Explicit page-only EV arrivals and charging curves</caption><thead><tr>${['EV ID','Connector','Arrival s','Spread s','Departure s','Capacity Wh','Initial Wh','Target Wh','EV max W','Curve: SOC basis points:W','Remove'].map(v=>'<th scope="col">'+v+'</th>').join('')}</tr></thead><tbody data-energy="vehicles"></tbody></table></div><p>Curve thresholds start at0;10000 basis points means100%. Exact watt-second boundaries are required. Example syntax:0:7000,8000:3000. Values are user inputs, not default charger capabilities.</p><div class="actions"><button type="button" class="button" data-energy="add">Add virtual EV</button><button type="submit" class="button primary">Simulate locally</button></div></form><pre data-energy="readonly" tabindex="0" aria-label="Read-only original energy plan" hidden></pre><section data-energy="result" aria-label="Logical simulation timeline"></section></section>`;
  find<HTMLElement>('binding').textContent=context.site?`${context.site.label} · revision ${context.site.revision} · snapshot ${context.snapshotAt}. Refresh the snapshot through the surrounding site panel.`:`No site selected · snapshot ${context.snapshotAt}.`;
  find<HTMLButtonElement>('add').addEventListener('click',()=>addVehicle());
  find<HTMLFormElement>('form').addEventListener('submit',event=>{event.preventDefault();try{simulate();}catch(e){error(e);}});
  find<HTMLFormElement>('form').addEventListener('input',()=>{clearResult();message('Inputs changed. Simulate again to calculate this plan.');});
  if(context.access!=='Planner'||!eligible())for(const c of Array.from(find<HTMLElement>('form').querySelectorAll<HTMLInputElement|HTMLButtonElement|HTMLSelectElement>('input,button,select')))c.disabled=true;
  if(context.access==='ReadOnly'){find<HTMLElement>('form').hidden=true;find<HTMLElement>('readonly').hidden=false;}
  if(!eligible()){message(context.access==='Denied'?'This scoped snapshot is denied.':context.access==='Stale'?'This snapshot is stale. Refresh it in the outer panel.':'Select a site and saved virtual connectors before planning.',true);return;}
  if(context.initialPlan!==undefined){try{fill(parseEnergyPlan(context.initialPlan));if(context.access==='ReadOnly')simulate();}catch(e){error(e);}}
  else message(context.access==='ReadOnly'?'No original plan was supplied for this read-only view.':'Enter explicit limits and EV arrivals. The page does not save or dispatch this plan.');
 }
 setup();return{readPlan,simulate,setContext(next){if(disposed)throw new EnergyPlanError('REFERENCE_INVALID','context');context=contextCopy(next);loaded=null;last=null;setup();},dispose(){if(disposed)return;disposed=true;loaded=null;last=null;root.replaceChildren();}};
}
