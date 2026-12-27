/** Unmounted public device-result contract. No API helper, route, grant or runtime import.
 * Parsing validates safe response shape/coherence, never establishes source proof or permission. */
export const DEVICE201_RESULT_FORMAT='local-device201-result-resource@1' as const;
export const DEVICE201_REPORT_FORMAT='local-device201-retained-report@1' as const;
export const DEVICE201_RESULT_PROFILE='local-ocpp201-device-controls@1' as const;
export const DEVICE201_RESULT_BASELINE='ocpp201-ed4-errata-2026-11-app15' as const;
export type Device201AssessmentGate='Passed'|'Failed'|'Blocked'|'NotEvaluated';
export type Device201ComparisonStatus='Matched'|'Mismatched'|'Unconfirmed'|'NotReached';
export type Device201RunState='Queued'|'Running'|'Passed'|'Failed'|'TimedOut'|'Cancelled'|'InfrastructureError'|'Skipped';
export type Device201ComparisonValue=boolean|number|string
 | Readonly<{status:'Accepted'|'Rejected'|'UnknownComponent'|'UnknownVariable'|'NotSupportedAttributeType'|'RebootRequired';value?:string}>
 | Readonly<{seqNo:number;energyWh:number;active:boolean;eventType:'Started'|'Updated'|'Ended'}>
 | Readonly<{state:'Ready'|'Disconnected';epochDelta:number;boot:'PowerUp'|'RemoteReset'|'None'}>
 | Readonly<{state:'Unavailable'}>;
