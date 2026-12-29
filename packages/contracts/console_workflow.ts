import {transactionStates} from './session_states.js';

// Original browser workflow policy. Route context never confers authorization.
const id=/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/;
const cases=/^[A-Za-z][A-Za-z0-9_-]{0,31}$/;
const screens=new Set(['overview','stations','suites','runs','traces','playground','health','settings','team','developer-access','models','test-authorizations','test-tariffs','sites','sessions','analytics','schedules','webhooks','assistant','ocpp201','device-journal','device-commands','trace-replay']);
const sessionKeys=new Set(['stationId','runId','runState','transactionState','from','to','limit']);
const fleetKeys=new Set(['source','q','connection','modelRevisionId','targetRevisionId','siteId','tag','sort','limit']);
const siteKeys=new Set(['source','q','countryCode','operatorLabel','hasCoordinates','favoritesOnly','connection','includeArchived','sort','limit']);
const traceKeys=new Set(['action','runId','stationId','messageId','epoch','direction','from','to','schemaValid','limit','cursor','live','mode']);
function queryAllowed(search:URLSearchParams,allowed:Set<string>):boolean{
 const seen=new Set<string>();for(const [key,value]of search){if(!allowed.has(key) || seen.has(key) || value.length>4096 || /[\x00-\x1f\x7f]/.test(value))return false;seen.add(key);}return true;
}
function traceQueryAllowed(search:URLSearchParams):boolean{
 const mode=search.get('mode');
 return queryAllowed(search,traceKeys) && (mode===null || mode==='paused' || mode==='live');
}
function sessionQueryAllowed(params:URLSearchParams):boolean{
 if(!queryAllowed(params,sessionKeys))return false;
 const state=params.get('transactionState');
 const runState=params.get('runState');
 const limit=params.get('limit');
 return (state===null || transactionStates.includes(state)) &&
  (runState===null || ['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped'].includes(runState)) &&
  (limit===null || /^(?:[1-9]|[1-9][0-9]|1[0-9]{2}|200)$/.test(limit));
}
function inventoryQueryAllowed(params:URLSearchParams,sites:boolean):boolean{
 if(!queryAllowed(params,sites?siteKeys:fleetKeys))return false;
 const source=params.get('source'),sort=params.get('sort'),limit=params.get('limit');
 const sources=sites?['Simulated','Managed','All']:['Simulated','Physical','Proxy','All'];
 const sorts=sites?['created-asc','created-desc','name-asc','name-desc']:['created-asc','created-desc','identity-asc','identity-desc'];
 if(source!==null&&!sources.includes(source) || sort!==null&&!sorts.includes(sort))return false;
 if(limit!==null&&!/^(?:[1-9]|[1-9][0-9]|1[0-9]{2}|200)$/.test(limit))return false;
 const connection=params.get('connection');
 if(connection && !['NeverConnected','Connected','Connecting','BootPending','BootRejected','Ready','Disconnected','Unknown'].includes(connection))return false;
 const lengths=sites?{q:120,operatorLabel:120}:{q:64,modelRevisionId:128,targetRevisionId:128,siteId:128,tag:32};
 if(Object.entries(lengths).some(([key,max])=>(params.get(key)?.length??0)>max))return false;
 if(!sites)return true;
 const country=params.get('countryCode');
 if(country && !/^(?:[A-Za-z]{2}|unknown)$/i.test(country))return false;
 for(const key of ['hasCoordinates','favoritesOnly','includeArchived']){
  const value=params.get(key);
  if(value!==null && value!=='true' && value!=='false' && !(key==='hasCoordinates' && !value))return false;
 }
 return true;
}
export function safeConsoleReturn(value:unknown):string{
 if(typeof value!=='string' || value.length>8192 || !value.startsWith('/') || value.startsWith('//') || /[\\\x00-\x20\x7f]/.test(value))return '/platform';
 let url:URL;try{url=new URL(value,'https://local.invalid');}catch{return '/platform';}
 if(url.origin!=='https://local.invalid')return '/platform';
 if(url.pathname==='/developer/authorize')return (!url.hash||url.hash==='#main-content')&&Array.from(url.searchParams.keys()).length===1&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(url.searchParams.get('request')||'')?url.pathname+url.search+url.hash:'/platform';
 if(['/platform','/onboarding','/invite','/account'].includes(url.pathname))return !url.search && !url.hash?url.pathname:'/platform';
 const session=/^(\/w\/[A-Za-z0-9-]+\/e\/[A-Za-z0-9-]+\/sessions)(?:\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.[1-9][0-9]{0,18})?$/.exec(url.pathname);
 if(session){
  if(url.hash && url.hash!=='#main-content')return '/platform';
  if(url.pathname===session[1]){
   return sessionQueryAllowed(url.searchParams)?url.pathname+url.search+url.hash:'/platform';
  }
  if(!queryAllowed(url.searchParams,new Set(['from','to','sessionReturn'])))return '/platform';
  const back=url.searchParams.get('sessionReturn');
  if(back!==null){
   const sameList=back===session[1] || back.startsWith(session[1]+'?');
   if(!sameList || back.includes('#') || safeConsoleReturn(back)!==back)return '/platform';
  }
  return url.pathname+url.search+url.hash;
 }
 const match=/^\/w\/[A-Za-z0-9-]+\/e\/[A-Za-z0-9-]+\/([a-z][a-z0-9-]*)(?:\/([A-Za-z0-9@_.-]{1,128}))?$/.exec(url.pathname);
 if(!match || !screens.has(match[1]) || match[2] && !(match[1]==='ocpp201'?['models','suites'].includes(match[2]):['stations','runs'].includes(match[1])))return '/platform';
 if(match[1]==='stations'||match[1]==='sites'){
  if(url.hash && url.hash!=='#main-content')return '/platform';
  if(!match[2]){
   return inventoryQueryAllowed(url.searchParams,match[1]==='sites')?url.pathname+url.search+url.hash:'/platform';
  }
  if(!queryAllowed(url.searchParams,new Set(['inventoryReturn'])))return '/platform';
  const back=url.searchParams.get('inventoryReturn');
  if(back!==null){
   const list=url.pathname.slice(0,url.pathname.lastIndexOf('/'));
   if(match[2]==='new' || (back!==list && !back.startsWith(list+'?')) || back.includes('#') || safeConsoleReturn(back)!==back)return '/platform';
  }
  return url.pathname+url.search+url.hash;
 }
 const allowed=match[1]==='traces'?traceKeys:match[1]==='runs'?new Set(match[2]?['trace','health']:['cursor','limit','rerun','station','source']):match[1]==='suites'?new Set(['cursor','limit']):match[1]==='webhooks'?new Set(['event']):new Set<string>();
 if(!queryAllowed(url.searchParams,allowed)||match[1]==='webhooks'&&url.searchParams.has('event')&&!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(url.searchParams.get('event')||''))return '/platform';
 if(url.searchParams.has('source') && (!url.searchParams.has('rerun') || !/^\/w\/[A-Za-z0-9-]+\/e\/[A-Za-z0-9-]+\/runs\/[A-Za-z0-9@_.-]{1,128}(?:[?#]|$)/.test(url.searchParams.get('source')!) || safeConsoleReturn(url.searchParams.get('source'))==='/platform'))return '/platform';
 if(match[1]==='traces' && !traceQueryAllowed(url.searchParams))return '/platform';
 if(url.searchParams.has('trace') && !traceQueryAllowed(new URLSearchParams(url.searchParams.get('trace')!)))return '/platform';
 if(url.hash && url.hash!=='#main-content' && !(match[1]==='runs' && match[2] && /^#(?:captured-evidence|frame-[0-9]{1,20})$/.test(url.hash)))return '/platform';
 return url.pathname+url.search+url.hash;
}
export function onboardingDraftKey(identity:unknown):string{
 if(typeof identity!=='string' || !identity || identity.length>256)throw new Error('Account context is unavailable.');
 return 'evlab-onboarding-draft:'+encodeURIComponent(identity);
}
export function runPreparationQuery(search:string):{list:string;context:string;rerun:string|null;station:string|null;source:string|null}{
 const params=new URLSearchParams(search);
 if(!queryAllowed(params,new Set(['cursor','limit','rerun','station','source'])))throw new Error('Use a valid run page or one explicit preparation source.');
 const rerun=params.get('rerun'),station=params.get('station'),source=params.get('source');
 if(source!==null && (!rerun || safeConsoleReturn(source)==='/platform'))throw new Error('The source return context is unavailable.');
 if(rerun!==null && !id.test(rerun) || station!==null && !id.test(station) || rerun!==null && station!==null)throw new Error('Choose one valid run or station for preparation.');
 const list=new URLSearchParams(),context=new URLSearchParams();
 for(const name of ['cursor','limit'])if(params.has(name))list.set(name,params.get(name)!);
 if(rerun!==null)context.set('rerun',rerun);if(station!==null)context.set('station',station);if(source!==null)context.set('source',source);
 return {list:list.size?'?'+list.toString():'',context:context.toString(),rerun,station,source};
}
export function repeatDraft(run:any,station:any,suite:any):{input:any;sourceRunId:string;originalEngine:string;originalBaseline:string}{
 if(!run || !station || !suite || !id.test(run.id || '') || station.id!==run.stationId || suite.revisionId!==run.suiteRevisionId)throw new Error('The original run, station and suite are unavailable in this context.');
 if(['Queued','Running'].includes(run.state))throw new Error('Wait for the source run to finish before reviewing a repeat.');
 if(station.archivedAt || station.source!=='Simulated')throw new Error('The original virtual station is archived or unavailable for new work.');
 const snapshot=run.snapshot,x=snapshot?.suiteExecution;
 if(!x || !['local-suite-execution@2','local-suite-execution@3'].includes(x.revision) || typeof x.assertionManifest?.selected!=='boolean' || !snapshot.model?.revisionId || !snapshot.target?.revisionId || !Number.isInteger(snapshot.seed) || snapshot.seed<0 || snapshot.seed>2147483647)throw new Error('Original admitted inputs were not fully recorded. Prepare a new run explicitly.');
 if(station.modelRevisionId!==snapshot.model.revisionId || station.targetRevisionId!==snapshot.target.revisionId)throw new Error('The station model or target changed. Original repeat preparation is unavailable.');
 const input:any={stationId:run.stationId,suiteRevisionId:run.suiteRevisionId,seed:snapshot.seed};
 if(snapshot.testIdentityFixture){const f=snapshot.testIdentityFixture;if(f.revision!=='local-authorization-selection@1' || !id.test(f.catalogRevisionId || '') || !/^LAB_[A-Z0-9_]{1,16}$/.test(f.alias || '') || typeof f.fingerprint!=='string')throw new Error('Original synthetic authorization binding is unavailable. Prepare a new run explicitly.');input.authorizationSelection={catalogRevisionId:f.catalogRevisionId,alias:f.alias};}
 if(x.revision==='local-suite-execution@3'){
  const c=run.catalogEvidence?.selection;if(run.catalogEvidence?.status==='Invalid' || !c || c.catalogRevision!=='evlab-original-regressions@1' || !['registration-heartbeat','internal-charge','authorization-rejection'].includes(c.caseId))throw new Error('Original catalog provenance is unavailable. Prepare a new custom run explicitly.');
  input.catalogCase={catalogRevision:c.catalogRevision,caseId:c.caseId};
 }
 if(!x.assertionManifest.selected)input.caseSelection='none';
 else if(typeof x.caseId==='string' && cases.test(x.caseId))input.caseId=x.caseId;
 else{
  if(x.caseId!==null || !x.inputs || typeof x.inputs!=='object' || Array.isArray(x.inputs) || Object.keys(x.inputs).length>8 || Object.entries(x.inputs).some(([key,value])=>!cases.test(key) || typeof value!=='number' || !Number.isSafeInteger(value) || value<0 || value>1000000))throw new Error('Original integer inputs are unavailable. No values were inferred.');
  input.inputs={...x.inputs};
 }
 return {input,sourceRunId:run.id,originalEngine:snapshot.engineRevision || 'Unavailable',originalBaseline:snapshot.baseline || 'Unavailable'};
}
