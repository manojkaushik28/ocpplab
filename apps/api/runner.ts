import {AuthorizationRuntime} from './authorization_runtime';
import {persistComparison} from './comparison_store';
import {beginCleanup} from './run_termination';
import {SuiteEvidence} from './suite_assertions';
import {connectAndBoot,observeConnectionReply} from './station_connection';
import {EvidenceRedactor} from './evidence';
import {persistCapture,captureDiagnostic,diagnosticCode} from './evidence_capture';
import {fencedTransaction,lockRunFence} from './run_fence';
import {reserveOnline,connected,releaseOnline,reconcileCapacity} from './capacity';
import { randomUUID } from 'node:crypto';
import { ControlError, type Identity } from '../../packages/contracts/local';
import { suiteInput, type Step } from '../../packages/contracts/runs';
import { withDatabase } from './store';
import { ensureDispatch } from './run_store';
import { Schemas, ProtocolFault, type Capture } from './ocpp16';
import { openReference } from './reference_csms';
import {selectedRunExecutor,sharedRunnerRunSql} from './run_dispatch';

type Job = { workspace_id: string; environment_id: string; id: string; station_id: string;
  created_by: Identity; fence: string; snapshot: any };

async function claim(): Promise<Job | null> {
  return withDatabase(async client => {
    await client.query('BEGIN');
    try {
      // Expired work is fenced and failed visibly. Uncertain actions are never replayed.
      const recovered = await client.query(`UPDATE evlab.runs r SET
        state=coalesce(termination_state,CASE WHEN cancel_requested THEN 'Cancelled' ELSE 'InfrastructureError' END),cleanup='Uncertain',
        gate='Blocked',reason=coalesce(termination_reason,CASE WHEN cancel_requested THEN 'RUN_CANCELLED' ELSE 'WORKER_LEASE_EXPIRED' END),
        termination_state=coalesce(termination_state,CASE WHEN cancel_requested THEN 'Cancelled' ELSE 'InfrastructureError' END),
        termination_reason=coalesce(termination_reason,CASE WHEN cancel_requested THEN 'RUN_CANCELLED' ELSE 'WORKER_LEASE_EXPIRED' END),
        termination_recorded_at=coalesce(termination_recorded_at,clock_timestamp()),
        execution_phase='Finished',cleanup_reason='WORKER_LOST',recovery_reason='WORKER_LEASE_EXPIRED',
        cleanup_finished_at=clock_timestamp(),finished_at=now(),fence=NULL,lease_until=NULL
        WHERE state='Running' AND lease_until<now() AND ${sharedRunnerRunSql('r')} RETURNING workspace_id,environment_id,station_id,id,created_by`);
      for (const row of recovered.rows) {
       await client.query(`UPDATE evlab.stations SET connection_state='Unknown',observed_at=now()
        WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND (connection_run_id=$4 OR connection_run_id IS NULL)`, [row.workspace_id, row.environment_id, row.station_id,row.id]);
       await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
        VALUES($1,$2,$3,'run.recovered',$4,$5)`,[row.workspace_id,row.environment_id,row.created_by,row.id,randomUUID()]);
      }
      await client.query(`UPDATE evlab.runs r SET state='TimedOut',cleanup='Complete',gate='Blocked',
        reason='QUEUE_WAIT_EXPIRED',termination_state='TimedOut',termination_reason='QUEUE_WAIT_EXPIRED',
        termination_recorded_at=clock_timestamp(),execution_phase='Finished',finished_at=now() WHERE state='Queued' AND created_at<now()-INTERVAL '2 minutes' AND ${sharedRunnerRunSql('r')}`);
      await reconcileCapacity(client);
      const workspace = (await client.query(`SELECT w.id FROM evlab.workspaces w WHERE EXISTS
        (SELECT 1 FROM evlab.runs r WHERE r.workspace_id=w.id AND r.state='Queued' AND ${sharedRunnerRunSql('r')})
        AND (SELECT count(*) FROM evlab.runs r WHERE r.workspace_id=w.id AND r.state='Running')<2
        ORDER BY w.id FOR UPDATE OF w SKIP LOCKED LIMIT 1`)).rows[0];
      if (!workspace) { await client.query('COMMIT'); return null; }
      // The candidate predicate used the SELECT's earlier MVCC snapshot. Check
      // capacity again after owning the workspace lock, in a fresh statement.
      const active=(await client.query("SELECT count(*)::integer AS count FROM evlab.runs WHERE workspace_id=$1 AND state='Running'",[workspace.id])).rows[0].count;
      if(active>=2){await client.query('COMMIT');return null;}
      const row = (await client.query(`SELECT * FROM evlab.runs r WHERE workspace_id=$1 AND state='Queued' AND ${sharedRunnerRunSql('r')}
        ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT 1`, [workspace.id])).rows[0];
      if (!row) { await client.query('COMMIT'); return null; }
      row.fence = randomUUID();
      await client.query(`UPDATE evlab.runs SET state='Running',execution_phase='Executing',started_at=clock_timestamp(),fence=$4,
        lease_until=clock_timestamp()+INTERVAL '30 seconds' WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,
        [row.workspace_id, row.environment_id, row.id, row.fence]);
      await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
        VALUES ($1,$2,$3,'run.started',$4,$5)`, [row.workspace_id, row.environment_id, row.created_by, row.id, row.fence]);
      await client.query('COMMIT'); return row as Job;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
  });
}

async function execute(job: Job, schemas: Schemas): Promise<void> {
  const args = [job.workspace_id, job.environment_id, job.id, job.fence];
  const redactor=new EvidenceRedactor(JSON.stringify(args.slice(0,3)));
  const suiteEvidence=new SuiteEvidence();let authoredStep=0,capturedStep=0,expectedError:string|undefined;
  const diagnostics=new Map<string,{epoch:string;code:string;count:number}>();
  let captureFailure:string|null=null;
  const diagnostic=(raw:string)=>{const code=diagnosticCode(raw),epoch=connection?.station.epoch || '';const key=epoch+':'+code;const previous=diagnostics.get(key);diagnostics.set(key,{epoch,code,count:Math.min(2147483647,(previous?.count || 0)+1)});};
  const started = Date.now();
  let cleaning = false, lostLease = false, renewing = false, ordinal = 0, capturedFrames = 0;
  let startUncertain = false, stopUncertain = false, requiredChecks = 0;
  let lastFrame: string | null = null;
  let energyFrame: string | null = null;
  let plugged=false,explicitPlug=false;
  let connecting=false,registered=false,heartbeatSeconds=0,nextHeartbeatAt=0,authorized=false;
  let meterWh = 0, transactionId: number | null = null;
  let outcome = 'Passed', reason: string | null = null, cleanup = 'Complete';
  let cleanupDeadline=0,cleanupReason:string|null=null,cleanupFinishedAt:string|null=null;
  let connection: Awaited<ReturnType<typeof openReference>> | null = null;
  let authorization:AuthorizationRuntime|null=null;
  const heartbeat = setInterval(() => {
    if (renewing) return;
    renewing = true;
    withDatabase(async client => {
      const result = await client.query(`UPDATE evlab.runs SET lease_until=clock_timestamp()+INTERVAL '30 seconds'
        WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4 AND state='Running' AND lease_until>clock_timestamp()`, args);
      if (!result.rowCount) lostLease = true;
    }).catch(() => { lostLease = true; }).finally(() => { renewing = false; });
  }, 5000);
  const check = async (): Promise<void> => {
    if (lostLease) throw new ProtocolFault('LEASE_LOST', 'Run lease unavailable.');
    if(cleaning && Date.now()>=cleanupDeadline)throw new ProtocolFault('CLEANUP_TIMEOUT','The shared cleanup deadline expired.');
    if(!cleaning && !connecting && connection && !connection.station.available())throw new ProtocolFault('CONNECTION_CLOSED','The observed station socket is no longer open.');
    if (!cleaning && Date.now() - started >= 300000) throw new ProtocolFault('RUN_TIMEOUT', 'Run deadline exceeded.');
    await withDatabase(async client => {
      if (!cleaning) await ensureDispatch(client, job.workspace_id, job.environment_id, job.id, job.fence, job.created_by);
      else {
        const row = await client.query(`SELECT 1 FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2
          AND id=$3 AND fence=$4 AND state='Running' AND lease_until>clock_timestamp()`, args);
        if (!row.rowCount) throw new ProtocolFault('LEASE_LOST', 'Cleanup lease unavailable.');
      }
    });
  };
  const capture = async (entry: Capture): Promise<void> => {
    if (entry.direction === 'out' && entry.frame[0] === 2) {
      try { await check(); }
      catch (error) {
        if (error instanceof ControlError) throw new ProtocolFault(error.code,'Dispatch authority is unavailable.');
        throw error;
      }
    }
    try{
      const observedReference=connection?.state.summary() || null;
      const sequence=await withDatabase(client=>persistCapture(client,args,entry,redactor,cleaning,async sequence=>{
        await client.query('UPDATE evlab.frames SET authored_step=$4 WHERE workspace_id=$1 AND environment_id=$2 AND sequence=$3',[job.workspace_id,job.environment_id,sequence,cleaning || !capturedStep?null:capturedStep]);
        await observeConnectionReply(client,args,job.station_id,entry);
        if(observedReference)await client.query('UPDATE evlab.runs SET reference_state=$5::jsonb WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4',[...args,JSON.stringify(observedReference)]);
        if(entry.direction==='in' && entry.frame[0]!==2)await client.query(`INSERT INTO evlab.protocol_observations
          (workspace_id,environment_id,run_id,sequence,schema_valid,kind,captured_at)
          VALUES($1,$2,$3,$4::bigint,$5,$6,$7::timestamptz) ON CONFLICT(workspace_id,environment_id)
          DO UPDATE SET run_id=excluded.run_id,sequence=excluded.sequence,schema_valid=excluded.schema_valid,kind=excluded.kind,captured_at=excluded.captured_at
          WHERE excluded.sequence>evlab.protocol_observations.sequence`,[job.workspace_id,job.environment_id,job.id,sequence,entry.schemaValid,String(entry.frame[0]),entry.capturedAt]);
      }));
      capturedFrames++;lastFrame=String(sequence);suiteEvidence.accept(entry,lastFrame);
      if(entry.direction==='in' && entry.frame[0]===4 && entry.schemaValid && connection){
        if(entry.action==='StartTransaction' && connection.state.transactionId===null)startUncertain=false;
        if(entry.action==='StopTransaction' && connection.state.transactionId===transactionId)stopUncertain=false;
      }
      if(entry.direction==='in' && entry.frame[0]===3 && entry.schemaValid){
        if(entry.action==='BootNotification'){registered=entry.frame[2].status==='Accepted';heartbeatSeconds=registered?entry.frame[2].interval:0;}
        if(registered)nextHeartbeatAt=Date.now()+heartbeatSeconds*1000;
      }
      if(entry.direction==='out' && entry.action==='MeterValues' && entry.frame[0]===2)energyFrame=lastFrame;
    }catch(error){captureFailure=error instanceof ControlError?error.code:'EVIDENCE_PERSISTENCE_FAILED';diagnostic('EVIDENCE_OR_HANDLER_FAILURE');throw error;}
  };
  const record = async (title: string, expected: unknown, actual: unknown, evidence = lastFrame,verdict?:boolean,available=Boolean(evidence)): Promise<void> => {
    if(expectedError && title!=='Expected protocol error')return;
    const plan=job.snapshot.suiteExecution?.assertionManifest?.checks?.find((p:any)=>p.stepIndex===authoredStep);
    if(!plan || plan.title!==title)throw new ProtocolFault('ASSERTION_DEFINITION_MISMATCH','The recorded comparison does not match its admitted assertion.');
    ordinal++;
    const result=await withDatabase(client=>persistComparison(client,args,ordinal,plan,expected,actual,evidence,available,verdict,redactor));
    if(result.resultStatus==='Inconclusive'){outcome='InfrastructureError';reason=reason || 'ASSERTION_EVIDENCE_UNAVAILABLE';}
    else if(!result.passed && outcome==='Passed')outcome='Failed';
  };
  const observe = async (state: string): Promise<void> => {
    await withDatabase(client=>fencedTransaction(client,args,()=>client.query(`UPDATE evlab.stations SET connection_state=$4,observed_at=clock_timestamp(),connection_run_id=$6,
      connection_epoch=CASE WHEN $4='Connecting' THEN NULL ELSE coalesce($5,connection_epoch) END,
      registration_status=CASE WHEN $4='Connecting' THEN NULL ELSE registration_status END,
      last_boot_at=CASE WHEN $4='Connecting' THEN NULL ELSE last_boot_at END,
      last_heartbeat_at=CASE WHEN $4='Connecting' THEN NULL ELSE last_heartbeat_at END,
      heartbeat_interval_seconds=CASE WHEN $4='Connecting' THEN NULL ELSE heartbeat_interval_seconds END,
      connection_fresh_until=CASE WHEN $4 IN ('Connecting','Disconnected','Unknown') THEN NULL ELSE connection_fresh_until END
      WHERE workspace_id=$1 AND environment_id=$2 AND id=$3`,[job.workspace_id,job.environment_id,job.station_id,state,connection?.station.epoch || null,job.id]),cleaning));
  };
  const tag = 'lab-' + job.id.slice(0, 12);
  const watchDispatch=async <T>(operation:()=>Promise<T>):Promise<T>=>{
    let settled=false,polling=false;
    const monitor=setInterval(()=>{
      if(settled || cleaning || polling)return;
      polling=true;
      check().catch(error=>{if(!settled && !cleaning)connection?.interrupt(error instanceof ControlError || error instanceof ProtocolFault?error.code:'EXECUTION_DEPENDENCY_FAILED');}).finally(()=>{polling=false;});
    },100);
    try{return await operation();}
    finally{settled=true;clearInterval(monitor);}
  };
  const call = async (action: string, payload: Record<string, any>, timeout = 30000): Promise<any> => {
    await check();
    if (!connection) throw new Error('Station is not connected.');
    const selected=connection;
    const remaining = cleaning ? Math.min(timeout,Math.max(1,cleanupDeadline-Date.now())) : Math.min(timeout, Math.max(1, 300000 - (Date.now() - started)));
    return watchDispatch(()=>selected.station.call(action,payload,remaining));
  };
  const maintain=async()=>{if(registered && nextHeartbeatAt && Date.now()>=nextHeartbeatAt)await call('Heartbeat',{});};
  try {
    await check();
    if(job.snapshot.testIdentityFixture){const selected=job.snapshot.testIdentityFixture;authorization=new AuthorizationRuntime(selected.definition,selected.alias,job.snapshot.referenceFixture.definition.clock,job.snapshot.seed,tag,selected.fingerprint);}
    const suite = job.snapshot.suiteExecution.definition as ReturnType<typeof import("../../packages/contracts/runs").resolvedSuiteInput>;
    explicitPlug=suite.steps.some(s=>['plug','unplug'].includes(s.kind));
    requiredChecks=job.snapshot.suiteExecution.assertionManifest.checks.length;
    let normalWorkflowEnded=false;
    for (const step of suite.steps as Step[]) {
      authoredStep++;if(normalWorkflowEnded && step.kind!=='assert')break;
      if(step.kind==='reconnect')connecting=true;
      await check();capturedStep=0;suiteEvidence.begin(0,'');if(!connecting && !normalWorkflowEnded)await maintain();
      capturedStep=authoredStep;suiteEvidence.begin(authoredStep,step.kind);expectedError=step.expectError;
      try{
      if (step.kind === 'connect' || step.kind==='reconnect') {
        if(step.kind==='reconnect'){
          if(!connection || authorized || transactionId!==null || startUncertain || stopUncertain)throw new ProtocolFault('UNSAFE_RECONNECT','Reconnect requires an accepted pre-authorization connection.');
          registered=false;await connection.close();await observe('Disconnected');
        }
        await withDatabase(client=>reserveOnline(client,job.workspace_id,job.environment_id,job.id,job.fence));
        const configuration=job.snapshot.model.runtimeConfiguration;
        connecting=true;
        const boot=await watchDispatch(()=>connectAndBoot(async timeout=>{
          registered=false;await observe('Connecting');
          return openReference(job.snapshot.station.identity,schemas,job.snapshot.referenceFixture.definition,capture,diagnostic,job.snapshot.seed,timeout,authorization || undefined);
        },{chargePointVendor:configuration.vendor,chargePointModel:configuration.wireModel,...(configuration.firmwareVersion?{firmwareVersion:configuration.firmwareVersion}:{})},check,async opened=>{
          connection=opened;await withDatabase(client=>connected(client,args));await observe('BootPending');
        },Math.min(30000,Math.max(1,300000-(Date.now()-started)))));
        connection=boot.connection;connecting=false;const reply=boot.reply;
        await record('Boot registration outcome', step.expect || 'Accepted', reply.status);
        if (reply.status !== 'Accepted' || (step.expect && step.expect !== 'Accepted')) normalWorkflowEnded=true;
        else await call('StatusNotification', { connectorId: 1, errorCode: 'NoError', status: 'Available' });
      } else if(step.kind==='plug'){
        await call('StatusNotification',{connectorId:1,errorCode:'NoError',status:'Preparing'});plugged=true;
        await record('Virtual plug acknowledged','Preparing',connection!.state.connectorStatus);
      } else if(step.kind==='unplug'){
        if(transactionId!==null || startUncertain || stopUncertain)throw new ProtocolFault('SESSION_STATE_CONFLICT','Cannot unplug an active or uncertain transaction.');
        await call('StatusNotification',{connectorId:1,errorCode:'NoError',status:'Available'});plugged=false;
        await record('Virtual unplug acknowledged','Available',connection!.state.connectorStatus);
      } else if(step.kind==='test-cache-reset'){
        if(!authorization || !connection || transactionId!==null)throw new ProtocolFault('TEST_CACHE_UNAVAILABLE','The selected run-owned test cache is unavailable for this pre-transaction step.');
        await withDatabase(client=>fencedTransaction(client,args,async()=>{
          await ensureDispatch(client,job.workspace_id,job.environment_id,job.id,job.fence,job.created_by);
          const observation=authorization!.resetCache();
          await client.query('INSERT INTO evlab.authorization_fixture_operations(workspace_id,environment_id,run_id,step_index,kind,revision,before_count,after_count,logical_at,source_fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::timestamptz,$10)',[...args.slice(0,3),authoredStep,observation.kind,observation.revision,observation.beforeCount,observation.afterCount,observation.logicalAt,observation.sourceFingerprint]);
          await client.query('UPDATE evlab.runs SET reference_state=$5::jsonb WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4',[...args,JSON.stringify(connection!.state.summary())]);
        }));
      } else if(step.kind==='wait'){
        const until=Date.now()+step.value!;
        while(Date.now()<until){await new Promise(resolve=>setTimeout(resolve,Math.min(250,until-Date.now())));await check();await maintain();}
      } else if (step.kind === 'heartbeat') {
        const reply = await call('Heartbeat', {});
        await record('Heartbeat provides a valid clock', true, Number.isFinite(Date.parse(reply.currentTime)));
      } else if (step.kind === 'authorize') {
        const reply = await call('Authorize', { idTag: tag });
        authorized=reply.idTagInfo.status==='Accepted';
        await record('Authorization outcome', step.expect || 'Accepted', reply.idTagInfo.status);
        if (reply.idTagInfo.status !== 'Accepted' || (step.expect && step.expect !== 'Accepted')) normalWorkflowEnded=true;
      } else if (step.kind === 'local-start') {
        if(!plugged){await call('StatusNotification', { connectorId: 1, errorCode: 'NoError', status: 'Preparing' });plugged=true;}
        const meterStart=step.value ?? 0;
        startUncertain = true;
        const reply = await call('StartTransaction', { connectorId: 1, idTag: tag, meterStart, timestamp: new Date().toISOString() });
        if(reply.idTagInfo.status==='Accepted' && !Number.isSafeInteger(reply.transactionId))throw new ProtocolFault('PropertyConstraintViolation','The observed transaction identity is outside safe numeric precision.');
        startUncertain = false;
        // Remember run-owned authority before persisting an assertion: an
        // assertion-store failure must not abandon a known active transaction.
        if (reply.idTagInfo.status === 'Accepted') {transactionId = reply.transactionId;meterWh=meterStart;}
        await record('Transaction accepted', step.expect || 'Accepted', reply.idTagInfo.status);
        if (reply.idTagInfo.status !== 'Accepted')normalWorkflowEnded=true;
        else await call('StatusNotification', { connectorId: 1, errorCode: 'NoError', status: 'Charging' });
      } else if (step.kind === 'meter') {
        const nextMeter=step.value!;
        await call('MeterValues', { connectorId: 1, transactionId, meterValue: [{ timestamp: new Date().toISOString(),
          sampledValue: [{ value: String(nextMeter), measurand: 'Energy.Active.Import.Register', unit: 'Wh' }] }] });
        meterWh=nextMeter;
      } else if (step.kind === 'assert-energy') {
        if (!connection) throw new Error('No metering observation exists.');
        await record('Observed energy register (Wh)', step.value!, connection.state.meterWh, energyFrame);
      } else if(step.kind==='assert'){
        const result=suiteEvidence.evaluate(step.assertion!,connection?.state.summary());
        await record(result.title,result.expected,result.actual,result.evidence,result.passed,result.available);
      } else if (step.kind === 'local-stop') {
        stopUncertain = true;
        await call('StopTransaction', { transactionId, meterStop: meterWh, timestamp: new Date().toISOString(), reason: 'Local' });
        stopUncertain = false;
        if(connection!.state.transactionId===null)transactionId = null;
        await record('Transaction stopped', null, connection!.state.transactionId);
        if(transactionId!==null)throw new ProtocolFault('SESSION_STATE_CONFLICT','The owned reference still has an active transaction after stop acknowledgment.');
        await call('StatusNotification', { connectorId: 1, errorCode: 'NoError', status: explicitPlug?'Finishing':'Available' });
        if(!explicitPlug)plugged=false;
      }
      if(expectedError){await record('Expected protocol error',expectedError,'CALLRESULT',suiteEvidence.responseSequence(authoredStep));normalWorkflowEnded=true;}
      }catch(error){
        if(!captureFailure && expectedError && error instanceof ProtocolFault && suiteEvidence.error(authoredStep,error.code)){
          const wanted=expectedError;await record('Expected protocol error',wanted,error.code,suiteEvidence.responseSequence(authoredStep));normalWorkflowEnded=true;
        }else throw error;
      }finally{expectedError=undefined;}
    }
    await check();
  } catch (error) {
    const code = captureFailure || (error instanceof ControlError || error instanceof ProtocolFault ? error.code : 'EXECUTION_DEPENDENCY_FAILED');
    outcome = code === 'RUN_CANCELLED' ? 'Cancelled' : ['STEP_TIMEOUT', 'RUN_TIMEOUT'].includes(code) ? 'TimedOut' : 'InfrastructureError';
    reason = code;
  } finally {
    cleaning = true;capturedStep=0;
    let admittedCleanup=false;
    try{
      const intent=await beginCleanup(args,outcome,reason);cleanupDeadline=intent.deadline;admittedCleanup=true;
      if(intent.state){outcome=intent.state;reason=intent.reason;}
    }catch{cleanup='Uncertain';cleanupReason='CLEANUP_PERSISTENCE_UNAVAILABLE';cleanupDeadline=Date.now();if(outcome==='Passed'){outcome='InfrastructureError';reason=cleanupReason;}}
    const transportBudget=setTimeout(()=>{connection?.close(cleanupDeadline).catch(()=>{});},Math.max(0,cleanupDeadline-Date.now()));
    try {
      if(!admittedCleanup)throw new ProtocolFault('CLEANUP_PERSISTENCE_UNAVAILABLE','Cleanup intent could not be persisted.');
      if (startUncertain) {
        // This state belongs only to our in-process reference CSMS. It cannot
        // justify guessing an ID or replaying an uncertain external action.
        transactionId = connection?.state.transactionId ?? null;
        if (transactionId === null) {cleanup = 'Uncertain';cleanupReason='START_EFFECT_UNCERTAIN';}
      }
      if (stopUncertain) {cleanup = 'Uncertain';cleanupReason='STOP_EFFECT_UNCERTAIN';}
      if (connection && transactionId !== null && !stopUncertain) {
        if(connection.state.transactionId!==transactionId || !Number.isSafeInteger(connection.state.meterWh) || connection.state.meterWh<meterWh)throw new ProtocolFault('SESSION_STATE_CONFLICT','Owned cleanup cannot establish a safe transaction and whole-Wh stop register.');
        meterWh=connection.state.meterWh;
        await call('StopTransaction', { transactionId, meterStop: meterWh, timestamp: new Date().toISOString(), reason: 'Local' },
          Math.max(1, cleanupDeadline - Date.now()));
        transactionId = null;
      }
      if(connection && plugged && connection.state.transactionId===null && !stopUncertain && connection.station.available()){
        await call('StatusNotification',{connectorId:1,errorCode:'NoError',status:'Available'},Math.max(1,cleanupDeadline-Date.now()));plugged=false;
      }
    } catch(error) { cleanup = 'Uncertain';cleanupReason=cleanupReason || (Date.now()>=cleanupDeadline || error instanceof ProtocolFault && error.code==='STEP_TIMEOUT'?'CLEANUP_TIMEOUT':error instanceof ProtocolFault || error instanceof ControlError?error.code:'CLEANUP_DEPENDENCY_FAILED'); }
    let transportClosed=false;
    try { if (connection) {await connection.close(cleanupDeadline);await withDatabase(client=>fencedTransaction(client,args,()=>client.query('UPDATE evlab.runs SET reference_state=$5::jsonb WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4',[...args,JSON.stringify(connection!.state.summary())]),true));}transportClosed=true; } catch(error) { cleanup = 'Uncertain';cleanupReason=cleanupReason || (Date.now()>=cleanupDeadline?'CLEANUP_TIMEOUT':error instanceof ProtocolFault?error.code:'CLEANUP_DEPENDENCY_FAILED'); }
    clearTimeout(transportBudget);cleanupFinishedAt=new Date().toISOString();
    if(Date.now()>cleanupDeadline){cleanup='Uncertain';cleanupReason=cleanupReason || 'CLEANUP_TIMEOUT';}
    if(transportClosed)try{await withDatabase(client=>releaseOnline(client,args));}catch{cleanup='Uncertain';cleanupReason=cleanupReason || 'CLEANUP_PERSISTENCE_UNAVAILABLE';}
    for(const d of diagnostics.values())try{await withDatabase(client=>captureDiagnostic(client,args,d.epoch,d.code,d.count));}catch{cleanup='Uncertain';cleanupReason=cleanupReason || 'CLEANUP_PERSISTENCE_UNAVAILABLE';}
    clearInterval(heartbeat);
    try {
      await observe(cleanup === 'Complete' ? 'Disconnected' : 'Unknown');
      await withDatabase(async client => {
        await client.query('BEGIN');
        try {
          await lockRunFence(client,args,true);
          const ownership=(await client.query('SELECT lease_until::text AS deadline FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4',args)).rows[0];
          // Final cancellation check prevents a late success from winning a cancellation race.
          const result = await client.query(`UPDATE evlab.runs SET
            state=coalesce(termination_state,CASE WHEN cancel_requested THEN 'Cancelled' ELSE $5 END),cleanup=$6,
            gate=CASE WHEN termination_state IS NULL AND NOT cancel_requested AND $5='Passed' AND $6='Complete' AND $7::integer>0
              AND $7::integer=$10::integer AND $9::integer>0
              AND NOT EXISTS(SELECT 1 FROM evlab.run_checks c WHERE c.workspace_id=$1 AND c.environment_id=$2
                AND c.run_id=$3 AND (NOT c.passed OR c.frame_sequence IS NULL))
              AND (SELECT count(*) FROM evlab.run_checks c WHERE c.workspace_id=$1 AND c.environment_id=$2 AND c.run_id=$3)=$7::integer
              THEN 'Passed' ELSE 'Blocked' END,
            reason=coalesce(termination_reason,CASE WHEN cancel_requested THEN 'RUN_CANCELLED' ELSE $8 END),expected_frame_count=$9,expected_check_count=$10,
            execution_phase='Finished',cleanup_reason=$11,cleanup_finished_at=$12::timestamptz,
            finished_at=now(),lease_until=NULL WHERE workspace_id=$1 AND environment_id=$2 AND id=$3
              AND fence=$4 AND state='Running' AND lease_until>clock_timestamp() RETURNING state`,
            [...args, outcome, cleanup, ordinal, reason, capturedFrames, requiredChecks,cleanupReason,cleanupFinishedAt]);
          if (result.rowCount) await client.query(`INSERT INTO evlab.audit
            (workspace_id,environment_id,principal,action,resource_id,request_id) VALUES ($1,$2,$3,'run.finished',$4,$5)`,
            [job.workspace_id, job.environment_id, job.created_by, job.id, job.fence]);
          const deadlineValid=(await client.query('SELECT $1::timestamptz>clock_timestamp() AS valid',[ownership.deadline])).rows[0]?.valid;
          if(!deadlineValid)throw new ProtocolFault('LEASE_LOST','Terminal commit exceeded its ownership lease.');
          await client.query('COMMIT');
        } catch (error) { await client.query('ROLLBACK'); throw error; }
      });
    } catch { console.error('Local run finalization unavailable; lease recovery will block its gate.'); }
  }
}

async function unavailableExecutor(job:Job):Promise<void>{
 const args=[job.workspace_id,job.environment_id,job.id,job.fence];
 await withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   await lockRunFence(client,args,true);
   const owner=(await client.query('SELECT lease_until FROM evlab.runs WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4',args)).rows[0];
   await client.query(`UPDATE evlab.runs SET state=coalesce(termination_state,CASE WHEN cancel_requested THEN 'Cancelled' ELSE 'InfrastructureError' END),
    cleanup=CASE WHEN EXISTS(SELECT 1 FROM evlab.frames f WHERE(f.workspace_id,f.environment_id,f.run_id)=(runs.workspace_id,runs.environment_id,runs.id))
      OR EXISTS(SELECT 1 FROM evlab.run_reservations q WHERE(q.workspace_id,q.environment_id,q.run_id)=(runs.workspace_id,runs.environment_id,runs.id) AND q.online_reserved_at IS NOT NULL AND q.online_released_at IS NULL)
      THEN 'Uncertain' ELSE 'Complete' END,gate='Blocked',
    reason=coalesce(termination_reason,CASE WHEN cancel_requested THEN 'RUN_CANCELLED' ELSE 'PROTOCOL_EXECUTOR_UNAVAILABLE' END),
    execution_phase='Finished',cleanup_finished_at=clock_timestamp(),finished_at=clock_timestamp(),lease_until=NULL
    WHERE workspace_id=$1 AND environment_id=$2 AND id=$3 AND fence=$4`,args);
   await client.query(`INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
    VALUES($1,$2,$3,'run.executor.unavailable',$4,$5)`,[job.workspace_id,job.environment_id,job.created_by,job.id,job.fence]);
   if((await client.query('SELECT $1::timestamptz>clock_timestamp() AS current',[owner.lease_until])).rows[0]?.current!==true)throw new ControlError(403,'LEASE_LOST','Run ownership is no longer current.');
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
}

export function startRunner(schemas: Schemas, workerId: string,execute201?:(job:Job)=>Promise<void>): void {
  let ticking = false;
  let lastObservation = 0;
  const tick = async () => {
    if (ticking) return;
    ticking = true;
    try {
      const job = await claim();
      if (Date.now() - lastObservation >= 5000) {
        await withDatabase(client => client.query(`INSERT INTO evlab.worker_observations(id,observed_at)
          VALUES ($1,now()) ON CONFLICT (id) DO UPDATE SET observed_at=excluded.observed_at`, [workerId]));
        lastObservation = Date.now();
      }
      if(job){
       const selected=selectedRunExecutor(job.snapshot);
       const execution=selected==='OCPP16'?execute(job,schemas):selected==='OCPP201'&&execute201?execute201(job):unavailableExecutor(job);
       execution.catch(()=>console.error('Local run worker failed; recovery remains required.'));
      }
    } catch { console.error('Local run admission is unavailable.'); }
    finally { ticking = false; }
  };
  setInterval(tick, 250);
}
