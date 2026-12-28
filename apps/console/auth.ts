import {operationResponseBytes} from '../../packages/contracts/operation_limits.js';
import {safeConsoleReturn} from '../../packages/contracts/console_workflow.js';
import Keycloak from 'keycloak-js';
export type AuthConfig = { mode: string; url: string; realm: string; clientId: string; providers: string[] };
let adapter: Keycloak | undefined;
let ready: Promise<AuthConfig> | undefined;
// UI disposal notification only; never a current authority or grant oracle.
const unavailableListeners=new Set<()=>void>();
export function onCurrentAuthUnavailable(listener:()=>void):()=>void{unavailableListeners.add(listener);return ()=>{unavailableListeners.delete(listener);};}
function notifyCurrentAuthUnavailable():void{for(const listener of unavailableListeners){try{listener();}catch{/* Clearing failure must not block account transitions. */}}}
// UI request budgets are separate from the approved protocol execution budgets.
export async function bounded<T>(work:Promise<T>,label:string):Promise<T>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([work,new Promise<T>((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' timed out. Retry explicitly; no action has been replayed.')),15000);})]);}
 finally{if(timer)clearTimeout(timer);}
}
async function uiFetch(path:string,options:RequestInit={}):Promise<Response>{
 const controller=new AbortController(),abort=()=>controller.abort();
 if(options.signal?.aborted)controller.abort();else options.signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,15000);
 try{return await fetch(path,{...options,signal:controller.signal});}
 catch(error){if(controller.signal.aborted)throw new Error('The service request timed out or was cancelled. Retry explicitly; no action has been replayed.');throw error;}
 finally{clearTimeout(timer);options.signal?.removeEventListener('abort',abort);}
}
const safeNext=safeConsoleReturn;
const currentReturn=()=>safeNext(location.pathname+location.search+location.hash);

