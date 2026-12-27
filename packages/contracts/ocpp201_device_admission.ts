/** Pure, unmounted receipt parsing. No permission, source, startup or delivery proof. */
export const DEVICE201_ADMISSION_PROFILE='local-ocpp201-device-controls@1' as const;
export const DEVICE201_ADMISSION_BASELINE='ocpp201-ed4-errata-2026-11-app15' as const;
export type Device201ProfileInitialization=Readonly<{
 format:'local-device201-profile-initialization@1';profile:typeof DEVICE201_ADMISSION_PROFILE;
 extensionRevisionId:'local-device201-extension@1';physicalCapability:'Unverified';
}>;
export type Device201PublicAssessmentBinding=Readonly<{
 format:'local-device201-assessment-binding@1';planRevisionId:string;planFingerprint:string;requestFingerprint:string;
}>;
type Admission=Readonly<{
 format:'local-device201-session-admission@1';profile:typeof DEVICE201_ADMISSION_PROFILE;
 protocol:'OCPP 2.0.1';baselineId:typeof DEVICE201_ADMISSION_BASELINE;
 id:string;stationId:string;sourceSuiteRevisionId:string;sourceSuiteUse:'FixtureOnlyNotAuthoredSteps';
 admissionState:'Queued';ready:false;acceptedAt:string;
}>;
export type Device201ExploratoryAdmission=Admission;
export type Device201AssessedAdmission=Admission&Readonly<{assessment:Device201PublicAssessmentBinding}>;
export class Device201AdmissionContractError extends Error{
 readonly code='DEVICE201_ADMISSION_INVALID';
 constructor(){super('The device admission receipt is unavailable or unrecognized.');}
}
function fail():never{throw new Device201AdmissionContractError();}
/** Only JSON data properties are read. No getters, toJSON or coercion hooks. */
function object(input:unknown,keys:readonly string[]):Record<string,unknown>{
 if(input===null||typeof input!=='object'||Array.isArray(input))fail();
 const proto=Object.getPrototypeOf(input);if(proto!==Object.prototype&&proto!==null)fail();
 const own=Reflect.ownKeys(input);if(own.length!==keys.length||own.some(k=>typeof k!=='string'||!keys.includes(k)))fail();
 const out=Object.create(null) as Record<string,unknown>;
 for(const key of keys){const d=Object.getOwnPropertyDescriptor(input,key);if(!d||!('value'in d)||!d.enumerable)fail();out[key]=d.value;}
 return out;
}
function literal<T extends string|false>(value:unknown,expected:T):T{if(value!==expected)fail();return expected;}
function string(value:unknown,pattern:RegExp,max:number):string{if(typeof value!=='string'||value.length>max||pattern.exec(value)?.[0]!==value)fail();return value;}
const revision=(v:unknown)=>string(v,/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/,128);
const fingerprint=(v:unknown)=>string(v,/^[a-f0-9]{64}$/,64);
function timestamp(value:unknown):string{
 const v=string(value,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/,24),n=Date.parse(v);
 if(!Number.isFinite(n)||new Date(n).toISOString()!==v)fail();return v;
}
export function parseDevice201ProfileInitialization(input:unknown):Device201ProfileInitialization{
 const v=object(input,['format','profile','extensionRevisionId','physicalCapability']);
 return Object.freeze({format:literal(v.format,'local-device201-profile-initialization@1'),
  profile:literal(v.profile,DEVICE201_ADMISSION_PROFILE),extensionRevisionId:literal(v.extensionRevisionId,'local-device201-extension@1'),
  physicalCapability:literal(v.physicalCapability,'Unverified')});
}
export function parseDevice201SessionAdmission(input:unknown,kind:'Exploratory'):Device201ExploratoryAdmission;
export function parseDevice201SessionAdmission(input:unknown,kind:'Assessed'):Device201AssessedAdmission;
export function parseDevice201SessionAdmission(input:unknown,kind:'Exploratory'|'Assessed'):Device201ExploratoryAdmission|Device201AssessedAdmission{
 if(kind!=='Exploratory'&&kind!=='Assessed')fail();
 const keys=['format','profile','protocol','baselineId','id','stationId','sourceSuiteRevisionId','sourceSuiteUse','admissionState','ready','acceptedAt'];
 const v=object(input,kind==='Assessed'?[...keys,'assessment']:keys);
 const base={format:literal(v.format,'local-device201-session-admission@1'),profile:literal(v.profile,DEVICE201_ADMISSION_PROFILE),
  protocol:literal(v.protocol,'OCPP 2.0.1'),baselineId:literal(v.baselineId,DEVICE201_ADMISSION_BASELINE),
  id:string(v.id,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,36),
  stationId:string(v.stationId,/^[A-Za-z0-9-]{1,64}$/,64),sourceSuiteRevisionId:revision(v.sourceSuiteRevisionId),
  sourceSuiteUse:literal(v.sourceSuiteUse,'FixtureOnlyNotAuthoredSteps'),admissionState:literal(v.admissionState,'Queued'),
  ready:literal(v.ready,false),acceptedAt:timestamp(v.acceptedAt)};
 if(kind==='Exploratory')return Object.freeze(base);
 const a=object(v.assessment,['format','planRevisionId','planFingerprint','requestFingerprint']);
 const assessment=Object.freeze({format:literal(a.format,'local-device201-assessment-binding@1'),planRevisionId:revision(a.planRevisionId),
  planFingerprint:fingerprint(a.planFingerprint),requestFingerprint:fingerprint(a.requestFingerprint)});
 return Object.freeze({...base,assessment});
}
