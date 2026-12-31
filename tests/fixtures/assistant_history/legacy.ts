import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,writeFileSync,chmodSync,unlinkSync,rmSync} from 'node:fs';import path from'node:path';
import {createAssistantJob}from'../../../apps/api/assistant';
const dir=mkdtempSync(path.join(process.cwd(),'.local/history-legacy-')),config=dir+'/policy.json';process.env.LAB_ASSISTANT_HISTORY_POLICY=config;
const fixturePolicy={revision:'controlled-unit',retentionSeconds:3600,periodStart:'2026-12-01T00:00:00.000Z',periodEnd:'2027-01-01T00:00:00.000Z',callLimit:1,unit:'admittedAssistantJobs'};
const scope={principal:'engineer',workspaceId:'pilot',environmentId:'local',role:'Operator' as const};
const input={question:'Current empty view?',intent:'fleet-summary'};
function policy(){writeFileSync(config,JSON.stringify(fixturePolicy),{mode:0o600});chmodSync(config,0o600);}
class Client{
 spent=0;chargeAttempts=0;jobs:any[]=[];requests=new Map<string,any>();
 async query(text:string,p:any[]=[]):Promise<any>{
  if(['BEGIN','COMMIT','ROLLBACK'].includes(text)||text.startsWith('SELECT id FROM evlab.workspaces'))return{rows:[]};
  if(text.startsWith('SELECT body,result FROM evlab.idempotency'))return{rows:this.requests.has(p[4])?[this.requests.get(p[4])]:[]};
  if(text.startsWith('SELECT count(*)::int AS n FROM evlab.assistant_jobs'))return{rows:[{n:this.jobs.length}]};
  if(text.startsWith('INSERT INTO evlab.assistant_call_budgets'))return{rows:[]};
  if(text.startsWith('UPDATE evlab.assistant_call_budgets')){this.chargeAttempts++;if(this.spent>=1)return{rows:[]};return{rows:[{spent:String(++this.spent),limit:'1'}]};}
  if(text.startsWith('INSERT INTO evlab.assistant_jobs')){const row={id:p[2],state:'Queued',intent:p[4],runId:null,createdAt:'2026-12-01T00:00:00.000Z',startedAt:null,finishedAt:null,expiresAt:'2027-01-01T00:00:00.000Z',reason:null,answer:null,evidence:[],presentation:{},fresh:true};this.jobs.push(row);return{rows:[row]};}
  if(text.startsWith('INSERT INTO evlab.idempotency')){this.requests.set(p[4],{body:p[5],result:JSON.parse(p[6])});return{rows:[]};}
  if(text.includes('clock_timestamp() AS "observedAt"'))return{rows:[{...this.jobs.find(j=>j.id===p[2]),observedAt:'2026-12-01T00:00:01.000Z'}]};
  if(text.startsWith('SELECT evlab.assistant_evidence_live'))return{rows:[{fresh:true}]};
  throw Error('UNREVIEWED_CONTROLLED_SQL');
 }
}
const run=(c:Client,key:string,body=input)=>createAssistantJob(c as any,scope,body,key,'controlled-request');
test('configured legacy admission uses actual shared quota helper',async()=>{policy();const c=new Client();await run(c,'first');assert.equal(c.spent,1);assert.equal(c.jobs.length,1);});
test('original legacy replay never double-charges or redispatches',async()=>{policy();const c=new Client(),first=await run(c,'first'),again=await run(c,'first');assert.equal(first.id,again.id);assert.equal(c.spent,1);assert.equal(c.chargeAttempts,1);assert.equal(c.jobs.length,1);});
test('new legacy request cannot bypass configured exhausted quota',async()=>{policy();const c=new Client();await run(c,'first');await assert.rejects(run(c,'second'),{code:'AI_BUDGET_EXHAUSTED'});assert.equal(c.jobs.length,1);assert.equal(c.spent,1);});
test('changed legacy replay refuses before quota or new job',async()=>{policy();const c=new Client();await run(c,'first');await assert.rejects(run(c,'first',{...input,question:'Changed'}),{code:'IDEMPOTENCY_CONFLICT'});assert.equal(c.chargeAttempts,1);assert.equal(c.jobs.length,1);});
test('absent policy preserves legacy availability-bound behavior',async()=>{try{unlinkSync(config);}catch{}const c=new Client();await run(c,'old-compatible');assert.equal(c.jobs.length,1);assert.equal(c.spent,0);assert.equal(c.chargeAttempts,0);});
test('unsafe configured file cannot opt out of quota',async()=>{policy();chmodSync(config,0o644);const c=new Client();await assert.rejects(run(c,'unsafe'),{code:'AI_HISTORY_NOT_CONFIGURED'});assert.equal(c.jobs.length,0);assert.equal(c.chargeAttempts,0);});
test.after(()=>{delete process.env.LAB_ASSISTANT_HISTORY_POLICY;rmSync(dir,{recursive:true});});