export async function auth(): Promise<AuthConfig> {
  if (!ready) ready = (async () => {
    const response = await uiFetch('/api/auth/config');
    if (!response.ok) throw new Error('The identity service is unavailable. Start the local application and try again.');
    const config: AuthConfig = await bounded(response.json(),'Reading the service response');
    if (config.mode === 'development') return config;
    adapter = new Keycloak({ url: config.url, realm: config.realm, clientId: config.clientId });
    adapter.onAuthLogout=notifyCurrentAuthUnavailable;adapter.onAuthError=notifyCurrentAuthUnavailable;
    adapter.onAuthRefreshError=notifyCurrentAuthUnavailable;adapter.onTokenExpired=notifyCurrentAuthUnavailable;
    await bounded(adapter.init({ pkceMethod: 'S256', checkLoginIframe: false, responseMode: 'fragment' }),'Identity initialization');
    return config;
  })();
  const attempt=ready;
  try{return await attempt;}
  catch(error){
    // A rejected initialization must not poison the explicit retry action.
    // Late completion can only affect the abandoned adapter instance.
    if(ready===attempt){ready=undefined;adapter=undefined;}
    throw error;
  }
}
export async function signIn(options: { register?: boolean; provider?: string; mfa?: boolean } = {}): Promise<void> {
  await auth();
  if (!adapter) { location.assign('/dev-login'); return; }
  const settings = { redirectUri: location.origin + '/auth/callback',
    ...(options.provider ? { idpHint: options.provider } : {}),
    ...(options.mfa ? { acr: { essential: true, values: ['2'] } } : {}) };
  if (options.register) await adapter.register(settings); else await adapter.login(settings);
}
async function automaticSignIn(mfa=false):Promise<void>{
 const now=Date.now();let attempts:number[]=[];
 try{const saved=JSON.parse(sessionStorage.getItem('evlab-auth-attempts') || '[]');if(Array.isArray(saved))attempts=saved.filter(v=>typeof v==='number' && now-v<60000);}catch{/* Reset invalid transient metadata. */}
 if(attempts.length>=3)throw new Error('Sign-in could not establish a browser session. Return to Sign in and try again; automatic redirects have stopped.');
 sessionStorage.setItem('evlab-auth-attempts',JSON.stringify([...attempts,now]));
 await signIn({mfa});
}
export async function secureAdministrator(): Promise<void> {
  notifyCurrentAuthUnavailable();
  if(location.pathname!=='/auth/callback')sessionStorage.setItem('evlab-next', currentReturn());
  await automaticSignIn(true);
}
export async function authorizedFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const config = await auth();
  const headers = new Headers(options.headers);
  if (config.mode !== 'development') {
    if(adapter?.authenticated){
      try { await bounded(adapter.updateToken(30),'Session refresh'); } catch { notifyCurrentAuthUnavailable();sessionStorage.setItem('evlab-next',currentReturn());await signIn();throw new Error('Sign in again.'); }
      headers.set('Authorization','Bearer '+adapter.token);
    }
  }
  return uiFetch(path, { ...options, headers });
}
export async function authRequest(path:string,options:RequestInit={}):Promise<any> {
  const response=await authorizedFetch(path,options);
  let data: any;
  try { data = await bounded(response.json(),'Reading the service response'); } catch { throw new Error('The service returned an unreadable response.'); }
  if (!response.ok) {
    if (response.status === 401) { notifyCurrentAuthUnavailable();sessionStorage.setItem('evlab-next',currentReturn()); await automaticSignIn(); }
    if (data.error?.code === 'MFA_REQUIRED') { await secureAdministrator(); }
    const error = new Error(data.error?.message || data.message || 'The request could not be completed.');
    Object.assign(error, { status:response.status, code: data.error?.code, fieldErrors: data.error?.fieldErrors || {} });
    throw error;
  }
  return data;
}
export async function signOut(): Promise<void> {
  notifyCurrentAuthUnavailable();
  await auth();
  sessionStorage.removeItem('evlab-next');
  sessionStorage.removeItem('evlab-onboarding-draft');
  for(const key of Object.keys(sessionStorage))if(key.startsWith('evlab-onboarding-draft:'))sessionStorage.removeItem(key);
  if (adapter) {await authRequest('/api/auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});await adapter.logout({ redirectUri: location.origin + '/login' });}
  else { await authRequest('/api/dev/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); location.assign('/login'); }
}
export async function finishSignIn(): Promise<void> {
  await auth();
  // Email verification can finish in a second tab which consumes the OAuth
  // callback state first. A current server-validated browser session may resume
  // the original tab; missing/stale sessions still fail without a token replay.
  if (adapter?.authenticated) await authRequest('/api/auth/browser-session',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  const restored=await uiFetch('/api/auth/session',{credentials:'same-origin'});
  if(!restored.ok)throw new Error('Your browser could not restore the account session. Return to Sign in and try again.');
  sessionStorage.removeItem('evlab-auth-attempts');
  const next = safeNext(sessionStorage.getItem('evlab-next'));
  sessionStorage.removeItem('evlab-next');
  location.replace(next);
}

export async function accountSecurity(): Promise<void> {
  await auth();
  if (adapter) location.assign(adapter.createAccountUrl({ redirectUri: location.origin + '/platform' }));
}

/** Exact bounded journal port. Entity bytes, including any wrapper/newline, are
 * charged before decoding. Same auth/15s fetch+body budgets, no retry or IO grant. */
export async function requestDeviceJournal(path:string,signal:AbortSignal):Promise<Readonly<{document:unknown;observedAt:number;expiresAt:number}>>{
 if(/^\/v1\/workspaces\/[A-Za-z0-9_.-]{1,64}\/environments\/[A-Za-z0-9_.-]{1,64}\/ocpp201-device\/runs\/[A-Za-z0-9_.-]{1,128}\/journal$/.exec(path)?.[0]!==path)throw Object.assign(new Error('The exact journal path is unavailable.'),{status:404,code:'NOT_FOUND'});
 const response=await authorizedFetch(path,{method:'GET',signal,headers:{'Accept':'application/json','X-EVLab-API-Revision':'candidate-device-journal-read@1'},cache:'no-store'});
 if([401,403,404].includes(response.status))notifyCurrentAuthUnavailable();
 const reader=response.body?.getReader();let total=0,oversize=false;const chunks:Uint8Array[]=[];
 const abort=()=>{void reader?.cancel().catch(()=>{});};signal.addEventListener('abort',abort,{once:true});
 let value:unknown;
 try{
  value=await bounded((async()=>{
   if(!reader)throw new Error('missing body');
   for(;;){if(signal.aborted)throw new Error('aborted');const next=await reader.read();if(next.done)break;total+=next.value.byteLength;if(total>operationResponseBytes('deviceResults201.journal',0)){oversize=true;throw new Error('oversize');}chunks.push(next.value);}
   if(signal.aborted)throw new Error('aborted');const all=new Uint8Array(total);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.byteLength;}
   return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all));
  })(),'Reading the journal response');
 }catch{abort();throw Object.assign(new Error('The complete journal response is unavailable.'),{status:503,code:oversize?'DEVICE_JOURNAL_LIMIT':'DEVICE_JOURNAL_UNAVAILABLE'});}
 finally{signal.removeEventListener('abort',abort);chunks.length=0;}
 if(!response.ok){
  const raw=(value as any)?.error?.code,code=typeof raw==='string'&&/^[A-Z][A-Z0-9_]{0,95}$/.exec(raw)?.[0]===raw?raw:'DEVICE_JOURNAL_UNAVAILABLE';
  if(response.status===401){notifyCurrentAuthUnavailable();sessionStorage.setItem('evlab-next',currentReturn());await automaticSignIn();}
  if(code==='MFA_REQUIRED')await secureAdministrator();
  throw Object.assign(new Error('The exact journal read was rejected.'),{status:response.status,code});
 }
 function time(name:string){const text=response.headers.get(name);if(!text||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.exec(text)||new Date(text).toISOString()!==text)throw new Error('invalid lifetime');return Date.parse(text);}
 try{const observedAt=time('X-EVLab-Journal-Observed-At'),expiresAt=time('X-EVLab-Journal-Expires-At'),remaining=expiresAt-observedAt;if(!Number.isFinite(remaining)||remaining<=0||remaining>7*86400000)throw new Error('invalid lifetime');return Object.freeze({document:value,observedAt,expiresAt});}
 catch{throw Object.assign(new Error('The original source lifetime is unavailable.'),{status:503,code:'DEVICE_JOURNAL_UNAVAILABLE'});}
}
