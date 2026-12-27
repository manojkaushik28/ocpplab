import {selectHumanAuthorityProof,type HumanAuthorityProof} from './authority_snapshot';
import {operationSelectionFeature} from '../../packages/contracts/operation_selection';
import { checkServiceOwner } from './owner_status';
import { seedEnvironment } from './seed_environment';
import { request as httpRequest } from 'node:http';
import { readFileSync } from 'node:fs';
import { createHash, randomUUID, randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { ControlError, requireObject } from '../../packages/contracts/local';
import { withDatabase } from './store';
import type { Grant } from './credentials';

export const developmentAuth = process.env.LAB_AUTH_MODE === 'development';
if (process.env.LAB_AUTH_MODE && !['development', 'keycloak'].includes(process.env.LAB_AUTH_MODE)) throw new Error('Invalid authentication mode.');
type Config = { issuer: string; url: string; realm: string; clientId: string; audience: string; clientSecret: string; providers: string[]; origin: string; statusClientId?:string; statusClientSecret?:string };
const config: Config | null = developmentAuth ? null : JSON.parse(readFileSync(process.env.LAB_IDENTITY_CONFIG || '.local/identity/app.json', 'utf8'));
const identityPort = process.env.LAB_IDENTITY_PORT || '18881';
if (!/^\d{1,5}$/.test(identityPort) || Number(identityPort)<1024 || Number(identityPort)>65535) throw new Error('Invalid local identity port.');
const identityHost=process.env.LAB_IDENTITY_HOST || 'localhost';
if(!['localhost','127.0.0.1'].includes(identityHost))throw new Error('Identity host must be an explicit loopback host.');
const identityBase = 'http://'+identityHost+':' + Number(identityPort);
if (config && (config.url !== identityBase || config.realm !== 'ev-charging-lab' ||
    config.issuer !== identityBase + '/realms/ev-charging-lab' || config.clientId !== 'evlab-browser' || config.audience !== 'evlab-api')) throw new Error('Unexpected local identity configuration.');
export type Account = { principal: string; name: string; email: string; acr: string; authority: string; mfaPreferred: boolean; credential?: Grant; expiresAt?:number };
const browserSessions=new Map<string,{token:string;expiresAt:number;authority:string}>();
const contexts=new Map<string,string>();
const authorities = new Map<string, { token: string; principal: string; expires: number; securityRevision: number; binding:string;acr:string }>();
function forgetAuthority(id:string):void{
  const entry=authorities.get(id);
  if(entry && contexts.get(entry.binding)===id)contexts.delete(entry.binding);
  authorities.delete(id);
}
export function publicAuthConfig(): unknown {
  return developmentAuth ? { mode: 'development' } : { mode: 'keycloak', url: config!.url, realm: config!.realm,
    clientId: config!.clientId, providers: config!.providers, administratorAcr: '2',developerAuthorization:operationSelectionFeature() };
}

function identityRequest(endpoint: string, token: string, introspect: boolean): Promise<Record<string, any>> {
  const target = new URL(config!.issuer + '/protocol/openid-connect/' + endpoint);
  const data = introspect ? new URLSearchParams({ token, client_id: config!.audience, client_secret: config!.clientSecret }).toString() : '';
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = () => { if (!settled) { settled = true; reject(new ControlError(503, 'IDENTITY_UNAVAILABLE', 'Identity service unavailable. Try again.')); } };
    const req = httpRequest(target, { method: introspect ? 'POST' : 'GET', headers: introspect ?
      { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(data) } : { Authorization: 'Bearer ' + token } }, res => {
      const chunks: Buffer[] = []; let size = 0;
      res.on('data', chunk => { size += chunk.length; if (size > 65536) { res.destroy(); fail(); } else chunks.push(chunk); });
      res.on('end', () => {
        if (settled) return;
        settled = true;
        if (res.statusCode === 401 || res.statusCode === 403) { reject(new ControlError(401, 'UNAUTHENTICATED', 'Sign in again.')); return; }
        if (res.statusCode !== 200) { reject(new ControlError(503, 'IDENTITY_UNAVAILABLE', 'Identity service unavailable.')); return; }
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new ControlError(503, 'IDENTITY_UNAVAILABLE', 'Invalid identity service response.')); }
      });
      res.on('error', fail);
    });
    req.setTimeout(4000, () => { req.destroy(); fail(); });
    req.on('error', fail);
    req.end(data || undefined);
  });
}

