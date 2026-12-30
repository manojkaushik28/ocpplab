/** Browser-only fixture. Every allowed request is fulfilled by the local test controller. */
const unavailable=new Set<()=>void>();
export function onCurrentAuthUnavailable(listener:()=>void):()=>void{
 unavailable.add(listener);
 return ()=>{unavailable.delete(listener);};
}
export async function authRequest(path:string,options:RequestInit={}):Promise<any>{
 const method=options.method??'GET';
 const read=method==='GET' && ['/api/auth/session','/v1/workspaces'].includes(path);
 const write=method==='POST' && (path==='/v1/organizations' ||
  /^\/v1\/workspaces\/[a-z0-9-]+\/environments\/local\/invitations$/.test(path));
 if(!read && !write)throw new Error('FIXTURE_REQUEST_NOT_ALLOWED');
 const headers=new Headers(options.headers);
 if(sessionStorage.getItem('fixture-mfa')==='verified')headers.set('X-Fixture-MFA','verified');
 const response=await fetch(path,{method,headers,body:options.body,cache:'no-store',credentials:'omit',redirect:'error'});
 const data=await response.json();
 if(!response.ok)throw Object.assign(new Error(data.error?.message??'Controlled refusal'),
  {status:response.status,code:data.error?.code,fieldErrors:data.error?.fieldErrors});
 return data;
}
export async function secureAdministrator():Promise<void>{
 sessionStorage.setItem('fixture-mfa','verified');
 location.replace('/onboarding');
}
export async function signOut():Promise<void>{
 unavailable.forEach(listener=>listener());
 for(const key of Object.keys(sessionStorage))if(key.startsWith('evlab-onboarding-draft:'))sessionStorage.removeItem(key);
 sessionStorage.setItem('fixture-signout','complete');
}
export function accountSecurity():void{
 throw new Error('EXTERNAL_ACCOUNT_SECURITY_NOT_ALLOWED');
}