/** Logical text only. Presence is neither an endpoint nor a grant to fetch a frame. */
export type Device201ResultSource=Readonly<{kind:string;id:string;fingerprint:string}>;
export type Device201ResultComparison=Readonly<{caseKey:string;comparisonKey:string;title:string;description:string;expected:Device201ComparisonValue;actual:Device201ComparisonValue;status:Device201ComparisonStatus;reason:string|null;sources:readonly Device201ResultSource[]}>;
export type Device201ResultBrief=Readonly<{authored:'Bound'|'Absent';source:'Complete'|'Incomplete'|'Expired'|'Corrupt';comparisons:'Matched'|'Mismatched'|'Unconfirmed'|'NotEvaluated';cleanup:'Complete'|'Uncertain';gate:Device201AssessmentGate;termination:'Completed'|'Failed'|'Cancelled'|'TimedOut'|'InfrastructureError';reasons:readonly string[];comparisonCount:number}>;
export type Device201ResultCommon=Readonly<{state:Device201RunState;cleanup:'Pending'|'Complete'|'Uncertain';recordedGate:'Pending'|'Passed'|'Blocked';currentGate:'Pending'|'Passed'|'Blocked';captureIntegrity:'Pending'|'Complete'|'Incomplete'|'Unavailable'}>;
type Base=Readonly<{format:typeof DEVICE201_RESULT_FORMAT;id:string;profile:typeof DEVICE201_RESULT_PROFILE;baselineId:typeof DEVICE201_RESULT_BASELINE}>;
export type Device201FinishedResult=Base&Readonly<{status:'Finished';plan:Readonly<{revisionId:string;fingerprint:string}>|null;source:Readonly<{state:'Available';inventoryFingerprint:string;sourceCount:number}>;common:Device201ResultCommon;counts:Readonly<{frames:number;comparisons:number;expectedFrames:number|null;expectedComparisons:number|null;match:boolean}>;recorded:Device201ResultBrief;current:Device201ResultBrief;comparisons:readonly Device201ResultComparison[]}>;
type Metadata<S extends string,Source extends string,Gate extends string,Reason extends string,CommonGate extends 'Pending'|'Blocked',Capture extends 'Pending'|'Unavailable'>=Base&Readonly<{status:S;source:Readonly<{state:Source}>;common:Omit<Device201ResultCommon,'currentGate'|'captureIntegrity'>&Readonly<{currentGate:CommonGate;captureIntegrity:Capture}>;recorded:null;current:Readonly<{gate:Gate;reasons:readonly [Reason]}>;comparisons:null}>;
export type Device201PendingResult=Metadata<'Pending','Pending','Pending','DEVICE_RESULT_PENDING','Pending','Pending'>;
export type Device201AbsentResult=Metadata<'Absent','NotInspected','NotEvaluated','NO_AUTHORED_PLAN','Blocked','Unavailable'>;
export type Device201NotExecutedResult=Metadata<'NotExecuted','NotInspected','NotEvaluated','DEVICE_RESULT_NOT_EXECUTED','Blocked','Unavailable'>;
export type Device201ExpiredResult=Metadata<'Expired','Expired','Blocked','RESULT_SOURCE_EXPIRED','Blocked','Unavailable'>;
export type Device201UnavailableResult=Metadata<'Unavailable','Unavailable','Blocked','RESULT_CURRENT_SOURCE_FAULT','Blocked','Unavailable'>;
export type Device201ResultResource=Device201FinishedResult|Device201PendingResult|Device201AbsentResult|Device201NotExecutedResult|Device201ExpiredResult|Device201UnavailableResult;
export type Device201RetainedReport=Readonly<{format:typeof DEVICE201_REPORT_FORMAT;result:Device201FinishedResult}>;
export class Device201ResultContractError extends Error{readonly code='DEVICE201_RESULT_INVALID';constructor(){super('The public device result is unavailable or unrecognized.');}}
function fail():never{throw new Device201ResultContractError();}
const maxBytes=16777216,maxNodes=2000000;
/** Copy only dense own enumerable JSON data. Never invoke a getter or toJSON. */
function copy(value:unknown,depth=0,state={nodes:0},ancestors=new Set<object>()):any{
 if(++state.nodes>maxNodes||depth>24)fail();
 if(value===null||typeof value==='boolean')return value;
 if(typeof value==='number'){if(!Number.isFinite(value))fail();return value;}
 if(typeof value==='string'){if(value.length>65536)fail();return value;}
 if(typeof value!=='object'||ancestors.has(value))fail();
 const array=Array.isArray(value),proto=Object.getPrototypeOf(value);
 if(array?proto!==Array.prototype&&proto!==null:proto!==Object.prototype&&proto!==null)fail();
 const keys=Reflect.ownKeys(value);if(keys.some(k=>typeof k!=='string'))fail();ancestors.add(value);
 let result:any;
 if(array){const ld=Object.getOwnPropertyDescriptor(value,'length');if(!ld||!('value'in ld)||!Number.isSafeInteger(ld.value)||ld.value<0||ld.value>65536||keys.length!==ld.value+1)fail();result=[];for(let i=0;i<ld.value;i++){const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d||!('value'in d)||!d.enumerable)fail();result.push(copy(d.value,depth+1,state,ancestors));}}
 else{if(keys.length>32)fail();result=Object.create(null);for(const k of keys as string[]){const d=Object.getOwnPropertyDescriptor(value,k);if(!d||!('value'in d)||!d.enumerable)fail();Object.defineProperty(result,k,{value:copy(d.value,depth+1,state,ancestors),enumerable:true,writable:true,configurable:true});}}
 ancestors.delete(value);return result;
}
function object(v:any,required:readonly string[],optional:readonly string[]=[]):void{if(!v||typeof v!=='object'||Array.isArray(v)||required.some(k=>!Object.hasOwn(v,k))||Object.keys(v).some(k=>!required.includes(k)&&!optional.includes(k)))fail();}
function one<T extends string>(v:unknown,values:readonly T[]):T{if(typeof v!=='string'||!values.includes(v as T))fail();return v as T;}
function count(v:unknown,max:number):number{if(!Number.isSafeInteger(v)||Number(v)<0||Number(v)>max)fail();return v as number;}
function text(v:unknown,max:number,min=0):string{if(typeof v!=='string'||v.length<min||v.length>max||/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/.test(v))fail();for(let i=0;i<v.length;i++){const c=v.charCodeAt(i);if(c>=0xd800&&c<=0xdbff){const n=v.charCodeAt(++i);if(!(n>=0xdc00&&n<=0xdfff))fail();}else if(c>=0xdc00&&c<=0xdfff)fail();}return v;}
function id(v:unknown):string{const s=text(v,128,1);if(!/^[A-Za-z0-9_.-]+$/.test(s))fail();return s;}
function planRevision(v:unknown):string{const s=text(v,128,1);if(!/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(s))fail();return s;}
function logical(v:unknown):string{const s=text(v,128,1);if(!/^[A-Za-z0-9_.:-]+$/.test(s))fail();return s;}
function key(v:unknown):string{const s=text(v,48,1);if(!/^[A-Za-z][A-Za-z0-9_-]*$/.test(s))fail();return s;}
function fp(v:unknown):string{if(typeof v!=='string'||!/^([a-f0-9]{64})$/.test(v))fail();return v;}
function reason(v:unknown):string{const s=text(v,96,1);if(!/^[A-Z][A-Z0-9_]*$/.test(s))fail();return s;}
function reasons(v:any):string[]{if(!Array.isArray(v)||v.length>512)fail();const a=v.map(reason);if(new Set(a).size!==a.length)fail();return a;}
function value(v:any):Device201ComparisonValue{
 if(typeof v==='boolean')return v;if(typeof v==='number'){if(!Number.isFinite(v)||!Number.isSafeInteger(v)||v<0||v>1000000000)fail();return v;}if(typeof v==='string')return text(v,2500);
 if(v===null||Array.isArray(v)||typeof v!=='object')fail();
 if(Object.hasOwn(v,'status')){object(v,['status'],['value']);return {status:one(v.status,['Accepted','Rejected','UnknownComponent','UnknownVariable','NotSupportedAttributeType','RebootRequired']),...(Object.hasOwn(v,'value')?{value:text(v.value,2500)}:{})};}
 if(Object.hasOwn(v,'seqNo')){object(v,['seqNo','energyWh','active','eventType']);if(typeof v.active!=='boolean')fail();return {seqNo:count(v.seqNo,255),energyWh:count(v.energyWh,1000000000),active:v.active,eventType:one(v.eventType,['Started','Updated','Ended'])};}
 if(v.state==='Unavailable'){object(v,['state']);return {state:'Unavailable'};}
 object(v,['state','epochDelta','boot']);return {state:one(v.state,['Ready','Disconnected']),epochDelta:count(v.epochDelta,999999),boot:one(v.boot,['PowerUp','RemoteReset','None'])};
}
function source(v:any):Device201ResultSource{object(v,['kind','id','fingerprint']);return {kind:logical(v.kind),id:logical(v.id),fingerprint:fp(v.fingerprint)};}
function comparison(v:any):Device201ResultComparison{
 object(v,['caseKey','comparisonKey','title','description','expected','actual','status','reason','sources']);if(!Array.isArray(v.sources)||v.sources.length>4096)fail();const s=v.sources.map(source),seen=new Set<string>();for(const r of s){const k=JSON.stringify([r.kind,r.id]);if(seen.has(k))fail();seen.add(k);}
 const status=one(v.status,['Matched','Mismatched','Unconfirmed','NotReached']),expected=value(v.expected),actual=value(v.actual),why=v.reason===null?null:reason(v.reason),unknown=status==='Unconfirmed'||status==='NotReached';
 if(typeof expected==='object'&&'state'in expected&&expected.state==='Unavailable')fail();
 if(unknown?(typeof actual!=='object'||!('state'in actual)||actual.state!=='Unavailable'||why===null||s.length!==0):(why!==null||(JSON.stringify(expected)===JSON.stringify(actual))!==(status==='Matched')))fail();
 return {caseKey:key(v.caseKey),comparisonKey:key(v.comparisonKey),title:text(v.title,100,1),description:text(v.description,500),expected,actual,status,reason:why,sources:s};
}
function brief(v:any):Device201ResultBrief{object(v,['authored','source','comparisons','cleanup','gate','termination','reasons','comparisonCount']);return {authored:one(v.authored,['Bound','Absent']),source:one(v.source,['Complete','Incomplete','Expired','Corrupt']),comparisons:one(v.comparisons,['Matched','Mismatched','Unconfirmed','NotEvaluated']),cleanup:one(v.cleanup,['Complete','Uncertain']),gate:one(v.gate,['Passed','Failed','Blocked','NotEvaluated']),termination:one(v.termination,['Completed','Failed','Cancelled','TimedOut','InfrastructureError']),reasons:reasons(v.reasons),comparisonCount:count(v.comparisonCount,128)};}
function common(v:any):Device201ResultCommon{object(v,['state','cleanup','recordedGate','currentGate','captureIntegrity']);return {state:one(v.state,['Queued','Running','Passed','Failed','TimedOut','Cancelled','InfrastructureError','Skipped']),cleanup:one(v.cleanup,['Pending','Complete','Uncertain']),recordedGate:one(v.recordedGate,['Pending','Passed','Blocked']),currentGate:one(v.currentGate,['Pending','Passed','Blocked']),captureIntegrity:one(v.captureIntegrity,['Pending','Complete','Incomplete','Unavailable'])};}
const metadata={Pending:['Pending','Pending','DEVICE_RESULT_PENDING','Pending','Pending'],Absent:['NotInspected','NotEvaluated','NO_AUTHORED_PLAN','Blocked','Unavailable'],NotExecuted:['NotInspected','NotEvaluated','DEVICE_RESULT_NOT_EXECUTED','Blocked','Unavailable'],Expired:['Expired','Blocked','RESULT_SOURCE_EXPIRED','Blocked','Unavailable'],Unavailable:['Unavailable','Blocked','RESULT_CURRENT_SOURCE_FAULT','Blocked','Unavailable']} as const;
function resource(v:any):Device201ResultResource{
 const baseKeys=['format','id','profile','baselineId','status','source','common','recorded','current','comparisons'];
 if(!v||typeof v!=='object'||v.format!==DEVICE201_RESULT_FORMAT||v.profile!==DEVICE201_RESULT_PROFILE||v.baselineId!==DEVICE201_RESULT_BASELINE)fail();const base={format:DEVICE201_RESULT_FORMAT,id:id(v.id),profile:DEVICE201_RESULT_PROFILE,baselineId:DEVICE201_RESULT_BASELINE},c=common(v.common);
 if(v.status!=='Finished'){object(v,baseKeys);const status=one(v.status,['Pending','Absent','NotExecuted','Expired','Unavailable']),spec=metadata[status];object(v.source,['state']);object(v.current,['gate','reasons']);if(v.source.state!==spec[0]||v.current.gate!==spec[1]||!Array.isArray(v.current.reasons)||v.current.reasons.length!==1||v.current.reasons[0]!==spec[2]||c.currentGate!==spec[3]||c.captureIntegrity!==spec[4]||v.recorded!==null||v.comparisons!==null)fail();return {...base,status,source:{state:spec[0]},common:c,recorded:null,current:{gate:spec[1],reasons:[spec[2]]},comparisons:null} as Device201ResultResource;}
 object(v,[...baseKeys,'plan','counts']);object(v.source,['state','inventoryFingerprint','sourceCount']);if(v.source.state!=='Available')fail();const available={state:'Available' as const,inventoryFingerprint:fp(v.source.inventoryFingerprint),sourceCount:count(v.source.sourceCount,720896)};if(!available.sourceCount)fail();let plan:null|{revisionId:string;fingerprint:string}=null;if(v.plan!==null){object(v.plan,['revisionId','fingerprint']);plan={revisionId:planRevision(v.plan.revisionId),fingerprint:fp(v.plan.fingerprint)};}
 object(v.counts,['frames','comparisons','expectedFrames','expectedComparisons','match']);if(typeof v.counts.match!=='boolean'||!Array.isArray(v.comparisons)||v.comparisons.length>128)fail();const counts={frames:count(v.counts.frames,8192),comparisons:count(v.counts.comparisons,128),expectedFrames:v.counts.expectedFrames===null?null:count(v.counts.expectedFrames,8192),expectedComparisons:v.counts.expectedComparisons===null?null:count(v.counts.expectedComparisons,128),match:v.counts.match};const checks:Device201ResultComparison[]=v.comparisons.map(comparison),recorded=brief(v.recorded),current=brief(v.current);
 const seen=new Set<string>();for(const check of checks){const k=check.caseKey+':'+check.comparisonKey;if(seen.has(k))fail();seen.add(k);}if(counts.comparisons!==checks.length||recorded.comparisonCount!==checks.length||current.comparisonCount!==checks.length||counts.match!==(counts.frames===counts.expectedFrames&&counts.comparisons===counts.expectedComparisons)||c.captureIntegrity!==(counts.match?'Complete':'Incomplete')||current.source!=='Complete'||recorded.source!=='Complete'||JSON.stringify(recorded)!==JSON.stringify(current)||['Queued','Running','Skipped'].includes(c.state))fail();
 if(current.authored==='Bound'?(plan===null||checks.length===0):(plan!==null||checks.length!==0||current.gate!=='NotEvaluated'||current.comparisons!=='NotEvaluated'))fail();
 const uncertain=checks.some(x=>x.status==='Unconfirmed'||x.status==='NotReached'),mismatch=checks.some(x=>x.status==='Mismatched');if(current.authored==='Bound'&&current.comparisons!==(uncertain?'Unconfirmed':mismatch?'Mismatched':'Matched'))fail();
 if(current.gate==='Passed'&&(current.authored!=='Bound'||current.comparisons!=='Matched'||current.cleanup!=='Complete'||current.termination!=='Completed'||current.reasons.length!==0||checks.length===0))fail();if(current.gate==='Failed'&&(current.comparisons!=='Mismatched'||current.cleanup!=='Complete'))fail();
 const qualifiedCommon=c.state==='Passed'&&c.cleanup==='Complete'&&c.recordedGate==='Passed'&&recorded.gate==='Passed'&&current.gate==='Passed'&&counts.match;if(c.currentGate!==(qualifiedCommon?'Passed':'Blocked'))fail();
 return {...base,status:'Finished',plan,source:available,common:c,counts,recorded,current,comparisons:checks};
}
function freeze<T>(v:T):T{if(v&&typeof v==='object'){for(const child of Object.values(v))freeze(child);Object.freeze(v);}return v;}
function input(value:unknown):any{const v=copy(value);if(new TextEncoder().encode(JSON.stringify(v)).byteLength>maxBytes)fail();return v;}
export function parseDevice201Result(value:unknown):Device201ResultResource{try{return freeze(resource(input(value)));}catch(error){if(error instanceof Device201ResultContractError)throw error;return fail();}}
export function parseDevice201Report(value:unknown):Device201RetainedReport{try{const v=input(value);object(v,['format','result']);if(v.format!==DEVICE201_REPORT_FORMAT)fail();const result=resource(v.result);if(result.status!=='Finished')fail();return freeze({format:DEVICE201_REPORT_FORMAT,result});}catch(error){if(error instanceof Device201ResultContractError)throw error;return fail();}}
