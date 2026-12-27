/** Pure actual functions only. SQL exclusion semantics require the separate owned-PG fixture. */
import{test}from'node:test';import assert from'node:assert/strict';
import{sharedRunnerRunSql,selectedRunExecutor}from'../../../apps/api/run_dispatch';
import{OCPP201_INTERNAL_PROTOCOL as protocol,OCPP201_INTERNAL_BASELINE as baseline,OCPP201_INTERNAL_PROFILE as profile}from'../../../packages/contracts/ocpp201_runtime';
const invalid:any[]=['','r;DELETE','r.x','r)','x'.repeat(65),'r\n','r\r\n','x'.repeat(64)+'\n','r\u2028','r\u2029',null,1,{},[],true];
for(const[i,value]of invalid.entries())test('compiled alias rejects invalid input '+i,()=>assert.throws(()=>sharedRunnerRunSql(value)));
for(const alias of ['r','reservation','_w','a'.repeat(64)])test('compiled alias accepts exact original alphabet '+alias.length,()=>assert.equal(typeof sharedRunnerRunSql(alias),'string'));
const five={protocol,baseline,profile,engineRevision:'local-native-runner201@1',transportRevision:'local-ocpp201-transport@1'};
test('known legacy snapshots retain original executor selection',()=>{for(const s of [{},{protocol:'OCPP 1.6J'},{model:{protocol:'OCPP 1.6J'}}])assert.equal(selectedRunExecutor(s),'OCPP16');});
test('complete selected original five-action profile retains its executor',()=>assert.equal(selectedRunExecutor(five),'OCPP201'));
test('later or unknown protocols cannot fall into the legacy executor',()=>{for(const p of ['OCPP 2.0.1','OCPP 2.1','Unselected'])assert.equal(selectedRunExecutor({protocol:p}),'Unavailable');});
test('malformed executor metadata remains unavailable',()=>{for(const s of [null,[],{protocol:1},{model:{protocol:3}},{baseline:{}},{profile:false},{engineRevision:1},{transportRevision:[]},{suite:{definition:{format:99}}}])assert.equal(selectedRunExecutor(s),'Unavailable');});
test('partial five-action selection cannot silently become legacy',()=>{for(const field of ['baseline','profile','engineRevision','transportRevision'])assert.equal(selectedRunExecutor({...five,[field]:'Unselected'}),'Unavailable');});
test('existing later-profile namespace guards remain closed',()=>{for(const s of [{baseline:'ocpp21-unselected'},{profile:'local-ocpp21-unselected'},{engineRevision:'local-native-runner209@1'},{suite:{definition:{format:'local-ocpp21-unselected'}}}])assert.equal(selectedRunExecutor(s),'Unavailable');});
