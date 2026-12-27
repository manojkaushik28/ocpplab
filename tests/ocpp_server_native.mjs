// Node is a controlled client; admission, framing and handlers are native Perry.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {get,request} from 'node:http';
import {createServer} from 'node:net';
import {createInterface} from 'node:readline';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import WebSocket from 'ws';
const report={task:'DEV-002',startedAt:new Date().toISOString(),cases:[],passed:false};
const fixture=spawn('.local/native/ocpp-server-qualification',[],{env:{...process.env,LAB_MODE:'local'}});
let stderr='';fixture.stderr.on('data',b=>stderr+=b);
const lines=[];let readyResolve;
const ready=new Promise(resolve=>readyResolve=resolve);
const output=createInterface({input:fixture.stdout});output.on('line',line=>{const data=JSON.parse(line);lines.push(data);if(data.port)readyResolve(data);});
const exited=new Promise(resolve=>fixture.once('close',(code,signal)=>resolve({code,signal})));
const watchdog=setTimeout(()=>fixture.kill('SIGKILL'),10000);
let client;
function httpStatus(port,path,upgrade=false){
 return new Promise((resolve,reject)=>{
  const req=request({host:'127.0.0.1',port,path,method:'GET',headers:upgrade?{Connection:'Upgrade',Upgrade:'websocket',
   'Sec-WebSocket-Version':'12','Sec-WebSocket-Key':'AAAAAAAAAAAAAAAAAAAAAA==','Sec-WebSocket-Protocol':'ocpp1.6'}:{}},res=>{res.resume();resolve(res.statusCode);});
  req.on('upgrade',(_res,socket)=>{socket.destroy();resolve(101);});
  req.on('error',error=>{if(upgrade&&error.code==='ECONNRESET')resolve(0);else reject(error);});
  req.setTimeout(1500,()=>{req.destroy();reject(new Error('Native HTTP boundary timeout'));});req.end();
 });
}
async function denied(url,protocols){
 const socket=protocols===undefined?new WebSocket(url):new WebSocket(url,protocols);
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{socket.terminate();reject(new Error('Rejected upgrade did not settle'));},1500);
  socket.on('error',()=>{});
  socket.once('unexpected-response',(_request,response)=>{clearTimeout(timer);response.resume();socket.terminate();resolve(response.statusCode);});
  socket.once('open',()=>{clearTimeout(timer);socket.close();reject(new Error('An unapproved connection was admitted'));});
 });
}
function nextMessage(socket){
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Native response timeout')),1500);
  socket.once('message',data=>{clearTimeout(timer);resolve(JSON.parse(data.toString()));});socket.once('error',error=>{clearTimeout(timer);reject(error);});});
}
try{
 const location=await Promise.race([ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Native server startup timeout: '+stderr)),3000))]);
 const url=`ws://127.0.0.1:${location.port}${location.route}`;
 assert.equal(await httpStatus(location.port,location.route),426);report.cases.push('Non-upgrade HTTP refused');
 assert.notEqual(await httpStatus(location.port,location.route,true),101);report.cases.push('Unsupported WebSocket version refused');
 assert.equal(await denied(url+'/wrong',['ocpp1.6']),404);report.cases.push('Wrong path refused');
 assert.equal(await denied(url),404);report.cases.push('Missing OCPP subprotocol refused without consuming admission');
 assert.equal(await denied(url,['ocpp2.0.1']),404);report.cases.push('Wrong OCPP subprotocol refused without consuming admission');
 client=new WebSocket(url,['unselected','ocpp1.6']);
 await new Promise((resolve,reject)=>{client.once('open',resolve);client.once('error',reject);});
 assert.equal(client.protocol,'ocpp1.6');report.cases.push('Valid offered OCPP subprotocol selected after rejected attempts');
 assert.equal(await denied(url,['ocpp1.6']),404);report.cases.push('Second station refused');
 const boot=JSON.stringify([2,'boot','BootNotification',{chargePointVendor:'EV Charging Lab',chargePointModel:'Native fixture'}]);
 let pending=nextMessage(client);client.send(boot.slice(0,24),{fin:false});client.send(boot.slice(24),{fin:true});
 const response=await pending;assert.equal(response[0],3);assert.equal(response[1],'boot');assert.equal(response[2].status,'Accepted');report.cases.push('Fragmented valid CALL assembled and correlated');
 let replies=0;client.on('message',()=>replies++);
 pending=nextMessage(client);const heartbeat=JSON.stringify([2,'heartbeat','Heartbeat',{}]);client.send(heartbeat);client.send(heartbeat);
 const beat=await pending;assert.equal(beat[1],'heartbeat');assert.ok(Number.isFinite(Date.parse(beat[2].currentTime)));
 await new Promise(resolve=>setTimeout(resolve,30));assert.equal(replies,1);report.cases.push('Duplicate incoming CALL has one handler response');
 const closed=new Promise(resolve=>client.once('close',code=>resolve(code)));
 client.send('x'.repeat(32768),{fin:false});client.send('x'.repeat(32769),{fin:true});
 assert.equal(await closed,1009);report.cases.push('Oversized fragmented message rejected by aggregate byte bound');
 const exit=await exited;assert.equal(exit.code,0,stderr);assert.equal(exit.signal,null);
 const summary=lines.at(-1);assert.equal(summary.closed,true);assert.equal(summary.captured,4);assert.ok(summary.diagnostics.includes('DUPLICATE_CALL'));
 const reuse=createServer();await new Promise((resolve,reject)=>{reuse.once('error',reject);reuse.listen(location.port,'127.0.0.1',resolve);});
 await new Promise(resolve=>reuse.close(resolve));report.cases.push('Native listener exits and its port is reusable');
 report.passed=true;report.summary=summary;console.log(`Native OCPP admission/fragmentation/close: ${report.cases.length} checks passed`);
}finally{
 clearTimeout(watchdog);if(client&&client.readyState!==WebSocket.CLOSED)client.terminate();
 if(fixture.exitCode===null){fixture.kill('SIGKILL');await exited;}
 output.close();report.finishedAt=new Date().toISOString();report.sources={};
 for(const file of ['apps/api/ocpp16.ts','apps/api/reference_csms.ts','apps/api/ocpp-server-qualification.ts','tests/ocpp_server_native.mjs'])report.sources[file]=createHash('sha256').update(await readFile(file)).digest('hex');
 await mkdir('.local/qualification',{recursive:true});await writeFile('.local/qualification/dev002-server.json',JSON.stringify(report,null,2)+'\n');
}
