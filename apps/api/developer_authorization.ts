import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {ControlError,requireObject} from '../../packages/contracts/local';
import {OPERATIONS,type Capability} from '../../packages/contracts/catalog';
import {selectOperations,storedOperations} from '../../packages/contracts/operation_selection';
import {withDatabase,verifyScope} from './store';
import {checkAuthority,type Account} from './auth';
import {credentialChange} from './credentials';
export const NATIVE_CLIENT='evlab-native-cli';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const same=(left:string,right:string)=>left.length===right.length&&timingSafeEqual(Buffer.from(left),Buffer.from(right));
const unavailable=()=>new ControlError(404,'NOT_FOUND','Authorization request is unavailable.');
function exact(value:Record<string,unknown>,keys:string[],optional:string[]=[]):void{if(Object.keys(value).some(k=>![...keys,...optional].includes(k)) || keys.some(k=>value[k]===undefined))throw new ControlError(400,'VALIDATION_FAILED','Use the declared authorization fields.');}
function callback(value:unknown):string{
 if(typeof value!=='string' || value.length>256)throw new ControlError(400,'VALIDATION_FAILED','Use an exact local CLI callback.');
 let url:URL;try{url=new URL(value);}catch{throw new ControlError(400,'VALIDATION_FAILED','Use an exact local CLI callback.');}
 if(url.protocol!=='http:' || url.hostname!=='127.0.0.1' || !/^\d+$/.test(url.port) || Number(url.port)<1024 || Number(url.port)>65535 || url.username || url.password || url.pathname!=='/evlab/oauth/callback' || url.search || url.hash || url.href!==value)throw new ControlError(400,'VALIDATION_FAILED','Use an exact local CLI callback.');
 return value;
}
function human(account:Account):void{if(account.credential)throw new ControlError(403,'HUMAN_ACCOUNT_REQUIRED','Use your verified human account to review CLI access.');}
function future(value:unknown):string{
 if(typeof value!=='string' || !Number.isFinite(Date.parse(value)) || Date.parse(value)<=Date.now() || Date.parse(value)>Date.now()+90*86400000)throw new ControlError(400,'VALIDATION_FAILED','Choose an explicit future credential expiry within 90 days.');
 return new Date(value).toISOString();
}
export async function createAuthorization(raw:unknown,previewOrigin:string):Promise<unknown>{
 const input=requireObject(raw);exact(input,['clientId','name','workspaceId','environmentId','scopes','expiresAt','redirectUri','state','codeChallenge','codeChallengeMethod'],['operations']);
 if(input.clientId!==NATIVE_CLIENT || input.codeChallengeMethod!=='S256' || typeof input.name!=='string' || !input.name.trim() || input.name.length>80 || /[\x00-\x1f\x7f]/.test(input.name) ||
   ![input.workspaceId,input.environmentId].every(v=>typeof v==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(v)) || typeof input.state!=='string' || !/^[a-f0-9]{64}$/.test(input.state) || typeof input.codeChallenge!=='string' || !/^[A-Za-z0-9_-]{43}$/.test(input.codeChallenge) ||
   !Array.isArray(input.scopes) || !input.scopes.length || input.scopes.length>3 || input.scopes.some(s=>!['read','write','export'].includes(String(s))) || new Set(input.scopes).size!==input.scopes.length)throw new ControlError(400,'VALIDATION_FAILED','Use a registered native client and explicit bounded context, scopes and S256 request.');
 const redirect=callback(input.redirectUri),expiry=future(input.expiresAt),scopes=input.scopes as Capability[],name=(input.name as string).trim();
 const operations=selectOperations(input.operations,scopes);
 return withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   await client.query("SELECT pg_advisory_xact_lock(hashtext('evlab-native-cli-authorizations'))");
   await client.query('DELETE FROM evlab.developer_authorizations WHERE id IN (SELECT id FROM evlab.developer_authorizations WHERE expires_at<=clock_timestamp() ORDER BY expires_at LIMIT 100)');
   if(Number((await client.query('SELECT count(*) AS n FROM evlab.developer_authorizations WHERE expires_at>clock_timestamp()')).rows[0].n)>=64)throw new ControlError(429,'AUTHORIZATION_CAPACITY','Too many local authorization requests. Retry after existing requests expire.');
   future(expiry);const id=randomUUID();
   const row=(await client.query(`INSERT INTO evlab.developer_authorizations(id,client_id,workspace_id,environment_id,name,scopes,operations,credential_expires_at,redirect_uri,state_nonce,challenge,expires_at)
    VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11,clock_timestamp()+INTERVAL '5 minutes') RETURNING expires_at AS "expiresAt"`,[id,NATIVE_CLIENT,input.workspaceId,input.environmentId,name,JSON.stringify(scopes),JSON.stringify(operations),expiry,redirect,input.state,input.codeChallenge])).rows[0];
   future(expiry);await client.query('COMMIT');return {authorizationId:id,authorizationUrl:previewOrigin+'/developer/authorize?request='+id,expiresAt:row.expiresAt,clientId:NATIVE_CLIENT};
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}
function assertRequestLive(row:any):void{
 const timestamp=row.expires_at instanceof Date?row.expires_at.getTime():Date.parse(row.expires_at);
 if(!Number.isFinite(timestamp)||timestamp<=Date.now())throw new ControlError(410,'AUTHORIZATION_EXPIRED','This authorization expired. Start a new CLI sign-in.');
}
function assertCredentialLive(row:any):void{future(row.credential_expires_at instanceof Date?row.credential_expires_at.toISOString():row.credential_expires_at);}
async function requestRow(client:any,id:string,locked=false):Promise<any>{
 if(!uuid.test(id))throw unavailable();
 const row=(await client.query('SELECT *,expires_at>clock_timestamp() AS live FROM evlab.developer_authorizations WHERE id=$1'+(locked?' FOR UPDATE':''),[id])).rows[0];
 if(!row)throw unavailable();
 if(!row.live)throw new ControlError(410,'AUTHORIZATION_EXPIRED','This authorization expired. Start a new CLI sign-in.');assertRequestLive(row);
 return row;
}
export async function inspectAuthorization(account:Account,id:string):Promise<unknown>{
 human(account);
 return withDatabase(async client=>{
  const row=await requestRow(client,id);await verifyScope(client,account.principal,row.workspace_id,row.environment_id,account.acr,account.authority);
  if(row.principal&&row.principal!==account.principal)throw unavailable();
  const names=(await client.query('SELECT w.name AS workspace,e.name AS environment FROM evlab.workspaces w JOIN evlab.environments e ON e.workspace_id=w.id WHERE w.id=$1 AND e.id=$2',[row.workspace_id,row.environment_id])).rows[0];
  return {authorizationId:row.id,clientId:NATIVE_CLIENT,clientName:'EV Charging Lab native CLI',name:row.name,workspaceId:row.workspace_id,environmentId:row.environment_id,workspaceName:names.workspace,environmentName:names.environment,scopes:row.scopes,operations:row.operations,credentialExpiresAt:row.credential_expires_at,expiresAt:row.expires_at,status:row.status,requiresMfa:account.acr!=='2',redirectUri:row.redirect_uri};
 });
}
export async function decideAuthorization(account:Account,id:string,raw:unknown,requestId:string):Promise<unknown>{
 human(account);if(account.acr!=='2')throw new ControlError(403,'MFA_REQUIRED','Verify MFA before approving or denying CLI access.');
 const input=requireObject(raw);exact(input,['decision']);if(!['approve','deny'].includes(String(input.decision)))throw new ControlError(400,'VALIDATION_FAILED','Choose approve or deny.');
 return withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   const row=await requestRow(client,id,true),scope=await verifyScope(client,account.principal,row.workspace_id,row.environment_id,account.acr,account.authority);
   assertRequestLive(row);if(row.status!=='Pending')throw new ControlError(409,'AUTHORIZATION_ALREADY_DECIDED','This request was already decided. Inspect connected credentials if a response was lost.');
   if(input.decision==='approve'){
    assertCredentialLive(row);
    if(row.scopes.includes('write')&&scope.role==='Viewer')throw new ControlError(403,'ACCESS_DENIED','Viewer cannot approve write access.');
    if(row.scopes.includes('export')&&!(await client.query('SELECT 1 FROM evlab.export_grants WHERE workspace_id=$1 AND environment_id=$2 AND identity=$3 AND active=true FOR SHARE',[row.workspace_id,row.environment_id,account.principal])).rows.length)throw new ControlError(403,'ACCESS_DENIED','An evidence export grant is required.');
    storedOperations(row.operations,row.scopes);
    await checkAuthority(account.authority,account.principal,scope.role==='Administrator',scope);
   }
   assertRequestLive(row);if(input.decision==='approve')assertCredentialLive(row);
   const code=input.decision==='approve'?randomBytes(32).toString('hex'):'';
   await client.query('UPDATE evlab.developer_authorizations SET status=$2,principal=$3,authority=$4,code_hash=$5 WHERE id=$1',[id,code?'Approved':'Denied',account.principal,code?account.authority:null,code?digest(code):null]);
   await client.query("INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id) VALUES($1,$2,$3,$4,$5,$6)",[row.workspace_id,row.environment_id,account.principal,code?'developer.authorization.approved':'developer.authorization.denied',NATIVE_CLIENT,requestId]);
   const redirect=new URL(row.redirect_uri);redirect.searchParams.set(code?'code':'error',code||'access_denied');redirect.searchParams.set('state',row.state_nonce);
   assertRequestLive(row);if(input.decision==='approve')assertCredentialLive(row);
   await client.query('COMMIT');return {status:code?'Approved':'Denied',redirectUri:redirect.href};
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}
function exchangeInput(raw:unknown):Record<string,any>{
 const input=requireObject(raw);exact(input,['grantType','clientId','authorizationId','code','codeVerifier','redirectUri']);
 if(input.grantType!=='authorization_code' || input.clientId!==NATIVE_CLIENT || typeof input.authorizationId!=='string' || !uuid.test(input.authorizationId) || typeof input.code!=='string' || !/^[a-f0-9]{64}$/.test(input.code) || typeof input.codeVerifier!=='string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(input.codeVerifier))throw new ControlError(400,'VALIDATION_FAILED','Use the original authorization code and S256 verifier.');
 callback(input.redirectUri);return input;
}
function proof(row:any,input:Record<string,any>):void{
 const challenge=createHash('sha256').update(input.codeVerifier).digest('base64url');
 if(row.redirect_uri!==input.redirectUri || !row.code_hash || !same(row.code_hash,digest(input.code)) || !same(row.challenge,challenge))throw new ControlError(401,'INVALID_AUTHORIZATION','The original authorization proof is required.');
 if(row.status==='Consumed')throw new ControlError(409,'AUTHORIZATION_CONSUMED','This code was already consumed. Inspect connected credentials; a token cannot be shown again.');
 if(row.status!=='Approved' || !row.principal || !row.authority)throw new ControlError(401,'INVALID_AUTHORIZATION','An approved original authorization is required.');
}
export async function exchangeAuthorization(raw:unknown,requestId:string):Promise<unknown>{
 const input=exchangeInput(raw);
 const before=await withDatabase(async client=>{const row=await requestRow(client,input.authorizationId);proof(row,input);return row;});
 await checkAuthority(before.authority,before.principal,true,{workspaceId:before.workspace_id,environmentId:before.environment_id});
 return withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   const row=await requestRow(client,input.authorizationId,true);proof(row,input);
   const scope=await verifyScope(client,row.principal,row.workspace_id,row.environment_id,'2',row.authority);
   assertRequestLive(row);assertCredentialLive(row);
   const grant:any=await credentialChange(client,scope,{name:row.name,scopes:row.scopes,expiresAt:new Date(row.credential_expires_at).toISOString()},requestId,undefined,false,{inTransaction:true,operationCeiling:row.operations});
   await client.query('INSERT INTO evlab.developer_connections(credential_id,client_id) VALUES($1,$2)',[grant.id,NATIVE_CLIENT]);
   await client.query("UPDATE evlab.developer_authorizations SET status='Consumed',credential_id=$2 WHERE id=$1",[row.id,grant.id]);
   assertRequestLive(row);assertCredentialLive(row);
   await client.query('COMMIT');return {...grant,connectedApp:NATIVE_CLIENT,principal:row.principal,workspaceId:row.workspace_id,environmentId:row.environment_id};
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}
export async function logoutConnection(account:Account,raw:unknown,requestId:string):Promise<unknown>{
 const input=requireObject(raw);if(Object.keys(input).length)throw new ControlError(400,'VALIDATION_FAILED','Use an empty object.');
 const grant=account.credential;if(!grant)throw new ControlError(403,'CONNECTED_CREDENTIAL_REQUIRED','Use the selected connected CLI credential.');
 return withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   await verifyScope(client,account.principal,grant.workspaceId,grant.environmentId,account.acr,account.authority);
   const result=await client.query(`UPDATE evlab.developer_credentials SET revoked_at=clock_timestamp() WHERE id=$1 AND owner_id=$2 AND workspace_id=$3 AND environment_id=$4 AND revoked_at IS NULL
    AND EXISTS(SELECT 1 FROM evlab.developer_connections WHERE credential_id=$1 AND client_id=$5) RETURNING id`,[grant.id,account.principal,grant.workspaceId,grant.environmentId,NATIVE_CLIENT]);
   if(!result.rowCount)throw unavailable();
   await client.query("INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id) VALUES($1,$2,$3,'credential.disconnected',$4,$5)",[grant.workspaceId,grant.environmentId,account.principal,grant.id,requestId]);
   await client.query('COMMIT');return {revoked:true,credentialId:grant.id};
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}
