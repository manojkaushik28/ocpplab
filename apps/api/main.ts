import {historyOperation,dispatchHistory} from './assistant_history/routes';
import {admitDeployment, changeDeployment, deploymentDetail, previewDeployment, startDeploymentWorker} from './fleet_deployment';
import {dispatchTraceImports,readTraceImportBody,traceImportOperation} from './offline_trace/routes';
import {dispatchTracePayloads,tracePayloadOperation} from './offline_trace/validated_routes';
import {readValidatedTraceBody} from './offline_trace/validated_reader';
import {tracePayloadAuthority} from './offline_trace/authority';
import {dispatchDeviceWorkflow} from './device201/device-http';
import {OriginalDeviceCommandHost} from './device201/command-http';
import {fixedStartupDiagnosticEmitter} from './device201/original-start-diagnostics';
import {authorizationCatalog,validateAuthorization,saveAuthorization,authorizationState} from './authorization_catalog';
import {testPrices,validateTestPrice,saveTestPrice,retireTestPrice} from './test_tariffs';
import {sessionCostPreview,saveSessionCost,sessionCostList,sessionCostDetail} from './test_session_cost';
import {stationInvestigation} from './station_investigation';
import {modelCatalog,materializeCatalogModel} from './model_catalog';
import {sessionHistory} from './session_history';
import {createSite,changeSite,assignSite,setSiteFavorite} from './site_lifecycle';
import {sitePage} from './site_query';
import {fleetInventory} from './fleet_inventory';
import {webhookList,createWebhook,changeWebhook,webhookEvent} from './webhook_admin';
import {startWebhookWorker} from './webhook_worker';
import {enquiryAvailability,submitEnquiry} from './enquiries';
import {createAuthorization,inspectAuthorization,decideAuthorization,exchangeAuthorization,logoutConnection} from './developer_authorization';
import {OFFLINE_FORM_REVISION,OFFLINE_EXAMPLE_REVISION} from './offline_forms';
import {inspectRun} from './run_inspection';
import { scheduleList, createSchedule, toggleSchedule, startScheduler } from './schedules';
import { analytics, sessions as sessionEvidence } from './insights';
import { eventPage } from './events';
import { requestContract, bodyContract, responseContract, clientRevision } from './control_contracts';
import { models, saveModel, updateStation } from './catalog_resources';
import { mcpMessage } from './mcp';
import { catalog, operationFor, CATALOG_REVISION, type Operation } from '../../packages/contracts/catalog';
import { credentialAccount, authorizeCredential, credentialList, credentialChange } from './credentials';
import { team, invite, changeMember, revokeInvite, acceptInvite } from './membership';
import {displayCapture} from './evidence_read';
import { targets,savedTarget } from './targets';
import { authenticate, publicAuthConfig, developmentAuth, onboard, accountPreferences, browserSession, clearBrowserSession, type Account } from './auth';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { ControlError, localIdentity, stationInput, idempotencyKey, type Identity } from '../../packages/contracts/local';
import { withDatabase, verifyScope, listStations, getStation, createStation } from './store';
import { workspaceInventory, workspaceMutation, projectDetail } from './workspaces';
import {assistantStatus,createAssistantJob,getAssistantJob,cancelAssistantJob,startAssistant} from './assistant';
import { requireObject } from '../../packages/contracts/local';
import { suiteInput, runInput,resolveSuite } from '../../packages/contracts/runs';
import { createSuite, createRun, getRun, cancelRun } from './run_store';
import {caseCatalog,caseResults,recordCaseReview} from './case_reviews';
import { Schemas, parseFrame, ProtocolFault, BASELINE, OCPP_LIMITS } from './ocpp16';
import { startRunner } from './runner';
import { collectionPage } from './pagination';
import { mayExport, report, junit } from './reports';
import { searchTraces } from './traces';
import { healthSnapshot, retentionStatus, sweepRetention, startRetention } from './operations';
import {legacySuiteSql} from './protocol_scope';
import {Ocpp201Validation} from './ocpp201_validation';
import {executeRun201} from './worker201';
import {assertCurrentOperation201} from './operation_authority201';
import {dispatchHttp201} from './ocpp201_http';
import {capability201} from './capability201';
import {Device201Validation} from './device201/profile';
import {dispatchDeviceJournal} from './device201/journal-http';
import {deviceJournalCapability} from './device201/journal-capability';
import {operationResponseBytes,operationRequestBytes} from '../../packages/contracts/operation_limits';

// No development identity selector or customer authentication is enabled remotely.
if (process.env.LAB_MODE !== 'local') throw new Error('Set LAB_MODE=local for this loopback-only development API.');
const port = Number(process.env.LAB_API_PORT || '8792');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid local API port.');
const allowedHosts = [`127.0.0.1:${port}`, `localhost:${port}`];
const allowedOrigins = [`http://127.0.0.1:${port}`, `http://localhost:${port}`,
                        'http://127.0.0.1:8787', 'http://localhost:8787'];
if (process.env.LAB_PREVIEW_ORIGIN) {
  const origin = new URL(process.env.LAB_PREVIEW_ORIGIN);
  if (origin.protocol !== 'http:' || !(['127.0.0.1','localhost'].includes(origin.hostname) || /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.localhost$/.test(origin.hostname)) ||
      origin.origin !== process.env.LAB_PREVIEW_ORIGIN) throw new Error('Preview origin must be loopback HTTP.');
  allowedOrigins.push(origin.origin);
}
const sessions = new Map<string, { principal: Identity; expiresAt: number }>();
type PageCursor = { principal: Identity; workspaceId: string; environmentId: string;
                    identity: string; createdAt: string; id: string; expiresAt: number };
const cursors = new Map<string, PageCursor>();
const MAX_BODY = 16384;
const schemas = new Schemas();
let validation201:Ocpp201Validation|undefined;
try{validation201=new Ocpp201Validation('.local/ocpp201-runtime/artifacts');}
catch{console.error('Selected internal OCPP 2.0.1 validator unavailable; its operations fail closed.');}
let deviceJournalValidation:Device201Validation|undefined;
try{if(validation201)deviceJournalValidation=new Device201Validation(validation201,'.','docs/standards/ocpp201-device-action-selection.json');}
catch{console.error('Selected retained device journal validation unavailable; its read fails closed.');}
// One in-process attachment to the existing original lease/factory/supervisor.
// No separate worker, actor recovery or SourceFixture fallback.
const deviceCommands=deviceJournalValidation?new OriginalDeviceCommandHost({database:withDatabase,validation:deviceJournalValidation,
 ...(process.env.EVLAB_LOCAL_START_DIAGNOSTICS==='1'?{onStartupDenied:fixedStartupDiagnosticEmitter(line=>{console.error(line);})}:{})}):undefined;
const workerId = randomUUID();
if (process.env.LAB_RUNNER !== 'off') startRunner(schemas, workerId,validation201?job=>executeRun201(job,validation201!,assertCurrentOperation201):undefined);
if (process.env.LAB_RUNNER !== 'off') startDeploymentWorker();
if (process.env.LAB_RETENTION !== 'off') startRetention();
if (!developmentAuth && process.env.LAB_SCHEDULER !== 'off') startScheduler(schemas);
if(!developmentAuth&&process.env.LAB_WEBHOOK_WORKER!=='off')startWebhookWorker();
if(process.env.LAB_ASSISTANT_RUNNER!=='off')startAssistant(workerId);

