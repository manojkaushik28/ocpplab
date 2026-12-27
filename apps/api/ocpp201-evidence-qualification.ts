/** Original isolated evidence fixtures; emits counts/codes, never raw sources. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Client} from 'pg';
import {Evidence201Redactor,Evidence201Fault} from './evidence201';
import {Ocpp201Capture,reference201} from './evidence_capture201';
import {LocalOcpp201Identities} from './identity201';
import {Ocpp201Validation} from './ocpp201_validation';
import {NativeOcpp201Clock} from './ocpp201_clock';
import {openReference201} from './reference_csms201';
import {Ocpp201TransportFault} from './ocpp201_transport';
import {ControlError} from '../../packages/contracts/local';
import {OCPP201_INTERNAL_ACTIONS,OCPP201_INTERNAL_BASELINE,OCPP201_INTERNAL_PROTOCOL,OCPP201_INTERNAL_PROFILE,
 type Ocpp201Fixture,type Ocpp201WireObservation,type Ocpp201InternalAction,type Ocpp201Object} from '../../packages/contracts/ocpp201_runtime';
const mode=process.argv[2],root=process.argv[3];
if(process.env.LAB_MODE!=='local' || !root)throw new Error('Owned evidence fixture required.');
const validator=new Ocpp201Validation(root),manifestBytes=readFileSync(root+'/build-manifest.json'),manifest=JSON.parse(manifestBytes.toString());
const fixture:Ocpp201Fixture={format:'local-ocpp201-reference@1',profile:OCPP201_INTERNAL_PROFILE,bootResponses:[{status:'Accepted',intervalSeconds:60}],
 identities:[{alias:'Primary',decision:'Accepted',validUntil:null,cacheExpiry:null,evseIds:[1]},{alias:'Second',decision:'Blocked',validUntil:null,cacheExpiry:null,evseIds:null}],logicalEpoch:'2026-12-26T00:00:00.000Z',meterUnit:'Wh',initialEnergyWh:1001};
const metadata={model:'Owned201',vendorName:'EV Charging Lab',firmwareVersion:'fixture-1'};
const identities=new LocalOcpp201Identities('a'.repeat(64),fixture.identities.map(row=>row.alias));
const redactor=()=>new Evidence201Redactor({fixture,identities,chargingStation:metadata});
const schemas:any={};for(const action of OCPP201_INTERNAL_ACTIONS)for(const direction of ['Request','Response']){
 const name=action+direction+'.json',row=manifest.schemaInventory.find((value:any)=>value.name===name);
 schemas[name]={schemaId:row.id,schemaPath:'schemas/'+name,schemaSha256:row.sha256};
}
const snapshot:any={protocol:OCPP201_INTERNAL_PROTOCOL,baseline:OCPP201_INTERNAL_BASELINE,profile:OCPP201_INTERNAL_PROFILE,transportRevision:'local-ocpp201-transport@1',
 fixture,station:{id:'owned-station'},model:{definition:{wireModel:metadata.model,vendorName:metadata.vendorName,firmwareVersion:metadata.firmwareVersion}},suite:{definition:{fixture}},
 validator:{buildId:manifest.buildId,manifestSha256:createHash('sha256').update(manifestBytes).digest('hex'),schemas}};
let checks=0;
let qualificationPhase='Starting';
let captureState:(()=>unknown)|null=null;
function check(value:unknown,code:string):void{if(!value)throw new Error(code);checks++;}
const token=identities.wireToken('Primary');
const secretStrings=[token.idToken,identities.wireToken('Second').idToken,identities.wireTransactionId('tx-1'),'raw-private-message','CANARY-PRIVATE-CONTENT'];
function noRaw(value:unknown):void{const text=JSON.stringify(value);for(const raw of secretStrings)check(!text.includes(raw),'RAW_VALUE_EXPOSED');}
function entry(action:Ocpp201InternalAction,payload:Ocpp201Object,response=false,id='raw-private-message'):Ocpp201WireObservation{
 return {format:'local-ocpp201-wire-observation@1',role:'Station',epoch:1,context:{workspaceId:'pilot',environmentId:'local',runId:process.argv[4] || 'owned-run',stationId:process.argv[5] || 'owned-station'},
 direction:response?'Inbound':'Outbound',stage:response?'Received':'Written',wallTimestamp:new Date().toISOString(),monotonicMs:1,logicalTimestamp:fixture.logicalEpoch,action,messageId:id,
 frame:response?[3,id,payload]:[2,id,action,payload],validation:validator.validateApprovedAction({protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,action,direction:response?'Response':'Request'},payload),reason:null};
}
const start=():Ocpp201Object=>({eventType:'Started',timestamp:fixture.logicalEpoch,triggerReason:'Authorized',seqNo:0,transactionInfo:{transactionId:identities.wireTransactionId('tx-1'),chargingState:'EVConnected'},evse:{id:1,connectorId:1},idToken:token,meterValue:[{timestamp:fixture.logicalEpoch,sampledValue:[{value:1001,context:'Transaction.Begin',measurand:'Energy.Active.Import.Register',unitOfMeasure:{unit:'Wh',multiplier:0}}]}]});
async function expect(run:()=>unknown|Promise<unknown>,code:string):Promise<void>{let error:unknown;try{await run();}catch(value){error=value;}check((error instanceof ControlError || error instanceof Evidence201Fault) && error.code===code,'UNEXPECTED_FAULT_'+code);}
async function pure():Promise<void>{
 const r=redactor();
 if(mode==='aliases'){
  const first=r.redact(entry('Authorize',{idToken:{...token,idToken:token.idToken.toUpperCase()}}));
  const second=r.redact(entry('Authorize',{idToken:identities.wireToken('Second')}));
  check(first[3].idToken.idToken==='identity-1' && second[3].idToken.idToken==='identity-2','FIXTURE_ORDER');
  check(first[1]===second[1] && first[1]==='rpc-1','STABLE_RPC_ALIAS');noRaw([first,second]);
 }else if(mode==='unknown'){
  for(const raw of [{idToken:'identity-1',type:'Local'},{...token,type:'Central'}]){const clean=r.redact(entry('Authorize',{idToken:raw}));check(clean[3].idToken.idToken==='unmapped-identity','FALSE_KNOWN_TOKEN');noRaw(clean);}
  const request=start();(request.transactionInfo as any).transactionId='tx-1';const clean=r.redact(entry('TransactionEvent',request));check(clean[3].transactionInfo.transactionId==='unmapped-transaction','FALSE_KNOWN_TRANSACTION');
 }else if(mode==='metadata'){
  const raw={reason:'PowerUp',chargingStation:{...metadata,serialNumber:'CANARY-PRIVATE-CONTENT',modem:{iccid:'1234567890123456789',imsi:'123456789012345'}},customData:{vendorId:'original',secret:'CANARY-PRIVATE-CONTENT'}};
  const original=entry('BootNotification',raw);check(original.validation?.valid,'ORIGINAL_SCHEMA');const clean=r.redact(original);
  check(clean[3].chargingStation.model===metadata.model && clean[3].chargingStation.vendorName===metadata.vendorName,'PUBLIC_METADATA_LOST');check(clean[3].customData===undefined,'CUSTOM_DATA_RETAINED');noRaw(clean);
  const changed=r.redact(entry('BootNotification',{...raw,chargingStation:{...raw.chargingStation,model:'CANARY-PRIVATE'}}));check(changed[3].chargingStation.model==='[REDACTED METADATA]','UNDECLARED_METADATA_RETAINED');
 }else if(mode==='private-fields'){
  const clean=r.redact(entry('Authorize',{idToken:{...token,additionalInfo:[{additionalIdToken:'CANARY-PRIVATE-CONTENT',type:'secret'}]},certificate:'CANARY-PRIVATE-CONTENT'}));
  check(clean[3].idToken.additionalInfo===undefined && clean[3].certificate==='[REDACTED]','PRIVATE_REQUEST_FIELDS');
  const result=r.redact(entry('Authorize',{idTokenInfo:{status:'Accepted',groupIdToken:token,language1:'en',personalMessage:{format:'UTF8',content:'CANARY-PRIVATE-CONTENT'}}},true));
  check(result[2].idTokenInfo.groupIdToken.idToken==='unmapped-group','GROUP_ALIAS_PROMOTED');check(result[2].idTokenInfo.personalMessage===undefined,'PERSONAL_MESSAGE_RETAINED');noRaw([clean,result]);
 }else if(mode==='meter'){
  const original=entry('TransactionEvent',start());check(original.validation?.valid,'START_SCHEMA');const clean=r.redact(original);
  check(clean[3].transactionInfo.transactionId==='tx-1' && clean[3].idToken.idToken==='identity-1','CORE_ALIASES');check(clean[3].meterValue[0].sampledValue[0].value===1001,'NUMERIC_METER_LOST');noRaw(clean);
 }else if(mode==='invalid'){
  const original=entry('Heartbeat',{extra:'CANARY-PRIVATE-CONTENT'});check(original.validation?.valid===false,'NEGATIVE_NOT_SCHEMA_CHECKED');
  const clean=r.redact(original);check(clean[3].redacted===true && clean[3].extra===undefined,'INVALID_BODY_RETAINED');noRaw(clean);
 }else if(mode==='rpc'){
  const raw=entry('Heartbeat',{});raw.frame=[4,raw.messageId!,'SecurityError','CANARY-PRIVATE-CONTENT',{secret:'CANARY-PRIVATE-CONTENT'}];raw.validation=null;
  const clean=r.redact(raw);check(clean[2]==='SecurityError' && clean[3]==='[REDACTED ERROR DESCRIPTION]' && Object.keys(clean[4]).length===0,'RPC_PRIVATE_BODY');noRaw(clean);
  const proof=reference201(snapshot,raw);check(proof.valid && proof.reference.kind==='rpc-error-envelope' && proof.reference.schemaId===null,'RPC_REFERENCE');
 }else if(mode==='structure-budget'){
  const raw=entry('Heartbeat',{});(raw.frame as any)[3]={items:Array.from({length:4096},()=>true)};await expect(()=>r.redact(raw),'OCPP201_REDACTION_STRUCTURE_LIMIT');
 }else if(mode==='byte-budget'){
  const raw=entry('Heartbeat',{});(raw.frame as any)[3]={large:'x'.repeat(65536)};await expect(()=>r.redact(raw),'OCPP201_REDACTION_FRAME_LIMIT');
 }else if(mode==='identifier-budget'){
  for(let index=0;index<4096;index++)r.redact(entry('Heartbeat',{},false,'owned-'+index));
  await expect(()=>r.redact(entry('Heartbeat',{},false,'owned-overflow')),'OCPP201_REDACTION_IDENTIFIER_LIMIT');
 }else if(mode==='references'){
  const original=entry('Heartbeat',{}),proof=reference201(snapshot,original);check(proof.reference.kind==='payload-schema' && Object.keys(proof.reference).length===8,'EXACT_REFERENCE');
  original.validation={...original.validation!,schemaSha256:'0'.repeat(64)};await expect(()=>reference201(snapshot,original),'OCPP201_CAPTURE_VALIDATION_REFERENCE');
 }else if(mode==='private-binding'){
  check(r.matchesPrivate(identities),'ACTUAL_PRIVATE_BINDING');check(!r.matchesPrivate(new LocalOcpp201Identities('b'.repeat(64),fixture.identities.map(row=>row.alias))),'FOREIGN_PRIVATE_PORT_ACCEPTED');
 }else if(mode==='original-proof'){
  const original=entry('BootNotification',{reason:'PowerUp',chargingStation:{...metadata,modem:{iccid:'1234567890123456789'}}});
  check(original.validation?.valid,'ORIGINAL_INVALID');const clean=r.redact(original),reference=reference201(snapshot,original);
  const displayVerdict=validator.validateApprovedAction({protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,action:'BootNotification',direction:'Request'},clean[3]);
  check(!displayVerdict.valid && reference.valid && original.validation?.valid===true,'MASKED_BODY_CONFUSED_WITH_ORIGINAL');check(reference.reference.schemaSha256===original.validation?.schemaSha256,'ORIGINAL_PROOF_CHANGED');
 }else throw new Error('UNKNOWN_PURE_CASE');
}
async function pg():Promise<void>{
 const port=Number(process.env.LAB_DB_PORT);
 if(process.env.EVLAB_OWNED_EVIDENCE_FIXTURE!=='1' || !Number.isInteger(port) || port<1024 || port===55439 || process.env.LAB_DB_NAME!=='ev_charging_lab_test')throw new Error('OWNED_DISPOSABLE_DATABASE_REQUIRED');
 const client=new Client({host:'127.0.0.1',port,user:'lab',database:'ev_charging_lab_test',connectionTimeoutMillis:3000,statement_timeout:3000});client.on('error',()=>{});await client.connect();
 const run=process.argv[4],station=process.argv[5],fence=process.argv[6];if(!run || !station || !fence)throw new Error('OWNED_RUN_REQUIRED');
 const args:[string,string,string,string]=['pilot','local',run,fence];let guardCalls=0;
 const guard=async(current:Client)=>{
  guardCalls++;if(mode==='pg-rollback' && guardCalls===2)throw new ControlError(403,'OWNED_GUARD_DENIED','Owned fixture guard denied.');
  const member=(await current.query(`SELECT role FROM evlab.members WHERE workspace_id='pilot' AND identity='engineer' AND active=true`)).rows[0];if(member?.role!=='Operator')throw new ControlError(403,'OWNED_GUARD_DENIED','Owned fixture guard denied.');
 };
 const make=(selectedRedactor=redactor(),selectedArgs=args)=>new Ocpp201Capture({args:selectedArgs,stationId:station,redactor:selectedRedactor,guard});
 const capture=make(),request=entry('Heartbeat',{});request.context.stationId=station;captureState=()=>capture.status();
 try{
  if(mode==='pg-persist'){
   const result=await capture.observe(request);check(!!result?.frameSequence,'NO_REAL_ROW_RECEIPT');
   const response=entry('Heartbeat',{currentTime:fixture.logicalEpoch},true);response.context.stationId=station;await capture.observe(response);
   const rows=(await client.query('SELECT wire,validation_reference,capture_ordinal::text,capture_role,capture_stage FROM evlab.frames WHERE run_id=$1 ORDER BY sequence',[run])).rows;
   check(rows.length===2 && rows[0].wire[1]===rows[1].wire[1],'CORRELATION_LOST');check(rows[0].capture_ordinal==='1' && rows[1].capture_ordinal==='2','FIFO_ORDINAL');check(rows.every(row=>Object.keys(row.validation_reference).length===8 && row.capture_role==='Station'),'PROVENANCE_SHAPE');noRaw(rows);
  }else if(mode==='pg-wire'){
   const ignored=await capture.observe({...request,role:'CSMS'});check(ignored===undefined,'CSMS_DUPLICATE_NOT_IGNORED');
   qualificationPhase='OpeningLoopback';
   const clock=new NativeOcpp201Clock(fixture.logicalEpoch);const connection=await openReference201({protocol:OCPP201_INTERNAL_PROTOCOL,baselineId:OCPP201_INTERNAL_BASELINE,stationIdentity:'owned-station',epoch:1,context:request.context,validation:validator,clock,fixture,identities,
    hooks:{observe:value=>capture.observe(value)},counterpartHooks:{observe:value=>capture.observe(value)}});
   try{
    qualificationPhase='SendingBoot';
    await connection.station.call('BootNotification',{reason:'PowerUp',chargingStation:metadata},{onWritten:async proof=>{
     qualificationPhase='ReadingWrittenProof';
     const row=(await client.query(`SELECT to_char(captured_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS captured FROM evlab.frames WHERE sequence=$1::bigint`,[proof.captureSequence])).rows[0];check(row?.captured===proof.writtenAt,'WRITE_TIMESTAMP_BINDING');
    }});
    qualificationPhase='BootAcknowledged';
    await connection.station.call('StatusNotification',{timestamp:fixture.logicalEpoch,evseId:1,connectorId:1,connectorStatus:'Occupied'});
    await connection.station.call('Authorize',{idToken:token});await connection.station.call('TransactionEvent',start());await connection.station.call('Heartbeat',{});
   }finally{await connection.close();}
   const rows=(await client.query('SELECT wire,capture_ordinal::text FROM evlab.frames WHERE run_id=$1 ORDER BY sequence',[run])).rows;
   check(rows.length===10 && rows.every((row,index)=>row.capture_ordinal===String(index+1)),'CSMS_DUPLICATES_OR_GAPS');
   const eventRow=rows.find(row=>row.wire[0]===2 && row.wire[2]==='TransactionEvent');check(eventRow?.wire[3].transactionInfo.transactionId==='tx-1' && eventRow.wire[3].idToken.idToken==='identity-1','JOURNAL_ALIAS_ALIGNMENT');noRaw(rows);
  }else if(mode==='pg-fifo'){
   const entries=Array.from({length:10},(_,index)=>{const value=entry('Heartbeat',{},false,'fifo-'+index);value.context.stationId=station;return value;});
   const receipts=await Promise.all(entries.map(value=>capture.observe(value)));check(receipts.every(value=>!!value?.frameSequence),'FIFO_RECEIPTS');
   const rows=(await client.query('SELECT wire,capture_ordinal::text FROM evlab.frames WHERE run_id=$1 ORDER BY sequence',[run])).rows;check(rows.every((row,index)=>row.capture_ordinal===String(index+1) && row.wire[1]==='rpc-'+String(index+1)),'CONCURRENT_CALLBACK_REORDER');
  }else if(mode==='pg-context'){
   request.context.runId='foreign-run';await expect(()=>capture.observe(request),'OCPP201_CAPTURE_CONTEXT_MISMATCH');
  }else if(mode==='pg-fence'){
   const other=make(redactor(),['pilot','local',run,'wrong-fence']);await expect(()=>other.observe(request),'LEASE_LOST');
  }else if(mode==='pg-guard'){
   await client.query(`UPDATE evlab.members SET active=false WHERE workspace_id='pilot' AND identity='engineer'`);await expect(()=>capture.observe(request),'OWNED_GUARD_DENIED');
  }else if(mode==='pg-source'){
   request.validation={...request.validation!,schemaSha256:'0'.repeat(64)};await expect(()=>capture.observe(request),'OCPP201_CAPTURE_VALIDATION_REFERENCE');
  }else if(mode==='pg-seed'){
   const wrong=make(new Evidence201Redactor({fixture,identities:new LocalOcpp201Identities('b'.repeat(64),fixture.identities.map(row=>row.alias)),chargingStation:metadata}));await expect(()=>wrong.observe(request),'OCPP201_CAPTURE_IDENTITY_SOURCE_MISMATCH');
  }else if(mode==='pg-seed-deleted'){
   await capture.observe(request);await client.query('DELETE FROM evlab.ocpp201_run_secrets WHERE run_id=$1',[run]);await expect(()=>capture.observe(entry('Heartbeat',{},false,'second-private')),'OCPP201_CAPTURE_IDENTITY_SOURCE_UNAVAILABLE');
  }else if(mode==='pg-ordinal'){
   await capture.observe(request);await expect(()=>make().observe(request),'OCPP201_CAPTURE_ORDINAL_CONTEXT');
  }else if(mode==='pg-expiry'){
   await client.query('UPDATE evlab.runs SET evidence_expired_at=clock_timestamp() WHERE id=$1',[run]);await expect(()=>capture.observe(request),'EVIDENCE_EXPIRED');
  }else if(mode==='pg-cleanup'){
   await client.query(`WITH t AS(SELECT clock_timestamp() AS moment) UPDATE evlab.runs SET execution_phase='Cleanup',cleanup_started_at=t.moment-INTERVAL '31 seconds',cleanup_deadline=t.moment-INTERVAL '1 second',cancel_requested=true FROM t WHERE id=$1`,[run]);await expect(()=>capture.observe(request),'CLEANUP_TIMEOUT');
  }else if(mode==='pg-diagnostics'){
   const ignored={...request,stage:'Ignored' as const,frame:null,validation:null,messageId:null,reason:'UNKNOWN_MESSAGE_TYPE'};await capture.observe(ignored);
   const rejected=entry('Heartbeat',{secret:'CANARY-PRIVATE-CONTENT'});rejected.context.stationId=station;rejected.stage='Rejected';rejected.reason='SCHEMA_REJECTED';await capture.observe(rejected);
   const rows=(await client.query('SELECT code,severity,schema_verdict FROM evlab.capture_diagnostics WHERE run_id=$1 ORDER BY severity',[run])).rows;
   check(rows.length===2 && rows.some(row=>row.severity==='Blocking' && row.schema_verdict==='Invalid') && rows.some(row=>row.severity==='Info'),'HIDDEN_REJECTION_GAP');noRaw(rows);
  }else if(mode==='pg-rollback'){
   await expect(()=>capture.observe(request),'OWNED_GUARD_DENIED');check(capture.status().failed,'FAILED_CAPTURE_NOT_LATCHED');
  }else if(mode==='pg-immutability'){
   await capture.observe(request);let denied=false;try{await client.query(`UPDATE evlab.frames SET wire=jsonb_set(wire,'{1}','"rpc-999"'::jsonb) WHERE run_id=$1`,[run]);}catch(error){denied=(error as any).code==='23514';}check(denied,'FRAME_UPDATE_ALLOWED');
  }else throw new Error('UNKNOWN_PG_CASE');
  const count=Number((await client.query('SELECT count(*)::text AS count FROM evlab.frames WHERE run_id=$1',[run])).rows[0].count);
  if(['pg-context','pg-fence','pg-guard','pg-source','pg-seed','pg-expiry','pg-cleanup','pg-diagnostics','pg-rollback'].includes(mode))check(count===0,'FAILED_CAPTURE_COMMITTED_DATA');
  check(guardCalls>=0,'GUARD_COUNTER');
 }finally{await client.end();}
}
(async()=>{
 if(mode==='fixture-metadata'){console.log(JSON.stringify({ok:true,mode,fixture,snapshot}));return;}
 if(mode?.startsWith('pg-'))await pg();else await pure();
 console.log(JSON.stringify({ok:true,mode,checks,phase:'isolated-evidence',platformIntegrated:false,rawDataExported:false}));
})().catch(error=>{console.log(JSON.stringify({ok:false,mode,checks,code:error instanceof ControlError || error instanceof Evidence201Fault || error instanceof Ocpp201TransportFault?error.code:'EVIDENCE_QUALIFICATION_FAILED',qualificationPhase,captureState:captureState?captureState():null,platformIntegrated:false}));process.exitCode=1;});
