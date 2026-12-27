import {ControlError,requireObject} from './local';

export const REFERENCE_REVISION='local-reference-fixture@2';
export const REFERENCE_ACTIONS=['BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction'];
export const REFERENCE_ERRORS=['NotImplemented','NotSupported','InternalError','ProtocolError','SecurityError','FormationViolation','PropertyConstraintViolation','OccurenceConstraintViolation','TypeConstraintViolation','GenericError'];
export type ReferenceRule={action:string;onCall:number;delayMs?:number;errorCode?:string};
export type ReferenceProfile={bootStatus:'Accepted'|'Pending'|'Rejected';authorizeStatus:'Accepted'|'Invalid'|'Blocked';revision?:string;clock?:{origin:string;tickMs:number};rules?:ReferenceRule[]};
export type ReferenceFixture=ReferenceProfile & {revision:string;clock:{origin:string;tickMs:number};rules:ReferenceRule[]};
const fail=():never=>{throw new ControlError(400,'VALIDATION_FAILED','Use an internal reference profile, UTC logical clock and bounded selected-action error/delay rules.');};
export function referenceInput(input:unknown):ReferenceFixture{
 const p=input===undefined?{}:requireObject(input);
 if(Object.keys(p).some(k=>!['bootStatus','authorizeStatus','revision','clock','rules'].includes(k)))fail();
 const bootStatus=p.bootStatus===undefined?'Accepted':p.bootStatus,authorizeStatus=p.authorizeStatus===undefined?'Accepted':p.authorizeStatus;
 if(!['Accepted','Pending','Rejected'].includes(bootStatus as string) || !['Accepted','Invalid','Blocked'].includes(authorizeStatus as string) || p.revision!==undefined && p.revision!==REFERENCE_REVISION)fail();
 const c=p.clock===undefined?{origin:'2026-01-01T00:00:00.000Z',tickMs:1000}:requireObject(p.clock);
 if(Object.keys(c).some(k=>!['origin','tickMs'].includes(k)) || typeof c.origin!=='string' || !/^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(c.origin) || !Number.isFinite(Date.parse(c.origin)) || new Date(c.origin).toISOString()!==c.origin || !Number.isInteger(c.tickMs) || Number(c.tickMs)<0 || Number(c.tickMs)>60000)fail();
 const rules:ReferenceRule[]=[],seen=new Set<string>();
 if(p.rules!==undefined && (!Array.isArray(p.rules) || p.rules.length>16))fail();
 for(const raw of (p.rules || []) as unknown[]){
  const r=requireObject(raw);
  if(Object.keys(r).some(k=>!['action','onCall','delayMs','errorCode'].includes(k)) || !REFERENCE_ACTIONS.includes(r.action as string) || !Number.isInteger(r.onCall) || Number(r.onCall)<1 || Number(r.onCall)>32 ||
   r.delayMs!==undefined && (!Number.isInteger(r.delayMs) || Number(r.delayMs)<0 || Number(r.delayMs)>30000) ||
   r.errorCode!==undefined && !REFERENCE_ERRORS.includes(r.errorCode as string) || r.delayMs===undefined && r.errorCode===undefined)fail();
  const key=String(r.action)+':'+r.onCall;if(seen.has(key))fail();seen.add(key);
  rules.push({action:String(r.action),onCall:Number(r.onCall),...(r.delayMs===undefined?{}:{delayMs:Number(r.delayMs)}),...(r.errorCode===undefined?{}:{errorCode:String(r.errorCode)})});
 }
 if(rules.reduce((sum,r)=>sum+(r.delayMs || 0),0)>240000)fail();
 rules.sort((a,b)=>a.action.localeCompare(b.action) || a.onCall-b.onCall);
 return {revision:REFERENCE_REVISION,bootStatus:bootStatus as ReferenceProfile['bootStatus'],authorizeStatus:authorizeStatus as ReferenceProfile['authorizeStatus'],clock:{origin:String(c.origin),tickMs:Number(c.tickMs)},rules};
}