function send(response: ServerResponse, status: number, value: unknown, requestId: string): void {
  const contractResponse=response as ServerResponse & {labOperation?:Operation;labScopeBase?:string};
  const content=JSON.stringify(value);
  // Actual entity bytes emitted below: no wrapper, newline, compression or partial send.
  if(contractResponse.labOperation&&['deviceResults201.journal','traceImports.get','traceImports.export','traceImports.validateCreate','traceImports.projection','traceImports.reviewProjection','traceImports.exportProjection'].includes(contractResponse.labOperation.id)&&Buffer.byteLength(content,'utf8')>operationResponseBytes(contractResponse.labOperation.id,0))throw new ControlError(503,'DEVICE_JOURNAL_LIMIT','The complete document is unavailable.');
  if(contractResponse.labOperation)responseContract(contractResponse.labOperation,status,JSON.parse(content));
  if([201,202].includes(status) && contractResponse.labOperation && contractResponse.labScopeBase){
    const resource=value as {id?:string;revisionId?:string;record?:{id?:string}};const id=resource.id || resource.revisionId || (contractResponse.labOperation.id==='traceImports.validateCreate'?resource.record?.id:undefined);
    if(id&&contractResponse.labOperation.id==='fleetDeployments.create')response.setHeader('Location',contractResponse.labScopeBase+'/fleet/deployments/'+encodeURIComponent(id));
    else if(id&&contractResponse.labOperation.id==='deviceTests201.create')response.setHeader('Location',contractResponse.labScopeBase+'/ocpp201-device/runs/'+encodeURIComponent(id));
    else if(id&&contractResponse.labOperation.id.startsWith('deviceControls201.'))response.setHeader('Location',contractResponse.labScopeBase+'/ocpp201-device/runs/'+encodeURIComponent(String((value as {runId:string}).runId)));
    else if(id&&contractResponse.labOperation.id==='devicePlans201.create')response.setHeader('Location',contractResponse.labScopeBase+'/ocpp201-device/plans/'+encodeURIComponent(id));
    else if(id)response.setHeader('Location',contractResponse.labScopeBase+'/'+(contractResponse.labOperation.path.startsWith('ocpp201/')?contractResponse.labOperation.path.split('/').slice(0,2).join('/'):contractResponse.labOperation.id==='modelcatalog.create'?'models':contractResponse.labOperation.id==='sessioncost.create'?'session-cost-estimates':contractResponse.labOperation.path.split('/')[0])+'/'+encodeURIComponent(id));
  }
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Request-Id', requestId);
  response.end(content);
}

function principal(request: IncomingMessage): Identity {
  const cookie = String(request.headers.cookie || '').split(';')
    .map(value => value.trim()).find(value => value.startsWith('evlab_dev='));
  const token = cookie ? cookie.slice('evlab_dev='.length) : '';
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    sessions.delete(token);
    throw new ControlError(401, 'UNAUTHENTICATED', 'Select a local development identity.');
  }
  return session.principal;
}

function boundary(request: IncomingMessage): void {
  if (!allowedHosts.includes(String(request.headers.host || ''))) {
    throw new ControlError(403, 'ACCESS_DENIED', 'Unexpected Host.');
  }
  const address = request.socket.remoteAddress || '';
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)) {
    throw new ControlError(403, 'ACCESS_DENIED', 'Local access only.');
  }
  const origin = String(request.headers.origin || '');
  if (origin && !allowedOrigins.includes(origin)) throw new ControlError(403, 'ACCESS_DENIED', 'Unexpected Origin.');
  if (!['GET', 'HEAD'].includes(String(request.method)) && !allowedOrigins.includes(origin) && !String(request.headers.authorization || '').startsWith('Bearer ')) {
    throw new ControlError(403, 'ACCESS_DENIED', 'A local same-origin request is required.');
  }
}

function body(request: IncomingMessage): Promise<unknown> {
  const typed=request as IncomingMessage & {labOperation?:Operation;labBody?:Promise<unknown>};
  if(typed.labBody)return typed.labBody;
  if (String(request.headers['content-type'] || '').split(';')[0].trim() !== 'application/json') {
    return Promise.reject(new ControlError(415, 'VALIDATION_FAILED', 'Use application/json.'));
  }
  typed.labBody=new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    const mcp=request.url==='/mcp';
    const maxBody=operationRequestBytes(typed.labOperation?.id||'',mcp?66560:typed.labOperation?.path.startsWith('ocpp201/')?65536:typed.labOperation?.id==='protocol.validate'?OCPP_LIMITS.frameBytes+1024:MAX_BODY);
    let failed = false;
    request.on('data', chunk => {
      if (failed) return;
      const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8');
      bytes += data.length;
      if (bytes > maxBody) { failed = true; reject(new ControlError(413, 'VALIDATION_FAILED', 'Request body too large.')); }
      else chunks.push(data);
    });
    request.on('end', () => {
      if (failed) return;
      let input:unknown;
      try { input=JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { reject(new ControlError(400, 'VALIDATION_FAILED', 'Invalid JSON.'));return; }
      try{
        if(mcp&&bytes>MAX_BODY){
          const message=input as any;
          if(message?.method!=='tools/call'||message?.params?.name!=='protocol201_validate'||Buffer.byteLength(JSON.stringify(message.params.arguments?.body)??'','utf8')>65536)
            throw new ControlError(413,'VALIDATION_FAILED','Request body too large.');
        }
        if(typed.labOperation)bodyContract(typed.labOperation,input);resolve(input);
      }catch(error){reject(error);}
    });
    request.on('error', () => reject(new ControlError(400, 'VALIDATION_FAILED', 'Request could not be read.')));
  });
  return typed.labBody;
}