async function claims(token: string): Promise<Record<string, any>> {
  const value = await identityRequest('token/introspect', token, true);
  const audiences = Array.isArray(value.aud) ? value.aud : [value.aud];
  if (value.active !== true || value.iss !== config!.issuer || value.azp !== config!.clientId ||
      !audiences.includes(config!.audience) || typeof value.sub !== 'string' || !value.sub ||
      typeof value.exp !== 'number' || value.exp * 1000 <= Date.now()) throw new ControlError(401, 'UNAUTHENTICATED', 'Sign in again.');
  const profile = await identityRequest('userinfo', token, false);
  if (profile.sub !== value.sub || profile.email_verified !== true || typeof profile.email !== 'string') {
    throw new ControlError(403, 'EMAIL_VERIFICATION_REQUIRED', 'Verify your email address before opening the platform.');
  }
  return { ...value, email: profile.email, name: typeof profile.name === 'string' ? profile.name : profile.email };
}

export async function authenticate(request: IncomingMessage): Promise<Account> {
  const header = String(request.headers.authorization || '');
  const cookie=String(request.headers.cookie || '').split(';').map(v=>v.trim()).find(v=>v.startsWith('evlab_session='));
  const sessionId=cookie?cookie.slice('evlab_session='.length):'';
  const session=browserSessions.get(sessionId);
  if(session && session.expiresAt<=Date.now())browserSessions.delete(sessionId);
  if ((!header.startsWith('Bearer ') && (!session || session.expiresAt<=Date.now())) || header.length > 16384) throw new ControlError(401, 'UNAUTHENTICATED', 'Sign in to EV Charging Lab.');
  const token = header.startsWith('Bearer ')?header.slice(7):session!.token;
  const value = await claims(token);
  const user = await withDatabase(async client => (await client.query(`INSERT INTO evlab.users(id,issuer,subject,email,display_name)
    VALUES ($1,$2,$3,$4,$5) ON CONFLICT(issuer,subject) DO UPDATE SET email=EXCLUDED.email,
    display_name=EXCLUDED.display_name,last_seen_at=now() RETURNING id,mfa_required,security_revision`,
    [randomUUID(), config!.issuer, value.sub, value.email, value.name])).rows[0]);
  if (user.mfa_required && String(value.acr) !== '2') throw new ControlError(403,'MFA_REQUIRED','This account requires two-factor authentication.');
  // Refreshes from the same validated Keycloak session maintain run authority.
  // Different sessions/assurance levels never overwrite each other's authority.
  const binding = typeof value.sid === 'string' ? JSON.stringify([config!.issuer,value.sub,value.sid,value.acr,user.security_revision]) : JSON.stringify([token,user.security_revision]);
  for (const [id, previous] of authorities) if (previous.expires <= Date.now()) forgetAuthority(id);
  // A removed/expired context receives a fresh opaque authority. Refreshing the
  // same OIDC session after local logout cannot resurrect admitted work.
  const authority = contexts.get(binding) || createHash('sha256').update(binding+randomUUID()).digest('hex');
  if (authorities.size >= 10000 && !authorities.has(authority)) throw new ControlError(503, 'IDENTITY_UNAVAILABLE', 'Too many active authorization contexts.');
  contexts.set(binding,authority);
  authorities.set(authority, { token, principal: user.id, expires: value.exp * 1000, securityRevision: user.security_revision,binding,acr:String(value.acr || '') });
  return { principal: user.id, name: value.name, email: value.email, acr: String(value.acr || ''), authority, mfaPreferred: user.mfa_required,expiresAt:value.exp*1000 };
}

/** Internal post-await registry proof. Pair with checkAuthority and exact scoped
 * operation checks; this metadata alone grants no access. Never expose by HTTP. */
export function currentHumanAuthorityProof(reference:string,principal:string):HumanAuthorityProof|null{
 if(developmentAuth)return null;
 const entry=authorities.get(reference);
 return selectHumanAuthorityProof(reference,principal,Date.now(),entry,entry?contexts.get(entry.binding):undefined);
}

