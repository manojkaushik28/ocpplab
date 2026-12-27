import {createServer,request as httpRequest} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {osKeyring,keyringAccount,type CredentialContext,type StoredCredential} from './keyring';
import {privateProcess} from './private_process';
import {selectOperations,operationSelectionFeature} from '../../packages/contracts/operation_selection';
import type {Capability} from '../../packages/contracts/catalog';
export class DeveloperLoginError extends Error{constructor(public code:string,message:string){super(message);}}
export async function developerRequest(context:CredentialContext,path:string,body?:unknown,token?:string):Promise<any>{
 keyringAccount(context);
 if(!['/api/auth/config','/api/auth/session','/api/developer/requests','/api/developer/token','/api/developer/logout'].includes(path))throw new DeveloperLoginError('CLIENT_CONFIG','Use a released developer authorization endpoint.');
 const payload=body===undefined?'':JSON.stringify(body),url=new URL(context.apiOrigin);
 return new Promise((resolve,reject)=>{
  const headers:Record<string,string>={Origin:context.apiOrigin,Accept:'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  if(payload){headers['Content-Type']='application/json';headers['Content-Length']=String(Buffer.byteLength(payload));}
  const request=httpRequest({hostname:'127.0.0.1',port:Number(url.port),path,method:body===undefined?'GET':'POST',headers},response=>{
   const chunks:Buffer[]=[];let bytes=0;
   response.on('data',chunk=>{bytes+=chunk.length;if(bytes>32768){request.destroy();reject(new DeveloperLoginError('AUTHORIZATION_UNCONFIRMED','The authorization response could not be confirmed. Inspect Developer access before starting again.'));return;}chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));});
   response.on('error',()=>reject(new DeveloperLoginError('AUTHORIZATION_UNCONFIRMED','The authorization response could not be confirmed. Inspect Developer access before starting again.')));
   response.on('end',()=>{
    let result:any;try{result=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{reject(new DeveloperLoginError('AUTHORIZATION_UNCONFIRMED','The authorization response could not be confirmed. Inspect Developer access before starting again.'));return;}
    if((response.statusCode||0)<200||(response.statusCode||0)>=300){const code=typeof result.error?.code==='string'&&/^[A-Z_]{1,48}$/.test(result.error.code)?result.error.code:'AUTHORIZATION_FAILED';reject(new DeveloperLoginError(code,'The local authorization service rejected this request. Review the original request in Developer access.'));return;}
    resolve(result);
   });
  });
  request.setTimeout(5000,()=>{request.destroy();reject(new DeveloperLoginError('AUTHORIZATION_UNCONFIRMED','The authorization response timed out. Inspect Developer access before starting again.'));});
  request.on('error',()=>reject(new DeveloperLoginError('AUTHORIZATION_UNCONFIRMED','The local authorization service is unavailable. No replacement credential was requested.')));request.end(payload||undefined);
 });
}
export async function developerLogin(context:CredentialContext,options:{scopes:string[];operations?:string[];expiresAt:string;name:string;timeoutSeconds:number;noOpen:boolean;callbackPort?:number;onProgress?:(value:unknown)=>void}):Promise<unknown>{
 if(!options.scopes.length || options.scopes.some(s=>!['read','write','export'].includes(s)) || new Set(options.scopes).size!==options.scopes.length || !Number.isFinite(Date.parse(options.expiresAt)) || Date.parse(options.expiresAt)<=Date.now() || Date.parse(options.expiresAt)>Date.now()+90*86400000 || !Number.isInteger(options.timeoutSeconds)||options.timeoutSeconds<1||options.timeoutSeconds>300 || !options.name.trim() || options.name.length>80 || options.callbackPort!==undefined&&(!Number.isInteger(options.callbackPort)||options.callbackPort<1024||options.callbackPort>65535))throw new DeveloperLoginError('CLIENT_CONFIG','Use explicit valid scopes, expiry, context and a 1–300 second login timeout.');
 let selected:string[]|undefined;try{if(options.operations!==undefined)selected=selectOperations(options.operations,options.scopes as Capability[]);}catch{throw new DeveloperLoginError('CLIENT_CONFIG','Choose unique released operation IDs within the selected capability scopes.');}
 const config=await developerRequest(context,'/api/auth/config');if(config.mode!=='keycloak')throw new DeveloperLoginError('REAL_ACCOUNT_REQUIRED','Browser authorization requires the real local account service.');
 if(selected!==undefined&&(config.developerAuthorization?.revision!==operationSelectionFeature().revision||config.developerAuthorization?.exactOperations!==true))throw new DeveloperLoginError('OPERATION_SELECTION_UNAVAILABLE','This server does not support exact operation selection. Upgrade it or intentionally request the original scope defaults.');
 const keyring=osKeyring(context);if(await keyring.read())throw new DeveloperLoginError('KEYRING_ENTRY_EXISTS','This context already has a stored credential. Run auth logout for this context before signing in again.');
 const state=randomBytes(32).toString('hex'),verifier=randomBytes(32).toString('hex'),challenge=createHash('sha256').update(verifier).digest('base64url');
 let callbackPort=options.callbackPort||0,accepted=false;
 let accept!:(value:{code?:string;denied?:boolean})=>void,fail!:(error:Error)=>void;
 const result=new Promise<{code?:string;denied?:boolean}>((resolve,reject)=>{accept=resolve;fail=reject;});void result.catch(()=>{});
 const server=createServer((request,response)=>{
  response.setHeader('Cache-Control','no-store');response.setHeader('Referrer-Policy','no-referrer');response.setHeader('Content-Security-Policy',"default-src 'none'");response.setHeader('Content-Type','text/plain; charset=utf-8');response.setHeader('Connection','close');
  const reject=()=>{response.statusCode=400;response.end('Invalid local authorization callback.');};
  if(accepted || request.method!=='GET' || request.headers.host!=='127.0.0.1:'+callbackPort || !['127.0.0.1','::ffff:127.0.0.1'].includes(request.socket.remoteAddress||'') || (request.url||'').length>1024){reject();return;}
  let url:URL;try{url=new URL(request.url||'/',context.apiOrigin);}catch{reject();return;}
  const names=Array.from(url.searchParams.keys());
  if(url.pathname!=='/evlab/oauth/callback' || names.length!==2 || names.some(k=>!['code','error','state'].includes(k)) || url.searchParams.getAll('state').length!==1 || url.searchParams.get('state')!==state || (url.searchParams.has('code')===url.searchParams.has('error')) || url.searchParams.has('code')&&!/^[a-f0-9]{64}$/.test(url.searchParams.get('code')||'') || url.searchParams.has('error')&&url.searchParams.get('error')!=='access_denied'){reject();return;}
  accepted=true;response.statusCode=200;response.end('Authorization received. Return to the EV Charging Lab CLI.');accept(url.searchParams.has('code')?{code:url.searchParams.get('code')!}:{denied:true});
 });
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  await new Promise<void>((resolve,reject)=>{server.on('error',()=>{reject(new DeveloperLoginError('CALLBACK_UNAVAILABLE','The owned loopback callback could not start.'));fail(new DeveloperLoginError('CALLBACK_UNAVAILABLE','The owned loopback callback is unavailable.'));});server.listen(callbackPort,'127.0.0.1',()=>{const address=server.address();if(!address||typeof address==='string'){reject(new DeveloperLoginError('CALLBACK_UNAVAILABLE','The owned callback address is unavailable.'));return;}callbackPort=address.port;resolve();});});
  const redirectUri='http://127.0.0.1:'+callbackPort+'/evlab/oauth/callback';
  const pending=await developerRequest(context,'/api/developer/requests',{clientId:'evlab-native-cli',name:options.name,workspaceId:context.workspaceId,environmentId:context.environmentId,scopes:options.scopes,...(selected===undefined?{}:{operations:selected}),expiresAt:new Date(options.expiresAt).toISOString(),redirectUri,state,codeChallenge:challenge,codeChallengeMethod:'S256'});
  const authorizationUrl=new URL(pending.authorizationUrl);
  if(authorizationUrl.protocol!=='http:' || !(['127.0.0.1','localhost'].includes(authorizationUrl.hostname)||/^[a-z0-9-]+\.localhost$/.test(authorizationUrl.hostname)) || authorizationUrl.username || authorizationUrl.password || authorizationUrl.pathname!=='/developer/authorize' || authorizationUrl.searchParams.get('request')!==pending.authorizationId || authorizationUrl.hash)throw new DeveloperLoginError('AUTHORIZATION_UNCONFIRMED','The browser authorization URL is not a local platform route.');
  const progress=options.onProgress||((value:unknown)=>console.log(JSON.stringify(value)));
  progress({status:'awaiting-browser',authorizationUrl:authorizationUrl.href,expiresAt:pending.expiresAt,authorizationId:pending.authorizationId});
  timer=setTimeout(()=>fail(new DeveloperLoginError('LOGIN_TIMEOUT','The login wait expired. No new authorization was requested.')),options.timeoutSeconds*1000);
  if(!options.noOpen){try{await privateProcess('/usr/bin/open',[authorizationUrl.href],'',{timeoutMs:3000,maxBytes:2048});}catch{progress({status:'open-the-local-authorization-url-manually'});}}
  const received=await result;if(received.denied)throw new DeveloperLoginError('ACCESS_DENIED','CLI access was denied. No credential was issued.');
  const grant=await developerRequest(context,'/api/developer/token',{grantType:'authorization_code',clientId:'evlab-native-cli',authorizationId:pending.authorizationId,code:received.code,codeVerifier:verifier,redirectUri});
  if(selected!==undefined&&(!Array.isArray(grant.allowedOperations)||grant.allowedOperations.length!==selected.length||new Set(grant.allowedOperations).size!==selected.length||selected.some(id=>!grant.allowedOperations.includes(id)))){
   let revoked=false;try{revoked=(await developerRequest(context,'/api/developer/logout',{},grant.token)).revoked===true;}catch{}
   throw new DeveloperLoginError('OPERATION_SELECTION_CHANGED',revoked?'The issued operation ceiling did not match. The new connection was revoked.':'The issued operation ceiling did not match and revocation is unconfirmed. Inspect Developer access before signing in again.');
  }
  const stored:StoredCredential={version:1,clientId:'evlab-native-cli',...context,principal:grant.principal,credentialId:grant.id,expiresAt:grant.expiresAt,token:grant.token};
  try{await keyring.write(stored);}catch{
   let revoked=false;try{revoked=(await developerRequest(context,'/api/developer/logout',{},grant.token)).revoked===true;}catch{/* Original grant remains inspectable; never print its secret or request a replacement. */}
   throw new DeveloperLoginError('KEYRING_STORE_FAILED',revoked?'OS credential storage failed. The newly issued connection was revoked.':'OS credential storage failed and revocation is unconfirmed. Inspect Developer access before signing in again.');
  }
  return {authenticated:true,credentialSource:'os-keyring',workspaceId:context.workspaceId,environmentId:context.environmentId,credentialId:grant.id,expiresAt:grant.expiresAt};
 }finally{
  if(timer)clearTimeout(timer);
  // Perry's loopback host can close before its queued end() bytes drain.
  // Keep the owned response alive for a bounded poll turn after acceptance.
  if(accepted)await new Promise<void>(resolve=>setTimeout(resolve,100));
  server.close();
 }
}
export async function developerLogout(context:CredentialContext):Promise<unknown>{
 const keyring=osKeyring(context),entry=await keyring.read();if(!entry)return {signedOut:true,credentialSource:'os-keyring',localEntryRemoved:false,serverRevocation:'no-stored-credential'};
 let revoked=false;try{revoked=(await developerRequest(context,'/api/developer/logout',{},entry.token)).revoked===true;}catch{/* Local removal and server revocation are separate observations. */}
 await keyring.remove();return {signedOut:true,credentialSource:'os-keyring',localEntryRemoved:true,serverRevocation:revoked?'confirmed':'unconfirmed-or-already-unavailable',credentialId:entry.credentialId};
}