async function handle(request: IncomingMessage, response: ServerResponse, requestId: string): Promise<void> {
  boundary(request);
  const url = new URL(request.url || '/', `http://127.0.0.1:${port}`);
  try{
    const segments=url.pathname.split('/').map(part=>decodeURIComponent(part));
    if(segments.some(part=>/[\/\\\u0000-\u001f\u007f]/.test(part)))throw new Error('invalid segment');
    url.pathname=segments.join('/');
  }catch{throw new ControlError(400,'VALIDATION_FAILED','Invalid resource path encoding.');}
  if (request.method === 'GET' && url.pathname === '/health/live') {
    send(response, 200, { mode: 'local', runtime: 'Perry', protocolExecution: 'Internal OCPP 1.6J subset',
      runnerEnabled: process.env.LAB_RUNNER !== 'off' }, requestId); return;
  }
  if (request.method === 'GET' && url.pathname === '/health/ready') {
    const ready = await withDatabase(async client =>
      (await client.query(`SELECT to_regclass('evlab.workspaces') IS NOT NULL
        AND to_regclass('evlab.runs') IS NOT NULL AND to_regclass('evlab.frames') IS NOT NULL
        AND (SELECT count(*) FROM evlab.schema_migrations WHERE name IN ('003_runs.sql','004_local_suite.sql','005_local_exports.sql','006_operations.sql','007_identity.sql','008_membership.sql','009_account_security.sql','010_developer_credentials.sql','011_catalog_and_sites.sql','012_run_events.sql','013_run_schedules.sql','014_credential_operations.sql','015_run_integrity.sql','016_event_replay.sql','017_event_metadata_ownership.sql','018_typed_run_events.sql','019_workspace_lifecycle.sql','020_assistant_jobs.sql','021_schedule_scope.sql','022_authority_lifecycle.sql','023_internal_targets.sql','024_workload_reservations.sql','025_fenced_run_mutations.sql','026_evidence_redaction.sql','027_retention_artifacts.sql','028_model_revisions.sql','029_wire_provenance.sql','030_reference_fixtures.sql','031_station_connections.sql','032_cancelled_connection_readiness.sql','033_assertion_classification.sql','034_run_termination.sql','035_trace_snapshots.sql','036_public_enquiries.sql','037_developer_authorizations.sql','038_ci_triggers.sql','039_result_webhooks.sql','040_original_case_reviews.sql','041_site_lifecycle.sql','042_original_model_catalog.sql','043_synthetic_authorization_catalog.sql','044_original_test_tariffs.sql','045_ocpp_event_journals.sql','046_ocpp_frame_context.sql','047_ocpp_execution_checkpoints.sql','048_ocpp_assertion_sources.sql','049_ocpp_terminal_inventory.sql','050_device_journal_read.sql','051_offline_trace_imports.sql','052_offline_trace_payloads.sql','053_assistant_history.sql','054_fleet_deployment.sql'))=52 AS ready`)).rows[0].ready);
    send(response, ready ? 200 : 503, { ready, mode: 'local' }, requestId); return;
  }
  if (url.pathname==='/api/public/enquiries/config' && request.method==='GET') {
    if(url.search)throw new ControlError(400,'VALIDATION_FAILED','No query fields are accepted.');
    send(response,200,enquiryAvailability(),requestId);return;
  }
  if (url.pathname==='/api/public/enquiries' && request.method==='POST') {
    if(!allowedOrigins.includes(String(request.headers.origin || '')))throw new ControlError(403,'ACCESS_DENIED','Use the same-origin enquiry form.');
    if(url.search)throw new ControlError(400,'VALIDATION_FAILED','No query fields are accepted.');
    const result=await submitEnquiry(await body(request),request.headers['idempotency-key']);
    send(response,result.status,result.value,requestId);return;
  }
  if (request.method === 'GET' && url.pathname === '/api/auth/config') {
    send(response, 200, publicAuthConfig(), requestId); return;
  }
  if(url.pathname.startsWith('/api/developer/')){
    response.setHeader('Referrer-Policy','no-referrer');
    if(developmentAuth)throw new ControlError(403,'REAL_ACCOUNT_REQUIRED','CLI browser authorization requires real local accounts.');
    if(url.search)throw new ControlError(400,'VALIDATION_FAILED','No query fields are accepted.');
    if(request.method==='POST'&&url.pathname==='/api/developer/requests'){
      send(response,201,await createAuthorization(await body(request),process.env.LAB_PREVIEW_ORIGIN||'http://127.0.0.1:8787'),requestId);return;
    }
    if(request.method==='POST'&&url.pathname==='/api/developer/token'){
      send(response,200,await exchangeAuthorization(await body(request),requestId),requestId);return;
    }
  }
  if (url.pathname.startsWith('/api/dev/') && !developmentAuth) throw new ControlError(404, 'NOT_FOUND', 'Resource not found.');
  if (request.method === 'POST' && url.pathname === '/api/dev/session') {
    const identity = localIdentity(await body(request));
    const token = randomUUID();
    sessions.set(token, { principal: identity, expiresAt: Date.now() + 3600000 });
    response.setHeader('Set-Cookie', `evlab_dev=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600`);
    send(response, 200, { identity, mode: 'local' }, requestId); return;
  }
  const account: Account | null = developmentAuth ? null : String(request.headers.authorization || '').startsWith('Bearer evlab_') ? await credentialAccount(request) : await authenticate(request);
  const identity = account ? account.principal : principal(request);
  if(url.pathname.startsWith('/v1/'))clientRevision(request.headers);
  if (account) authorizeCredential(account,String(request.method),url.pathname);
  const developerRequest=/^\/api\/developer\/requests\/([a-f0-9-]{36})$/.exec(url.pathname);
  if(developerRequest&&account){
    if(request.method==='GET'){send(response,200,await inspectAuthorization(account,developerRequest[1]),requestId);return;}
    if(request.method==='POST'){send(response,200,await decideAuthorization(account,developerRequest[1],await body(request),requestId),requestId);return;}
  }
  if(account&&request.method==='POST'&&url.pathname==='/api/developer/logout'){
    send(response,200,await logoutConnection(account,await body(request),requestId),requestId);return;
  }
  if (url.pathname==='/mcp') {
    if (!account) throw new ControlError(403,'ACCESS_DENIED','Real account developer credentials are required.');
    if (request.method!=='POST') {response.setHeader('Allow','POST');send(response,405,{message:'Server-to-client SSE is not offered.'},requestId);return;}
    const accept=String(request.headers.accept || '');
    if (!accept.includes('application/json') || !accept.includes('text/event-stream')) throw new ControlError(406,'NOT_ACCEPTABLE','Accept application/json and text/event-stream.');
    const rpc=await mcpMessage(request,port,account,await body(request));
    if (rpc.value===undefined) {response.statusCode=rpc.status;response.setHeader('Cache-Control','no-store');response.end();return;}
    send(response,rpc.status,rpc.value,requestId);return;
  }
  if (request.method==='GET' && url.pathname==='/v1/catalog') {send(response,200,catalog(),requestId);return;}
  if(request.method==='POST' && url.pathname==='/api/auth/browser-session'){
    if(!account)throw new ControlError(403,'REAL_ACCOUNT_REQUIRED','Use real account access.');
    const input=requireObject(await body(request));if(Object.keys(input).length)throw new ControlError(400,'VALIDATION_FAILED','Use an empty object.');
    response.setHeader('Set-Cookie',browserSession(request,account));send(response,200,{authenticated:true},requestId);return;
  }
  if(request.method==='POST' && url.pathname==='/api/auth/logout'){
    clearBrowserSession(request,account);response.setHeader('Set-Cookie','evlab_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');send(response,200,{signedOut:true},requestId);return;
  }
  if (request.method === 'GET' && url.pathname === '/api/auth/session') {
    send(response, 200, account ? { identity, name: account.name, email: account.email, acr: account.acr, mfaPreferred: account.mfaPreferred, mode: 'keycloak' } : { identity, name: identity, mode: 'development' }, requestId); return;
  }
  if (request.method === 'PATCH' && url.pathname === '/api/auth/preferences') {
    if (!account) throw new ControlError(403,'REAL_ACCOUNT_REQUIRED','A real account is required.');
    send(response,200,await accountPreferences(account,await body(request)),requestId); return;
  }
  if (request.method === 'POST' && url.pathname === '/v1/organizations') {
    if (!account) throw new ControlError(403, 'REAL_ACCOUNT_REQUIRED', 'Organization onboarding requires a real account.');
    send(response, 201, await onboard(account, await body(request), idempotencyKey(request.headers['idempotency-key'] as string | undefined), requestId), requestId); return;
  }
  if (request.method === 'GET' && url.pathname === '/api/dev/session') {
    send(response, 200, { identity, mode: 'local' }, requestId); return;
  }
  if (request.method === 'POST' && url.pathname === '/api/dev/logout') {
    const cookie = String(request.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('evlab_dev='));
    if (cookie) sessions.delete(cookie.slice('evlab_dev='.length));
    response.setHeader('Set-Cookie', 'evlab_dev=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    send(response, 200, { signedOut: true, mode: 'local' }, requestId); return;
  }
  if (request.method === 'POST' && url.pathname === '/v1/invitations/accept') {
    if (!account) throw new ControlError(403,'REAL_ACCOUNT_REQUIRED','Sign in with a real account.');
    send(response, 200, await acceptInvite(account, await body(request), requestId), requestId); return;
  }
  await withDatabase(async client => {
    if (request.method === 'GET' && url.pathname === '/v1/workspaces') {
      const result = await client.query(`SELECT DISTINCT ON (w.id) w.id,w.name,m.role,w.organization_id AS "organizationId",o.name AS "organizationName",
        e.id AS "environmentId",e.name AS "environmentName" FROM evlab.workspaces w
        JOIN evlab.members m ON m.workspace_id=w.id JOIN evlab.environments e ON e.workspace_id=w.id
        JOIN evlab.projects p ON p.workspace_id=e.workspace_id AND p.id=e.project_id
        LEFT JOIN evlab.organizations o ON o.id=w.organization_id
        WHERE m.identity=$1 AND m.active=true AND e.archived_at IS NULL AND p.archived_at IS NULL
        AND ($2::text IS NULL OR (w.id=$2 AND e.id=$3)) ORDER BY w.id,(e.id='local') DESC,e.id`, [identity,account?.credential?.workspaceId || null,account?.credential?.environmentId || null]);
      const items=[];
      for(const row of result.rows){
        const environments=(await client.query(`SELECT e.id,e.name,e.project_id AS "projectId",p.name AS "projectName"
          FROM evlab.environments e JOIN evlab.projects p ON p.workspace_id=e.workspace_id AND p.id=e.project_id
          WHERE e.workspace_id=$1 AND e.archived_at IS NULL AND p.archived_at IS NULL AND ($2::text IS NULL OR e.id=$2)
          ORDER BY (e.id='local') DESC,e.created_at,e.id`,[row.id,account?.credential?.environmentId || null])).rows;
        items.push({...row,environments,...(account?.credential?{role:row.role==='Viewer' || account.credential.roleCeiling==='Viewer'?'Viewer':'Operator'}:{})});
      }
      send(response, 200, { items, nextCursor: null }, requestId); return;
    }
    const management=/^\/v1\/workspaces\/([^/]+)\/(projects|environments)(?:\/([^/]+))?$/.exec(url.pathname);
    // Environment details retain the existing environment-scoped route below.
    if(management && !(management[2]==='environments' && management[3] && request.method==='GET')){
      if(account?.credential)throw new ControlError(403,'ACCESS_DENIED','Use a human workspace account.');
      const managedScope=await verifyScope(client,identity,management[1],'local',account?.acr,account?.authority);
      if(url.searchParams.size)throw new ControlError(400,'VALIDATION_FAILED','Workspace administration does not accept query parameters.');
      const kind=management[2] as 'projects'|'environments';
      if(request.method==='GET' && !management[3]){send(response,200,await workspaceInventory(client,managedScope),requestId);return;}
      if(request.method==='GET' && kind==='projects' && management[3]){send(response,200,await projectDetail(client,managedScope,management[3]),requestId);return;}
      if(request.method==='POST' && !management[3] || request.method==='PATCH' && management[3]){
        const key=request.method==='POST'?idempotencyKey(request.headers['idempotency-key'] as string):'';
        const result=await workspaceMutation(client,managedScope,kind,await body(request),key,requestId,management[3]);
        if(request.method==='POST')response.setHeader('Location',`/v1/workspaces/${managedScope.workspaceId}/${kind}/${encodeURIComponent(result.id)}`);
        send(response,request.method==='POST'?201:200,result,requestId);return;
      }
      throw new ControlError(404,'NOT_FOUND','Resource not found.');
    }
    const route = /^\/v1\/workspaces\/([^/]+)\/environments\/([^/]+)(?:\/(.*))?$/.exec(url.pathname);
    if (!route) throw new ControlError(404, 'NOT_FOUND', 'Resource not found.');
    const scope = await verifyScope(client, identity, route[1], route[2], account?.acr, account?.authority);
    const suffix = route[3] || '';
    const operation=operationFor(String(request.method),suffix);
    if(operation){
      requestContract(operation,url,request.headers,request.rawHeaders);
      (request as IncomingMessage & {labOperation?:Operation}).labOperation=operation;
      const context=response as ServerResponse & {labOperation?:Operation;labScopeBase?:string};
      context.labOperation=operation;context.labScopeBase=`/v1/workspaces/${scope.workspaceId}/environments/${scope.environmentId}`;
    }
    if(operation?.id.startsWith('fleetDeployments.')){
      if(url.searchParams.size)throw new ControlError(400,'VALIDATION_FAILED','Fleet deployment does not accept query parameters.');
      const input=operation.body?await body(request):undefined;
      if(operation.body)bodyContract(operation,input);
      const id=suffix.split('/')[2];
      const action=operation.id.split('.')[1];
      let value: unknown;
      if(action==='preview')value=await previewDeployment(client,scope,input);
      else if(action==='create'){
        const data=input as {plan:unknown;fingerprint:string};
        value=await admitDeployment(client,scope,data.plan,data.fingerprint,idempotencyKey(request.headers['idempotency-key'] as string),requestId);
      }else if(action==='get')value=await deploymentDetail(client,scope,id);
      else if(action==='pause'||action==='resume'||action==='stop'||action==='retry'){
        value=await changeDeployment(client,scope,id,(input as {revision:number}).revision,action,requestId);
      }else throw new ControlError(404,'NOT_FOUND','Deployment operation not found.');
      send(response,operation.successStatus,value,requestId);return;
    }
    const history=historyOperation(String(request.method),suffix);
    if(history){
      if(!operation||operation.id!==history||url.searchParams.size)throw new ControlError(400,'VALIDATION_FAILED','Use the exact private conversation operation without query parameters.');
      if(account?.credential)throw new ControlError(403,'ACCESS_DENIED','Use a current human account for private conversations.');
      const input=operation.body?await body(request):undefined;if(operation.body)bodyContract(operation,input);
      else if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')throw new ControlError(400,'VALIDATION_FAILED','This conversation read accepts no body.');
      const result=await dispatchHistory(client,scope,String(request.method),suffix,input,operation.idempotency?idempotencyKey(request.headers['idempotency-key'] as string):'',requestId,operation.id);send(response,result.status,result.value,requestId);return;
    }
    const payloadOperation=tracePayloadOperation(String(request.method),suffix);
    if(payloadOperation){
      if(!operation||operation.id!==payloadOperation)throw new ControlError(404,'NOT_FOUND','Trace payload route not found.');
      // Current admission precedes reading raw bytes. The storage transaction
      // independently rechecks exact authority before any product commit.
      await tracePayloadAuthority(client,scope,payloadOperation);
      let input:unknown;
      try{
        input=operation.body?(payloadOperation==='traceImports.validateCreate'?await readValidatedTraceBody(request,process.env.LAB_MODE==='local'):await body(request)):undefined;
        if(operation.body)bodyContract(operation,input);
        else if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')throw new ControlError(400,'VALIDATION_FAILED','This trace operation accepts no body.');
        const match=String(request.headers['if-match']||''),revision=operation.headers?Number(match.slice(1,-1)):undefined;
        const pending=dispatchTracePayloads(client,scope,String(request.method),suffix,url,input,operation.idempotency?idempotencyKey(request.headers['idempotency-key'] as string):'',requestId,process.env.LAB_MODE==='local',revision);input=undefined;
        const result=await pending;
        if(result.filename)response.setHeader('Content-Disposition','attachment; filename="'+result.filename+'"');
        send(response,result.status,result.value,requestId);return;
      }finally{input=undefined;}
    }
    if(suffix==='trace-imports'||suffix.startsWith('trace-imports/')){
      const exact=traceImportOperation(String(request.method),suffix);
      if(!operation||operation.id!==exact)throw new ControlError(404,'NOT_FOUND','Trace import route not found.');
      const input=operation.body?await readTraceImportBody(request):undefined;
      if(operation.body)bodyContract(operation,input);
      else if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')throw new ControlError(400,'VALIDATION_FAILED','This trace operation accepts no body.');
      const match=String(request.headers['if-match']||''),revision=operation.headers?Number(match.slice(1,-1)):undefined;
      const result=await dispatchTraceImports(client,scope,String(request.method),suffix,url,input,operation.idempotency?idempotencyKey(request.headers['idempotency-key'] as string):'',requestId,revision);
      if(result.filename)response.setHeader('Content-Disposition','attachment; filename="'+result.filename+'"');
      send(response,result.status,result.value,requestId);return;
    }
    if(suffix==='ocpp201-device'||suffix.startsWith('ocpp201-device/')){
      if(operation&&operation.id!=='deviceResults201.journal'){
        if(!operation.path.startsWith('ocpp201-device/'))throw new ControlError(404,'NOT_FOUND','Device resource not found.');
        if(!operation.body&&(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0'))throw new ControlError(400,'VALIDATION_FAILED','This device read accepts no body.');
        const input=operation.body?await body(request):undefined,key=operation.idempotency?idempotencyKey(request.headers['idempotency-key'] as string):'';
        const result=await dispatchDeviceWorkflow(client,scope,operation,suffix,input,key,requestId,deviceJournalValidation,deviceCommands);send(response,result.status,result.value,requestId);return;
      }
      if(!operation||operation.id!=='deviceResults201.journal'||request.method!=='GET')throw new ControlError(404,'NOT_FOUND','Device journal not found.');
      if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')throw new ControlError(400,'VALIDATION_FAILED','The device journal read accepts no body.');
      const result=await dispatchDeviceJournal(client,scope,operation,suffix,deviceJournalValidation);
      response.setHeader('X-EVLab-Journal-Observed-At',result.lifecycle.observedAt);
      response.setHeader('X-EVLab-Journal-Expires-At',result.lifecycle.expiresAt);
      send(response,result.status,result.value,requestId);return;
    }
    if(suffix==='ocpp201'||suffix.startsWith('ocpp201/')){
      if(!operation||!operation.path.startsWith('ocpp201/'))throw new ControlError(404,'NOT_FOUND','Resource not found.');
      if(!validation201)throw new ControlError(503,'OCPP201_VALIDATOR_UNAVAILABLE','Selected internal OCPP 2.0.1 validation is unavailable.');
      const input=operation.body?await body(request):undefined;
      const revision=operation.headers?Number(String(request.headers['if-match']).slice(1,-1)):undefined;
      const key=operation.idempotency?idempotencyKey(request.headers['idempotency-key'] as string):'';
      const result=await dispatchHttp201(client,scope,operation,suffix,input,key,requestId,revision,validation201);
      if(result.filename)response.setHeader('Content-Disposition','attachment; filename="'+result.filename+'"');
      send(response,result.status,result.value,requestId);return;
    }
    const investigationRoute=/^stations\/([A-Za-z0-9-]{1,64})\/investigation$/.exec(suffix);
    if(request.method==='GET' && investigationRoute){send(response,200,await stationInvestigation(client,scope,investigationRoute[1]),requestId);return;}
    for(const pair of [['test-tariffs','Tariff'],['test-tariff-associations','Association']] as const){
      const [collection,kind]=pair;
      if(suffix===collection && request.method==='GET'){send(response,200,await testPrices(client,scope,url,kind),requestId);return;}
      if(kind==='Tariff' && request.method==='POST' && [collection+'/validate',collection+'/preview'].includes(suffix)){send(response,200,await validateTestPrice(client,scope,await body(request),suffix.endsWith('/preview')),requestId);return;}
      if(suffix===collection && request.method==='POST'){send(response,201,await saveTestPrice(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId,kind),requestId);return;}
      const route=new RegExp('^'+collection+'/([A-Za-z0-9][A-Za-z0-9@_.-]{0,127})(?:/(revisions|retire))?$').exec(suffix);
      if(route && request.method==='GET' && !route[2]){send(response,200,await testPrices(client,scope,url,kind,route[1]),requestId);return;}
      if(route && request.method==='POST' && route[2]==='revisions'){send(response,201,await saveTestPrice(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId,kind,route[1]),requestId);return;}
      if(route && request.method==='POST' && route[2]==='retire'){send(response,200,await retireTestPrice(client,scope,route[1],await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId,kind),requestId);return;}
    }
    const costSessionRoute=/^session-history\/([A-Za-z0-9][A-Za-z0-9@_.-]{0,127})\/(cost-preview|cost-estimates)$/.exec(suffix);
    if(costSessionRoute){
      if(url.searchParams.size)throw new ControlError(400,'VALIDATION_FAILED','Test-cost operations use the exact complete session attempt; chart range/query fields are not accepted.');
      if(request.method==='POST' && costSessionRoute[2]==='cost-preview'){send(response,200,await sessionCostPreview(client,scope,costSessionRoute[1],await body(request),schemas),requestId);return;}
      if(request.method==='POST' && costSessionRoute[2]==='cost-estimates'){send(response,201,await saveSessionCost(client,scope,costSessionRoute[1],await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId,schemas),requestId);return;}
      if(request.method==='GET' && costSessionRoute[2]==='cost-estimates'){send(response,200,await sessionCostList(client,scope,costSessionRoute[1]),requestId);return;}
    }
    const costDetailRoute=/^session-cost-estimates\/([A-Za-z0-9][A-Za-z0-9@_.-]{0,127})(\/export)?$/.exec(suffix);
    if(costDetailRoute && request.method==='GET'){
      if(url.searchParams.size)throw new ControlError(400,'VALIDATION_FAILED','Saved cost detail and export have no range/query parameters.');
      const value=await sessionCostDetail(client,scope,costDetailRoute[1],!!costDetailRoute[2],requestId);
      if(costDetailRoute[2])response.setHeader('Content-Disposition','attachment; filename="test-cost-'+value.id+'.json"');send(response,200,value,requestId);return;
    }
    if(request.method==='GET' && suffix==='authorization-catalogs'){send(response,200,await authorizationCatalog(client,scope,url),requestId);return;}
    if(request.method==='POST' && suffix==='authorization-catalogs/validate'){send(response,200,await validateAuthorization(client,scope,await body(request)),requestId);return;}
    if(request.method==='POST' && suffix==='authorization-catalogs'){send(response,201,await saveAuthorization(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId),requestId);return;}
    const authorizationRoute=/^authorization-catalogs\/([A-Za-z0-9][A-Za-z0-9@_.-]{0,127})(\/revisions)?$/.exec(suffix);
    if(authorizationRoute && request.method==='GET' && !authorizationRoute[2]){send(response,200,await authorizationCatalog(client,scope,url,authorizationRoute[1]),requestId);return;}
    if(authorizationRoute && request.method==='POST' && authorizationRoute[2]){send(response,201,await saveAuthorization(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId,authorizationRoute[1]),requestId);return;}
    const authorizationRunRoute=/^runs\/([A-Za-z0-9-]{1,64})\/authorization$/.exec(suffix);
    if(authorizationRunRoute && request.method==='GET'){send(response,200,await authorizationState(client,scope,authorizationRunRoute[1]),requestId);return;}
    if(request.method==='GET' && suffix==='inventory/stations'){send(response,200,await fleetInventory(client,scope,url),requestId);return;}
    if(request.method==='GET' && suffix==='cases'){send(response,200,caseCatalog(),requestId);return;}
    const caseHistory=/^cases\/([A-Za-z0-9-]{1,64})\/results$/.exec(suffix);
    if(request.method==='GET' && caseHistory){send(response,200,await caseResults(client,scope,caseHistory[1]),requestId);return;}
    const caseReview=/^runs\/([a-f0-9-]{36})\/case-review(\/withdraw)?$/.exec(suffix);
    if(caseReview){if(!account || account.credential)throw new ControlError(403,'CASE_REVIEWER_REQUIRED','Use a real human Administrator account with MFA.');if(request.method!=='POST' || url.searchParams.size)throw new ControlError(400,'VALIDATION_FAILED','Use a bounded case review POST without query parameters.');send(response,201,await recordCaseReview(client,scope,caseReview[1],await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId,!!caseReview[2]),requestId);return;}
    if(request.method==='GET' && suffix==='assistant/status'){send(response,200,assistantStatus(),requestId);return;}
    if(request.method==='POST' && suffix==='assistant/jobs'){
      const result=await createAssistantJob(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId);
      response.setHeader('Location',`/v1/workspaces/${scope.workspaceId}/environments/${scope.environmentId}/assistant/jobs/${result.id}`);
      send(response,202,result,requestId);return;
    }
    const assistantRoute=/^assistant\/jobs\/([0-9a-f-]{36})(\/cancel)?$/.exec(suffix);
    if(assistantRoute && request.method==='GET' && !assistantRoute[2]){send(response,200,await getAssistantJob(client,scope,assistantRoute[1]),requestId);return;}
    if(assistantRoute && request.method==='POST' && assistantRoute[2]){send(response,200,await cancelAssistantJob(client,scope,assistantRoute[1],requestId),requestId);return;}
    if(suffix==='webhooks'||/^webhooks\/(?:events\/)?[a-f0-9-]{36}$/.test(suffix)){
      if(!account||account.credential)throw new ControlError(403,'WEBHOOK_ADMIN_REQUIRED','Use a real human Administrator account with MFA.');
      if(url.searchParams.size)throw new ControlError(400,'VALIDATION_FAILED','Result delivery administration does not accept queries.');
      if(suffix==='webhooks'&&request.method==='GET'){send(response,200,await webhookList(client,scope),requestId);return;}
      if(suffix==='webhooks'&&request.method==='POST'){send(response,201,await createWebhook(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId),requestId);return;}
      if(suffix.startsWith('webhooks/events/')&&request.method==='GET'){send(response,200,await webhookEvent(client,scope,suffix.slice(16)),requestId);return;}
      if(!suffix.startsWith('webhooks/events/')&&suffix!=='webhooks'&&request.method==='PATCH'){send(response,200,await changeWebhook(client,scope,suffix.slice(9),await body(request),requestId),requestId);return;}
      throw new ControlError(404,'NOT_FOUND','Result delivery route unavailable.');
    }
    if(request.method==='GET' && suffix==='schedules'){send(response,200,await scheduleList(client,scope),requestId);return;}
    if(request.method==='POST' && suffix==='schedules'){send(response,201,await createSchedule(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId),requestId);return;}
    const scheduleRoute=/^schedules\/([A-Za-z0-9-]{36})$/.exec(suffix);
    if(request.method==='PATCH' && scheduleRoute){send(response,200,await toggleSchedule(client,scope,scheduleRoute[1],await body(request),requestId),requestId);return;}
    const eventRoute=/^runs\/([A-Za-z0-9-]{1,64})\/events$/.exec(suffix);
    if(request.method==='GET' && (suffix==='events' || eventRoute)){
      const last=request.headers['last-event-id'];
      if(last && !url.searchParams.has('cursor') && !url.searchParams.has('after'))url.searchParams.set('cursor',String(last));
      const result=await eventPage(client,scope,url,eventRoute?.[1]);
      if(String(request.headers.accept || '').includes('text/event-stream')){
        responseContract(operation!,200,JSON.parse(JSON.stringify(result)));
        response.statusCode=200;response.setHeader('Content-Type','text/event-stream; charset=utf-8');
        response.setHeader('Cache-Control','no-store');response.setHeader('X-Request-Id',requestId);
        response.end('retry: 1000\nid: '+result.nextCursor+'\nevent: batch\ndata: '+JSON.stringify(result)+'\n\n');
      }else send(response,200,result,requestId);
      return;
    }
    const operationRoute=/^operations\/([A-Za-z0-9-]{1,64})$/.exec(suffix);
    if(request.method==='GET' && operationRoute){
      const run=await getRun(client,scope,operationRoute[1]);
      const state=run.state==='Queued'?'Pending':run.state==='Running'?'Running':run.state==='Passed'?'Succeeded':run.state==='TimedOut'?'TimedOut':run.state==='Cancelled'?'Cancelled':'Failed';
      send(response,200,{id:run.id,state,terminal:!['Queued','Running'].includes(run.state),runId:run.id,outcome:run.state,cleanup:run.cleanup,gate:run.gate,
        resultUrl:`/v1/workspaces/${scope.workspaceId}/environments/${scope.environmentId}/runs/${run.id}`},requestId);return;
    }
    if(request.method==='GET' && suffix==='analytics'){send(response,200,await analytics(client,scope),requestId);return;}
    if(request.method==='GET' && suffix==='session-history'){send(response,200,await sessionHistory(client,scope,url),requestId);return;}
    const sessionHistoryRoute=/^session-history\/([A-Za-z0-9][A-Za-z0-9@_.-]{0,127})(\/export)?$/.exec(suffix);
    if(request.method==='GET' && sessionHistoryRoute){send(response,200,await sessionHistory(client,scope,url,sessionHistoryRoute[1],!!sessionHistoryRoute[2],requestId),requestId);return;}
    if(request.method==='GET' && suffix==='sessions'){send(response,200,await sessionEvidence(client,scope),requestId);return;}
    if(request.method==='GET' && suffix==='model-catalog'){send(response,200,await modelCatalog(client,scope,url),requestId);return;}
    const modelCatalogRoute=/^model-catalog\/([A-Za-z0-9-]{1,64})(\/models)?$/.exec(suffix);
    if(modelCatalogRoute && !modelCatalogRoute[2] && request.method==='GET'){send(response,200,await modelCatalog(client,scope,url,modelCatalogRoute[1]),requestId);return;}
    if(modelCatalogRoute && modelCatalogRoute[2] && request.method==='POST'){send(response,201,await materializeCatalogModel(client,scope,modelCatalogRoute[1],await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId),requestId);return;}
    if(request.method==='POST' && suffix==='models'){send(response,201,await saveModel(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId),requestId);return;}
    const modelRoute=/^models\/([A-Za-z0-9][A-Za-z0-9@_.-]{0,127})(?:\/(revisions))?$/.exec(suffix);
    if(modelRoute){if(request.method==='GET' && !modelRoute[2]){send(response,200,await models(client,scope,modelRoute[1]),requestId);return;}if(request.method==='POST' && modelRoute[2]){send(response,201,await saveModel(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId,modelRoute[1]),requestId);return;}}
    if(request.method==='GET' && suffix==='sites'){send(response,200,await sitePage(client,scope,url),requestId);return;}
    if(request.method==='POST' && suffix==='sites'){send(response,201,await createSite(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId),requestId);return;}
    if(request.method==='POST' && suffix==='suites/validate'){
      const definition=suiteInput(await body(request)),resolved=resolveSuite(definition);
      send(response,200,{valid:true,definition,defaultInputs:resolved.inputs,expandedCases:resolved.expandedCases,persisted:false,dispatched:false},requestId);return;
    }
    const suiteRoute=/^suites\/([A-Za-z0-9][A-Za-z0-9@_.-]{0,127})(?:\/(revisions))?$/.exec(suffix);
    if(suiteRoute){if(request.method==='GET' && !suiteRoute[2]){const row=(await client.query(`SELECT revision_id AS "revisionId",name,definition,series_id AS "seriesId",revision,parent_revision_id AS "parentRevisionId",created_at AS "createdAt" FROM evlab.suites WHERE workspace_id=$1 AND environment_id=$2 AND revision_id=$3 AND ${legacySuiteSql('suites')}`,[scope.workspaceId,scope.environmentId,suiteRoute[1]])).rows[0];if(!row)throw new ControlError(404,'NOT_FOUND','Suite revision not found.');send(response,200,row,requestId);return;}if(request.method==='POST' && suiteRoute[2]){send(response,201,await createSuite(client,scope,suiteInput(await body(request)),idempotencyKey(request.headers['idempotency-key'] as string),requestId,suiteRoute[1]),requestId);return;}}
    if(request.method==='POST' && suffix==='stations/site-assignment'){send(response,200,await assignSite(client,scope,await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId),requestId);return;}
    const siteRoute=/^sites\/([A-Za-z0-9-]{1,64})(\/favorite)?$/.exec(suffix);
    if(siteRoute){
      if(siteRoute[2]){if(!account || account.credential)throw new ControlError(403,'HUMAN_PREFERENCE_REQUIRED','Use your human account for personal favorites.');if(request.method!=='POST' || url.searchParams.size)throw new ControlError(400,'VALIDATION_FAILED','Use a personal preference POST without query fields.');send(response,200,await setSiteFavorite(client,scope,siteRoute[1],await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId),requestId);return;}
      if(request.method==='GET'){send(response,200,await sitePage(client,scope,url,siteRoute[1]),requestId);return;}
      if(request.method==='PATCH'){send(response,200,await changeSite(client,scope,siteRoute[1],await body(request),idempotencyKey(request.headers['idempotency-key'] as string),requestId),requestId);return;}
    }
    if(request.method==='PATCH' && /^stations\/[A-Za-z0-9-]{1,64}$/.test(suffix)){send(response,200,await updateStation(client,scope,suffix.slice(9),await body(request),requestId),requestId);return;}
    if (request.method==='GET' && suffix==='credentials') { send(response,200,await credentialList(client,scope),requestId);return; }
    if (request.method==='POST' && suffix==='credentials') { send(response,201,await credentialChange(client,scope,await body(request),requestId),requestId);return; }
    const credentialRoute=/^credentials\/([A-Za-z0-9-]{36})\/(rotate|revoke)$/.exec(suffix);
    if (request.method==='POST' && credentialRoute) {send(response,200,await credentialChange(client,scope,await body(request),requestId,credentialRoute[1],credentialRoute[2]==='revoke'),requestId);return;}
    if (request.method === 'GET' && suffix === 'members') { send(response, 200, await team(client,scope),requestId); return; }
    if (request.method === 'POST' && suffix === 'invitations') { send(response, 201, await invite(client,scope,await body(request),requestId),requestId); return; }
    const memberRoute = /^members\/([A-Za-z0-9-]{1,64})$/.exec(suffix);
    if (request.method === 'PATCH' && memberRoute) { send(response,200,await changeMember(client,scope,memberRoute[1],await body(request),requestId),requestId); return; }
    const invitationRoute = /^invitations\/([A-Za-z0-9-]{1,64})\/revoke$/.exec(suffix);
    if (request.method === 'POST' && invitationRoute) {
      const input = requireObject(await body(request));
      if (Object.keys(input).length) throw new ControlError(400,'VALIDATION_FAILED','Use an empty object.');
      send(response,200,await revokeInvite(client,scope,invitationRoute[1],requestId),requestId); return;
    }
    if (request.method === 'GET' && suffix === 'traces') {
      send(response, 200, await searchTraces(client, scope, url), requestId); return;
    }
    if (request.method === 'GET' && suffix === 'health') {
      send(response, 200, await healthSnapshot(client, scope, workerId, process.env.LAB_RUNNER !== 'off'), requestId); return;
    }
    if (request.method === 'GET' && suffix === 'retention') {
      send(response, 200, await retentionStatus(client, scope, process.env.LAB_RETENTION !== 'off'), requestId); return;
    }
    if (request.method === 'POST' && suffix === 'retention/sweep') {
      const input = requireObject(await body(request));
      if (Object.keys(input).length) throw new ControlError(400, 'VALIDATION_FAILED', 'Retention uses the fixed approved policy and an empty object.');
      send(response, 200, await sweepRetention(client, scope, requestId), requestId); return;
    }
    if (request.method === 'GET' && suffix === '') {
      const names = (await client.query(`SELECT w.name AS workspace,e.name AS environment,e.project_id AS "projectId",e.revision,e.created_at AS "createdAt" FROM evlab.workspaces w JOIN evlab.environments e ON e.workspace_id=w.id WHERE w.id=$1 AND e.id=$2`,[scope.workspaceId,scope.environmentId])).rows[0];
      const selected201=await capability201(client,scope,validation201,process.env.LAB_RUNNER!=='off',request.headers['x-evlab-api-revision']===CATALOG_REVISION);
      const deviceJournal=await deviceJournalCapability(client,scope,deviceJournalValidation);
      send(response, 200, { workspaceName: names.workspace, environmentName: names.environment, authMode: developmentAuth ? 'development' : 'keycloak', workspaceId: scope.workspaceId, environmentId: scope.environmentId,
        projectId:names.projectId,revision:names.revision,createdAt:names.createdAt,role: scope.role, mode: 'local', protocolExecution: 'Internal OCPP 1.6J subset',
        runnerEnabled: process.env.LAB_RUNNER !== 'off',ocpp201:selected201,deviceJournal,supportsCaseCatalog:true,supportsFleetInventory:true,supportsSessionHistory:true,supportsModelCatalog:true,supportsStationInvestigation:true,supportsAuthorizationCatalog:true,supportsTestTariffs:true,supportsEmptySelection:true,supportsTraceSnapshots:true,supportsHealthObservations:true,supportsReportManifests:true,supportsOfflineForms:true,supportsTracePayloadValidation:true, canExport: (!account?.credential || account.credential.scopes.includes('export') && account.credential.operations.includes('runs.report')) && await mayExport(client, scope) }, requestId); return;
    }
    if(request.method==='GET' && suffix==='protocol/actions'){
      send(response,200,{revision:OFFLINE_FORM_REVISION,exampleRevision:OFFLINE_EXAMPLE_REVISION,baseline:BASELINE,offline:true,behavioralQualification:false,
        executionActions:['BootNotification','Heartbeat','StatusNotification','Authorize','StartTransaction','MeterValues','StopTransaction'],items:schemas.offlineForms()},requestId);return;
    }
    if (request.method === 'POST' && suffix === 'protocol/validate') {
      const input = requireObject(await body(request));
      if (Object.keys(input).some(key => !['frame', 'action'].includes(key))) {
        throw new ControlError(400, 'VALIDATION_FAILED', 'Use frame and optional response action only.');
      }
      let validationReference:any=null;
      try {
        const frame = parseFrame(JSON.stringify(input.frame));
        const action = frame[0] === 2 ? frame[2] : frame[0]===4?'':input.action;
        if (typeof action !== 'string' || frame[0]!==4 && !/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(action)) {
          throw new ProtocolFault('FormationViolation', 'Responses require their original action.');
        }
        validationReference=schemas.reference(action,frame[0]);
        const diagnostic=frame[0]===4?{items:[],count:0,truncated:false}:schemas.diagnostics(action,frame[0]===2?frame[3]:frame[2],frame[0]===3);
        const errors=diagnostic.items.map(item=>item.field+': '+item.rule);
        const schemaFaultCode=frame[0]===4?null:schemas.failureCode(action,frame[0]===2?frame[3]:frame[2],frame[0]===3);
        send(response, 200, { valid: diagnostic.count === 0, errors,diagnostics:diagnostic.items,diagnosticCount:diagnostic.count,diagnosticsTruncated:diagnostic.truncated, baseline: BASELINE,validationReference,schemaFaultCode,
          offline: true, behavioralQualification: false }, requestId);
      } catch (error) {
        if (!(error instanceof ProtocolFault)) throw error;
        send(response, 200, { valid: false, errors: [error.message],diagnostics:[{field:'$',rule:error.code==='NotImplemented'?'unsupportedAction':'envelope',message:error.message}],diagnosticCount:1,diagnosticsTruncated:false, baseline: BASELINE,validationReference,schemaFaultCode:error.code,
          offline: true, behavioralQualification: false }, requestId);
      }
      return;
    }
    if (request.method === 'GET' && suffix === 'suites') {
      send(response, 200, await collectionPage(client, scope, url, 'suites'), requestId); return;
    }
    if (request.method === 'POST' && suffix === 'suites') {
      const input = suiteInput(await body(request));
      send(response, 201, await createSuite(client, scope, input,
        idempotencyKey(request.headers['idempotency-key'] as string | undefined), requestId), requestId); return;
    }
    if (request.method === 'GET' && suffix === 'runs') {
      send(response, 200, await collectionPage(client, scope, url, 'runs'), requestId); return;
    }
    if (request.method === 'POST' && suffix === 'runs') {
      const input = runInput(await body(request));
      send(response, 202, await createRun(client, scope, input,
        idempotencyKey(request.headers['idempotency-key'] as string | undefined), requestId, schemas.bundleSha256), requestId); return;
    }
    const runRoute = /^runs\/([A-Za-z0-9-]{1,64})(?:\/(frames|cancel|report))?$/.exec(suffix);
    if (runRoute) {
      const id = runRoute[1];
      if (request.method === 'POST' && runRoute[2] === 'cancel') {
        const input = requireObject(await body(request));
        if (Object.keys(input).length) throw new ControlError(400, 'VALIDATION_FAILED', 'Cancellation uses an empty object.');
        send(response, 200, await cancelRun(client, scope, id, requestId), requestId); return;
      }
      if (request.method === 'GET') {
        if (runRoute[2] === 'report') {
          const format = url.searchParams.get('format') || 'json';
          if (!['json', 'junit'].includes(format)) throw new ControlError(400, 'VALIDATION_FAILED', 'Use json or junit report format.');
          const result = await report(client, scope, id, requestId);
          if(operation)responseContract(operation,200,JSON.parse(JSON.stringify(result)));
          response.setHeader('Content-Disposition', `attachment; filename="run-${id}.${format === 'json' ? 'json' : 'xml'}"`);
          if (format === 'json') send(response, 200, result, requestId);
          else {
            response.statusCode = 200;
            response.setHeader('Content-Type', 'application/xml; charset=utf-8');
            response.setHeader('Cache-Control', 'no-store');
            response.setHeader('X-Content-Type-Options', 'nosniff');
            response.setHeader('X-Request-Id', requestId);
            response.end(junit(result));
          }
          return;
        }
        const include=url.searchParams.get('includeEvidence');
        if(!runRoute[2] && include!==null && !['true','false'].includes(include))throw new ControlError(400,'VALIDATION_FAILED','Use true or false for included evidence.');
        const run = !runRoute[2] && include==='true'?await inspectRun(client,scope,id):await getRun(client, scope, id);
        if (!runRoute[2]) { send(response, 200, run, requestId); return; }
        if (runRoute[2] === 'frames') {
          if (run.evidenceState === 'Expired') throw new ControlError(410, 'EVIDENCE_EXPIRED', 'This run evidence expired under the seven-day policy.');
          const items = (await client.query(`SELECT sequence,epoch,direction,action,wire,
            schema_valid AS "schemaValid",redaction_revision AS "redactionRevision",authored_step AS "authoredStep",capture_ordinal::text AS "captureOrdinal",validation_reference AS "validationReference",schema_fault_code AS "schemaFaultCode",captured_at AS "capturedAt" FROM evlab.frames
            WHERE workspace_id=$1 AND environment_id=$2 AND run_id=$3 ORDER BY sequence`,
            [scope.workspaceId, scope.environmentId, id])).rows;
          send(response, 200, { items:items.map((row:any)=>displayCapture(row,JSON.stringify([scope.workspaceId,scope.environmentId,id]))), nextCursor: null, redacted: true }, requestId); return;
        }
      }
    }
    if (request.method === 'GET' && suffix === 'stations') {
      for (const key of url.searchParams.keys()) {
        if (!['limit', 'cursor', 'identity'].includes(key)) {
          throw new ControlError(400, 'VALIDATION_FAILED', 'Unsupported station filter.');
        }
      }
      const limitText = url.searchParams.get('limit') || '50';
      const limit = Number(limitText);
      if (!/^\d{1,3}$/.test(limitText) || limit < 1 || limit > 200) {
        throw new ControlError(400, 'VALIDATION_FAILED', 'Limit must be between 1 and 200.');
      }
      const filter = url.searchParams.get('identity') || '';
      if (filter.length > 64) throw new ControlError(400, 'VALIDATION_FAILED', 'Invalid identity filter.');
      const token = url.searchParams.get('cursor');
      const cursor = token ? cursors.get(token) : undefined;
      if (token && (!cursor || cursor.expiresAt < Date.now() || cursor.principal !== identity ||
          cursor.workspaceId !== scope.workspaceId || cursor.environmentId !== scope.environmentId ||
          cursor.identity !== filter)) {
        throw new ControlError(400, 'VALIDATION_FAILED', 'Cursor expired or does not match this query.');
      }
      const rows = await listStations(client, scope, limit, cursor?.createdAt || null, cursor?.id || '', filter);
      const more = rows.length > limit;
      const items = rows.slice(0, limit);
      let nextCursor: string | null = null;
      if (more) {
        if (cursors.size >= 1000) {
          for (const old of cursors.keys()) { cursors.delete(old); break; }
        }
        nextCursor = randomUUID();
        const last = items[items.length - 1];
        cursors.set(nextCursor, { principal: identity, workspaceId: scope.workspaceId,
          environmentId: scope.environmentId, identity: filter, createdAt: last._cursorTime,
          id: last.id, expiresAt: Date.now() + 3600000 });
      }
      for(const item of items)delete item._cursorTime;
      send(response, 200, { items, nextCursor }, requestId); return;
    }
    if (request.method === 'GET' && /^stations\/[^/]+$/.test(suffix)) {
      send(response, 200, await getStation(client, scope, suffix.slice('stations/'.length)), requestId); return;
    }
    if (request.method === 'POST' && suffix === 'stations') {
      const input = stationInput(await body(request));
      const key = idempotencyKey(request.headers['idempotency-key'] as string | undefined);
      const station = await createStation(client, scope, input, key, requestId);
      send(response, 201, station, requestId); return;
    }
    if (request.method === 'GET' && suffix === 'models') {
      send(response,200,await models(client,scope),requestId); return;
    }
    if (request.method === 'GET' && suffix === 'targets') {send(response,200,await targets(client,scope),requestId);return;}
    if (request.method === 'GET' && /^targets\/[^/]+$/.test(suffix)) {
      send(response,200,await savedTarget(client,scope,decodeURIComponent(suffix.split('/')[1])),requestId);return;
    }
    // Fail honestly rather than returning successful synthetic runs/commands.
    throw new ControlError(404, 'NOT_FOUND', 'Resource not found.');
  });
}

const server = createServer((request, response) => {
  const requestId = randomUUID();
  response.setHeader('X-EVLab-API-Revision',CATALOG_REVISION);
  response.setHeader('X-Content-Type-Options','nosniff');
  handle(request, response, requestId).catch(error => {
    if (error instanceof ControlError) {
      send(response, error.status, { error: { code: error.code, message: error.message,
        fieldErrors: error.fieldErrors, retryable: [429,503].includes(error.status), requestId } }, requestId);
    } else {
      console.error('Local API dependency failure', requestId);
      send(response, 503, { error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Local service dependency unavailable.',
        fieldErrors: {}, retryable: true, requestId } }, requestId);
    }
  });
});
server.requestTimeout = 5000;
server.headersTimeout = 5000;
server.on('error', error => { console.error('Local API listener failed:', error.message); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => console.log(`Local Perry API listening on http://127.0.0.1:${port}`));