export async function checkAuthority(id: string, principal: string, admin: boolean, scope?:{workspaceId:string;environmentId:string}): Promise<void> {
  if (developmentAuth) {
    if(['admin','engineer','viewer'].includes(principal) && !id)return;
    throw new ControlError(403,'DISPATCH_REVOKED','Real account jobs cannot execute in fixture authentication mode.');
  }
  if (id.startsWith('credential:')) {
    if(!scope)throw new ControlError(403,'DISPATCH_REVOKED','Developer dispatch requires an exact environment scope.');
    const parts=id.split(':');
    const active=await withDatabase(async client=>(await client.query(`SELECT c.scopes,c.allowed_operations,c.role_ceiling,m.role FROM evlab.developer_credentials c
      JOIN evlab.members m ON m.workspace_id=c.workspace_id AND m.identity=c.owner_id
      WHERE c.id=$1 AND c.generation=$2 AND c.owner_id=$3 AND c.workspace_id=$4 AND c.environment_id=$5
      AND c.revoked_at IS NULL AND c.expires_at>now() AND m.active=true`,[parts[1],Number(parts[2]),principal,scope.workspaceId,scope.environmentId])).rows[0]);
    if (!active || !active.scopes.includes('write') || !active.allowed_operations.includes('runs.create') || active.role_ceiling!=='Operator' || active.role==='Viewer') throw new ControlError(403,'DISPATCH_REVOKED','Developer run authority is no longer valid.');
    await assertServiceOwner(principal);
    return;
  }
  const entry = authorities.get(id);
  if (!entry || entry.principal !== principal || entry.expires <= Date.now()) throw new ControlError(403, 'DISPATCH_REVOKED', 'Run account session has expired.');
  let value:Record<string,any>;
  try{value=await claims(entry.token);}catch(error){
    if(error instanceof ControlError && ['UNAUTHENTICATED','EMAIL_VERIFICATION_REQUIRED'].includes(error.code)){
      forgetAuthority(id);throw new ControlError(403,'DISPATCH_REVOKED','Account session is no longer authorized.');
    }
    throw error;
  }
  const policy = await withDatabase(async client => (await client.query('SELECT mfa_required,security_revision FROM evlab.users WHERE id=$1',[principal])).rows[0]);
  if (!policy || policy.security_revision !== entry.securityRevision) throw new ControlError(403,'DISPATCH_REVOKED','Account security policy changed. Submit new work after reviewing it.');
  if ((admin || policy.mfa_required) && String(value.acr) !== '2') throw new ControlError(403, 'MFA_REQUIRED', 'Administrator access requires two-factor authentication.');
}

export async function assertServiceOwner(principal:string):Promise<void>{
  if(!config)throw new ControlError(403,'DISPATCH_REVOKED','Developer identities require real local identity services.');
  await checkServiceOwner(principal,config);
}

export function administratorMfa(acr?: string): void {
  if (!developmentAuth && acr !== '2') throw new ControlError(403, 'MFA_REQUIRED', 'Secure administrator access with two-factor authentication.');
}

