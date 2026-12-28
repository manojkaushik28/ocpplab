import {ControlError} from './packages/contracts/local';
import * as authority from './apps/api/offline_trace/authority';
const helpers=authority as unknown as {__fixtureCredentialExpiry:(wall:number,mono:number,raw:unknown)=>unknown;__fixtureCheckCredentialExpiry:(r:unknown,wall:number,mono:number)=>void};
function need(v:boolean){if(!v)throw Error('NATIVE_CREDENTIAL_RECEIPT_FAILED');}
function denied(action:()=>void){let expected=false;try{action();}catch(e){expected=e instanceof ControlError&&e.status===403&&e.code==='ACCESS_DENIED';}need(expected);}
const make=helpers.__fixtureCredentialExpiry,check=helpers.__fixtureCheckCredentialExpiry;let checks=0;
const r=make(1000,100,'10');check(r,1009,109);checks++;
denied(()=>check(r,1010,110));checks++;
denied(()=>check(r,1009,109));checks++;
denied(()=>check(make(1000,100,10),1010,100));checks++;
denied(()=>make(1000,100,0));denied(()=>make(1000,100,undefined));checks++;
const regressing=make(1000,100,100);check(regressing,1005,105);denied(()=>check(regressing,1004,106));denied(()=>check(regressing,1006,107));checks++;
denied(()=>check(make(1000,100,100),NaN,101));checks++;
let touched=0;const raw={valueOf(){touched++;return 10;}};denied(()=>make(1000,100,raw));need(touched===0);checks++;
console.log(JSON.stringify({format:'native-credential-expiry-receipt@1',status:'Passed',checks,SQL:false,IAM:false,Main:false}));
