// Only the controlled peer runs in Node. Transport/correlation run as native Perry.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {WebSocketServer,WebSocket} from 'ws';
const clock={currentTime:'2026-12-23T10:00:00Z'};
const scenarios=['correlation','callerror','invalid-response','timeout-reconnect','capacity','oversize','disconnect',
 'sink-revoked','receive-burst','abrupt-disconnect','cancel-before-send','cancel-inflight','cancel-response',
 'late-same-connection','abrupt-reconnect','out-of-order','duplicate-call','malformed-valid','binary',
 'no-subprotocol','wrong-subprotocol','upgrade-rejected','handshake-timeout','close-unresponsive',
 'receive-byte-burst','closed-handler','outgoing-oversize','utf8-oversize','outgoing-snapshot','incoming-sink-failure','after-close','nonlocal-endpoint',
 'timeout-before-send','timeout-response','reconnect-cycles'];
const selected=process.env.LAB_PROTOCOL_CASES?process.env.LAB_PROTOCOL_CASES.split(','):scenarios;
assert.ok(selected.length&&selected.every(name=>scenarios.includes(name)),'Unknown qualification case selection');
const report={task:'DEV-002',startedAt:new Date().toISOString(),runtime:'Native Perry with controlled Node loopback peer',completeSelection:selected.length===scenarios.length,cases:[],passed:false};
try{
 for(const scenario of selected){
  const started=Date.now(),rawSockets=new Set(),timers=new Set();
  const later=(fn,ms)=>{const timer=setTimeout(()=>{timers.delete(timer);fn();},ms);timers.add(timer);};
  const server=new WebSocketServer({host:'127.0.0.1',port:0,
   handleProtocols:()=>scenario==='no-subprotocol'?false:scenario==='wrong-subprotocol'?'ocpp2.0.1':'ocpp1.6',
   verifyClient:(_info,done)=>{if(scenario==='handshake-timeout')return;done(scenario!=='upgrade-rejected',403,'Controlled rejection');}});
  server._server.on('connection',socket=>{rawSockets.add(socket);socket.on('close',()=>rawSockets.delete(socket));});
  await new Promise(resolve=>server.once('listening',resolve));
  let connections=0,oldId='',calls=0,inboundReplies=0;
  const ordered=[];
  server.on('connection',socket=>{
   const number=++connections;
   socket.on('message',data=>{
    const frame=JSON.parse(data.toString());
    if(frame[0]!==2){inboundReplies++;assert.equal(scenario,'duplicate-call');assert.equal(frame[0],3);assert.equal(frame[1],'duplicate-peer-call');return;}
    const [,id,action,payload]=frame;calls++;
    assert.ok(!['sink-revoked','cancel-before-send','outgoing-oversize','utf8-oversize','after-close'].includes(scenario),'Cancelled/invalid/closed call reached the wire');
    if(scenario==='outgoing-snapshot'){
     assert.equal(action,'BootNotification');assert.deepEqual(payload,{chargePointVendor:'Initial vendor',chargePointModel:'Fixture'});
     socket.send(JSON.stringify([3,id,{...clock,status:'Accepted',interval:60}]));return;
    }
    assert.equal(action,'Heartbeat');
    const send=wire=>{if(socket.readyState===WebSocket.OPEN)socket.send(typeof wire==='string'?wire:JSON.stringify(wire));};
    if(['capacity','cancel-inflight'].includes(scenario))return;
    if(['receive-burst','receive-byte-burst'].includes(scenario)){
     for(let i=0;i<(scenario==='receive-burst'?80:12);i++)send([3,id,scenario==='receive-burst'?clock:{...clock,padding:'x'.repeat(60000)}]);return;
    }
    if(scenario==='oversize'){send(' '.repeat(65537));return;}
    if(scenario==='disconnect'){socket.close(1001,'Controlled disconnect');return;}
    if(scenario==='abrupt-disconnect'||scenario==='abrupt-reconnect'&&number===1){oldId=id;socket.terminate();return;}
    if(scenario==='timeout-reconnect'&&number===1){oldId=id;return;}
    if(scenario==='correlation'||['timeout-reconnect','abrupt-reconnect'].includes(scenario)){
     send([3,oldId||'not-the-pending-id',clock]);send([3,id,clock]);if(scenario==='correlation')send([3,id,clock]);return;
    }
    if(scenario==='late-same-connection'){later(()=>send([3,id,clock]),calls===1?150:240);return;}
    if(scenario==='out-of-order'){
     ordered.push(id);if(ordered.length===8)for(let i=7;i>=0;i--)send([3,ordered[i],{currentTime:`2026-12-23T10:00:0${i}Z`}]);return;
    }
    if(scenario==='duplicate-call'||scenario==='closed-handler'){
     send([2,'duplicate-peer-call','Heartbeat',{}]);send([2,'duplicate-peer-call','Heartbeat',{}]);send([3,id,clock]);return;
    }
    if(scenario==='malformed-valid'){send('not-json');send([5,id,{}]);send([3,id,clock]);return;}
    if(scenario==='binary'){socket.send(Buffer.from(JSON.stringify([3,id,clock])),{binary:true});return;}
    if(scenario==='callerror')send([4,id,'NotSupported','Controlled rejection',{}]);
    else if(scenario==='invalid-response')send([3,id,{currentTime:'bad-date'}]);
    else {send([3,id,clock]);if(scenario==='close-unresponsive')socket._socket.pause();}
   });
  });
  const binary=spawn('.local/native/ocpp-qualification',[],{env:{...process.env,LAB_MODE:'local',LAB_PROTOCOL_TEST_PORT:String(server.address().port),LAB_PROTOCOL_TEST_CASE:scenario}});
  let out='',err='';binary.stdout.on('data',b=>out+=b);binary.stderr.on('data',b=>err+=b);
  const timeout=setTimeout(()=>binary.kill('SIGKILL'),8000);
  try{
   const exit=await new Promise(resolve=>binary.once('exit',resolve));assert.equal(exit,0,`${scenario}: ${err} ${out}`);
   const r=JSON.parse(out.trim());
   if(scenario==='correlation'){assert.equal(r.valid,true);assert.ok(r.unmatched>=2);assert.equal(new Set(r.epochs).size,1);}
   if(scenario==='callerror')assert.equal(r.code,'NotSupported');
   if(scenario==='invalid-response')assert.equal(r.code,'INVALID_RESPONSE');
   if(scenario==='timeout-reconnect'||scenario==='abrupt-reconnect'){
    if(scenario==='timeout-reconnect')assert.equal(r.first,'STEP_TIMEOUT');else assert.ok(['CONNECTION_ERROR','CONNECTION_CLOSED'].includes(r.first));
    assert.equal(r.valid,true);assert.equal(r.newEpoch,true);assert.equal(r.unmatched,true);
   }
   if(scenario==='capacity'){assert.equal(r.ninth,'CAPACITY_EXCEEDED');assert.deepEqual(r.pending,Array(8).fill('STEP_TIMEOUT'));}
   if(['oversize','abrupt-disconnect'].includes(scenario))assert.ok(['CONNECTION_ERROR','CONNECTION_CLOSED'].includes(r.code));
   if(['disconnect','cancel-before-send','after-close','incoming-sink-failure'].includes(scenario))assert.equal(r.code,'CONNECTION_CLOSED');
   if(scenario==='sink-revoked')assert.equal(r.code,'RUN_CANCELLED');
   if(['receive-burst','receive-byte-burst'].includes(scenario))assert.equal(r.code,'RECEIVE_CAPACITY_EXCEEDED');
   if(scenario==='cancel-inflight'){assert.deepEqual(r.pending,Array(8).fill('CONNECTION_CLOSED'));assert.equal(calls,8);}
   if(['cancel-response','closed-handler'].includes(scenario)){assert.equal(r.code,'CONNECTION_CLOSED');assert.equal(r.settlements,1);assert.equal(r.handlerCalls,0);}
   if(scenario==='late-same-connection'){assert.equal(r.first,'STEP_TIMEOUT');assert.equal(r.valid,true);assert.equal(r.unmatched,true);}
   if(scenario==='out-of-order'){assert.deepEqual(r.clocks,Array.from({length:8},(_,i)=>`2026-12-23T10:00:0${i}Z`));assert.equal(new Set(r.ids).size,8);}
   if(scenario==='duplicate-call'){assert.equal(r.valid,true);assert.equal(r.handlerCalls,1);assert.equal(inboundReplies,1);assert.ok(r.diagnostics.includes('DUPLICATE_CALL'));}
   if(scenario==='malformed-valid'){assert.equal(r.valid,true);assert.equal(r.diagnostics.filter(d=>d==='MALFORMED_FRAME').length,2);}
   if(scenario==='binary')assert.equal(r.code,'BINARY_FRAME_REJECTED');
   if(['no-subprotocol','wrong-subprotocol','upgrade-rejected'].includes(scenario))assert.equal(r.code,'HANDSHAKE_REJECTED');
   if(scenario==='handshake-timeout')assert.equal(r.code,'HANDSHAKE_TIMEOUT');
   if(scenario==='close-unresponsive')assert.equal(r.forced,true);
   if(['outgoing-oversize','utf8-oversize'].includes(scenario)){assert.equal(r.code,'FormationViolation');assert.equal(r.frames,0);}
   if(scenario==='outgoing-snapshot'){assert.equal(r.status,'Accepted');assert.equal(r.vendor,'Initial vendor');}
   if(scenario==='incoming-sink-failure')assert.ok(r.diagnostics.includes('EVIDENCE_OR_HANDLER_FAILURE'));
   if(scenario==='nonlocal-endpoint'){assert.equal(r.code,'INVALID_LOCAL_ENDPOINT');assert.equal(connections,0);}
   if(['timeout-before-send','timeout-response'].includes(scenario)){
    assert.equal(r.first,'STEP_TIMEOUT');assert.equal(r.valid,true);
    assert.equal(calls,scenario==='timeout-before-send'?1:2);
    if(scenario==='timeout-response')assert.ok(r.diagnostics.includes('LATE_RESPONSE'));
   }
   if(scenario==='reconnect-cycles'){assert.equal(r.valid,true);assert.equal(r.epochs.length,20);assert.equal(new Set(r.epochs).size,20);assert.equal(connections,20);assert.equal(calls,20);}
   if(['sink-revoked','cancel-before-send','outgoing-oversize','utf8-oversize','after-close'].includes(scenario))assert.equal(calls,0);
   report.cases.push({scenario,passed:true,milliseconds:Date.now()-started,result:r});console.log(`Native OCPP ${scenario}: passed`);
  }finally{
   clearTimeout(timeout);for(const timer of timers)clearTimeout(timer);
   if(binary.exitCode===null){binary.kill('SIGKILL');await new Promise(resolve=>binary.once('exit',resolve));}
   for(const socket of server.clients)socket.terminate();for(const socket of rawSockets)socket.destroy();
   await new Promise(resolve=>server.close(resolve));
  }
 }
 report.passed=true;
}finally{
 report.finishedAt=new Date().toISOString();report.sources={};
 for(const file of ['apps/api/ocpp16.ts','apps/api/ocpp-qualification.ts','tests/ocpp_native.mjs'])report.sources[file]=createHash('sha256').update(await readFile(file)).digest('hex');
 await mkdir('.local/qualification',{recursive:true});await writeFile('.local/qualification/dev002-client.json',JSON.stringify(report,null,2)+'\n');
}