export async function onboard(account: Account, input: unknown, key: string, requestId: string): Promise<unknown> {
  if (account.credential) throw new ControlError(403,'ACCESS_DENIED','Use a human account.');
  administratorMfa(account.acr);
  const value = requireObject(input);
  const fields = ['organizationName', 'entityType', 'country', 'workspaceName'];
  if (Object.keys(value).some(k => !fields.includes(k))) throw new ControlError(400, 'VALIDATION_FAILED', 'Unknown onboarding field.');
  const errors: Record<string,string> = {};
  for (const field of ['organizationName','workspaceName']) if (typeof value[field] !== 'string' || (value[field] as string).trim().length < 2 || (value[field] as string).trim().length > 120) errors[field] = 'Enter 2–120 characters.';
  if (!['company','individual','education','other'].includes(String(value.entityType))) errors.entityType = 'Select an entity type.';
  if (typeof value.country !== 'string' || !/^[A-Z]{2}$/.test(value.country)) errors.country = 'Use a two-letter country code, such as IN.';
  if (Object.keys(errors).length) throw new ControlError(400, 'VALIDATION_FAILED', 'Check your organization details.', errors);
  const canonical = JSON.stringify({ organizationName: (value.organizationName as string).trim(), entityType: value.entityType,
    country: value.country, workspaceName: (value.workspaceName as string).trim() });
  const form = JSON.parse(canonical);
  return withDatabase(async client => {
    await client.query('BEGIN');
    try {
      // Serialize onboarding retries per account; tenant IDs are server-generated.
      await client.query('SELECT id FROM evlab.users WHERE id=$1 FOR UPDATE', [account.principal]);
      const previous = (await client.query('SELECT body,result FROM evlab.onboarding_requests WHERE user_id=$1 AND key=$2', [account.principal,key])).rows[0];
      if (previous) {
        if (previous.body !== canonical) throw new ControlError(409,'IDEMPOTENCY_CONFLICT','This request key was used with different details.');
        await client.query('COMMIT'); return previous.result;
      }
      const count = (await client.query('SELECT count(*)::int AS count FROM evlab.organizations WHERE created_by=$1', [account.principal])).rows[0].count;
      if (count >= 10) throw new ControlError(409,'LIMIT_EXCEEDED','Contact an administrator before creating more organizations.');
      const organizationId = randomUUID(), workspaceId = randomUUID();
      await client.query('INSERT INTO evlab.organizations(id,name,entity_type,country,created_by) VALUES ($1,$2,$3,$4,$5)', [organizationId,form.organizationName,form.entityType,form.country,account.principal]);
      await client.query("INSERT INTO evlab.organization_members VALUES ($1,$2,'Owner',true)", [organizationId,account.principal]);
      await client.query('INSERT INTO evlab.workspaces(id,name,organization_id) VALUES ($1,$2,$3)', [workspaceId,form.workspaceName,organizationId]);
      await client.query("INSERT INTO evlab.projects(workspace_id,id,name) VALUES ($1,'engineering','Engineering')", [workspaceId]);
      await client.query("INSERT INTO evlab.environments(workspace_id,id,project_id,name) VALUES ($1,'local','engineering','Local lab')", [workspaceId]);
      await client.query("INSERT INTO evlab.members(workspace_id,identity,role,active) VALUES ($1,$2,'Administrator',true)", [workspaceId,account.principal]);
      await seedEnvironment(client,workspaceId,'local',account.principal);
      await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
        VALUES ($1,'local',$2,'organization.created',$3,$4)`, [workspaceId,account.principal,organizationId,requestId]);
      const result = { organizationId, workspaceId, environmentId: 'local', role: 'Administrator' };
      await client.query('INSERT INTO evlab.onboarding_requests(user_id,key,body,result) VALUES ($1,$2,$3,$4::jsonb)', [account.principal,key,canonical,JSON.stringify(result)]);
      await client.query('COMMIT'); return result;
    } catch(error) { await client.query('ROLLBACK'); throw error; }
  });
}

export async function accountPreferences(account: Account, input: unknown): Promise<unknown> {
  if (account.credential) throw new ControlError(403,'ACCESS_DENIED','Use a human account.');
  administratorMfa(account.acr);
  const value = requireObject(input);
  if (Object.keys(value).length !== 1 || typeof value.mfaPreferred !== 'boolean') throw new ControlError(400,'VALIDATION_FAILED','Use a boolean mfaPreferred preference.');
  await withDatabase(client => client.query('UPDATE evlab.users SET mfa_required=$2 WHERE id=$1',[account.principal,value.mfaPreferred]));
  return { mfaPreferred: value.mfaPreferred };
}

export function browserSession(request:IncomingMessage,account:Account):string {
 const bearer=String(request.headers.authorization || '');
 if(account.credential || !bearer.startsWith('Bearer ') || !account.expiresAt)throw new ControlError(403,'ACCESS_DENIED','A validated human OIDC bearer is required.');
 for(const [id,session]of browserSessions)if(session.expiresAt<=Date.now())browserSessions.delete(id);
 if(browserSessions.size>=10000)throw new ControlError(503,'SESSION_CAPACITY','Browser session capacity reached.');
 const old=String(request.headers.cookie || '').split(';').map(v=>v.trim()).find(v=>v.startsWith('evlab_session='));
 if(old)browserSessions.delete(old.slice('evlab_session='.length));
 const id=randomBytes(32).toString('hex');
 browserSessions.set(id,{token:bearer.slice(7),expiresAt:account.expiresAt,authority:account.authority});
 return `evlab_session=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${Math.max(0,Math.floor((account.expiresAt-Date.now())/1000))}`;
}
export function clearBrowserSession(request:IncomingMessage,account?:Account|null):void {
 const cookie=String(request.headers.cookie || '').split(';').map(v=>v.trim()).find(v=>v.startsWith('evlab_session='));
 const id=cookie?cookie.slice('evlab_session='.length):'';
 const session=browserSessions.get(id);
 if(session)forgetAuthority(session.authority);
 if(account)forgetAuthority(account.authority);
 browserSessions.delete(id);
}
