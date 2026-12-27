/** Actual policy/lifetime classes; explicitly ControlledFixture SQL rows only. */
import assert from 'node:assert/strict';
import {TransactionLifetime} from '../../../apps/api/device201/authority/lifetime';
import {AuthorityFault} from '../../../apps/api/device201/authority/authority';
import {lockOriginalHumanPolicy as baselinePolicy} from './policy_baseline';
import {lockOriginalHumanPolicy as candidatePolicy} from '../../../apps/api/device201/authority/policy';
import * as current from '../../../apps/api/device201/prepared_select';
import * as baseline from './prepared_baseline';

const cases:{name:string;body:()=>unknown|Promise<unknown>}[]=[];
const test=(name:string,body:()=>unknown|Promise<unknown>)=>cases.push({name,body});
const original=(principal='owner:one@example.com',overrides:any={})=>({principal,authorityKind:'HumanSession',accountSecurityRevision:7,acr:'2',...overrides}) as any;
const descriptor=()=>current.preparedCurrentAccount(['owner:one@example.com']);
function fixture(rows:any[]=[{security_revision:7,mfa_required:false}]){
 const calls:any[][]=[];let supplied=rows;
 const actual={query:async(...args:any[])=>{calls.push(args);return {rows:supplied};}};
 const life=new TransactionLifetime(),client=life.client(actual as any);
 return {calls,actual,life,client,setRows:(v:any[])=>supplied=v};
}
async function code(body:()=>Promise<unknown>){try{await body();return null;}catch(e){assert(e instanceof AuthorityFault);return (e as AuthorityFault).code;}}

test('new exact fixed name, text, arity and fresh copied vector',()=>{
 const a=descriptor(),b=descriptor();assert.equal(a.name,'evlab_d201_current_account_v1');assert.equal(a.text,'SELECT security_revision,mfa_required FROM evlab.users WHERE id=$1 FOR SHARE');assert.deepEqual(a.values,['owner:one@example.com']);assert.notEqual(a,b);assert.notEqual(a.values,b.values);const copy=current.copyFixedPreparedSelect(a)!;assert.deepEqual(copy,a);assert.notEqual(copy,a);assert.notEqual(copy.values,a.values);
});
test('helper copies supplied vector immediately',()=>{const v=['original'];const q=current.preparedCurrentAccount(v);v[0]='replacement';assert.deepEqual(q.values,['original']);});
for(const principal of ['x','user_name','user-name','user.name','user:kind@example.com','x'.repeat(128)])test('accepted original principal domain '+principal.length+' '+cases.length,()=>{assert(current.copyFixedPreparedSelect(current.preparedCurrentAccount([principal])));});
const invalid:{name:string;make:()=>unknown}[]=[
 {name:'missing name',make:()=>({text:current.CURRENT_ACCOUNT_SQL,values:['owner']})},
 {name:'missing text',make:()=>({name:current.CURRENT_ACCOUNT_NAME,values:['owner']})},
 {name:'missing values',make:()=>({name:current.CURRENT_ACCOUNT_NAME,text:current.CURRENT_ACCOUNT_SQL})},
 {name:'unknown name',make:()=>({...descriptor(),name:'caller_plan'})},
 {name:'changed SQL byte',make:()=>({...descriptor(),text:current.CURRENT_ACCOUNT_SQL+' '})},
 {name:'other fixed SQL paired with account name',make:()=>({...descriptor(),text:current.ADMISSION_SQL})},
 {name:'zero arity',make:()=>({...descriptor(),values:[]})},
 {name:'two arity',make:()=>({...descriptor(),values:['a','b']})},
 {name:'object principal',make:()=>({...descriptor(),values:[{toPostgres(){throw Error('must not execute')}}]})},
 {name:'null principal',make:()=>({...descriptor(),values:[null]})},
 {name:'numeric principal',make:()=>({...descriptor(),values:[1]})},
 {name:'empty principal',make:()=>({...descriptor(),values:['']})},
 {name:'overlong principal',make:()=>({...descriptor(),values:['x'.repeat(129)]})},
 {name:'slash principal',make:()=>({...descriptor(),values:['bad/value']})},
 {name:'embedded LF principal',make:()=>({...descriptor(),values:['bad\nvalue']})},
 {name:'extra option',make:()=>({...descriptor(),rowMode:'array'})},
 {name:'hidden option',make:()=>Object.defineProperty(descriptor(),'hidden',{value:true})},
 {name:'symbol option',make:()=>Object.assign(descriptor(),{[Symbol('option')]:true})},
 {name:'nonplain descriptor',make:()=>Object.assign(Object.create({borrowed:true}),descriptor())},
 {name:'array descriptor',make:()=>Object.assign([],descriptor())},
 {name:'nonarray values',make:()=>({...descriptor(),values:{0:'owner',length:1}})},
 {name:'sparse vector',make:()=>{const q=descriptor();delete (q.values as any)[0];return q;}},
 {name:'inherited vector index',make:()=>{const q=descriptor();delete (q.values as any)[0];Object.setPrototypeOf(q.values,{0:'owner'});return q;}},
 {name:'array hidden field',make:()=>{const q=descriptor();Object.defineProperty(q.values,'hidden',{value:true});return q;}},
 {name:'array symbol field',make:()=>{const q=descriptor();(q.values as any)[Symbol('v')]=true;return q;}},
];
for(const v of invalid)test('closed descriptor rejects '+v.name+' before SQL and remains sticky',async()=>{const f=fixture();assert.equal(current.copyFixedPreparedSelect(v.make()),null);await assert.rejects(async()=>f.client.query(v.make() as any),{code:'EXECUTION_SQL_SHAPE_INVALID'});await assert.rejects(async()=>f.client.query('SELECT original'),{code:'EXECUTION_SQL_SHAPE_INVALID'});assert.equal(f.calls.length,0);});
test('descriptor accessor rejected without getter invocation',()=>{let n=0;const q=descriptor();Object.defineProperty(q,'text',{get(){n++;throw Error('must not invoke')}});assert.equal(current.copyFixedPreparedSelect(q),null);assert.equal(n,0);});
test('vector accessor rejected without getter invocation',()=>{let n=0;const q=descriptor();Object.defineProperty(q.values,'0',{get(){n++;throw Error('must not invoke')}});assert.equal(current.copyFixedPreparedSelect(q),null);assert.equal(n,0);});
test('null prototype descriptor and own scalar vector accepted',()=>{const q=Object.assign(Object.create(null),descriptor());Object.setPrototypeOf(q.values,null);assert.deepEqual(current.copyFixedPreparedSelect(q),descriptor());});
test('new statement passes original actual lifetime Checking guard unchanged',async()=>{const f=fixture();f.life.phase='Checking';await candidatePolicy(f.client,original(),false);await f.life.requireSettled();assert.equal(f.calls.length,1);assert.equal(f.calls[0].length,1);assert.deepEqual(f.calls[0][0],descriptor());});
test('descriptor and principal snapshot cannot mutate before deferred query',async()=>{const f=fixture(),q=descriptor();const pending=f.client.query(q);q.values[0]='foreign';q.text='SELECT changed';await pending;assert.deepEqual(f.calls[0][0],descriptor());});
test('every policy invocation executes again with fresh principal and fresh row',async()=>{const f=fixture();await candidatePolicy(f.client,original('owner-one'),false);f.setRows([{security_revision:8,mfa_required:false}]);assert.equal(await code(()=>candidatePolicy(f.client,original('owner-two'),false)),'ORIGINAL_ACCOUNT_POLICY_REVOKED');assert.equal(f.calls.length,2);assert.deepEqual(f.calls.map(x=>x[0].values),[['owner-one'],['owner-two']]);assert.notEqual(f.calls[0][0].values,f.calls[1][0].values);});
test('policy leaves original supplied client receiver intact',async()=>{let n=0;const client:any={query:async function(this:any,q:any){assert.equal(this,client);assert.equal(q.name,current.CURRENT_ACCOUNT_NAME);n++;return {rows:[{security_revision:7,mfa_required:false}]};}};await candidatePolicy(client,original(),false);assert.equal(n,1);});
test('underlying SQL rejection retains exact object identity and no retry',async()=>{const marker=Object.freeze({safe:'SQL_FAILURE'});let n=0,actual:unknown;try{await candidatePolicy({query:async()=>{n++;throw marker}} as any,original(),false);}catch(e){actual=e;}assert.equal(actual,marker);assert.equal(n,1);});
test('closed lifetime rejects escaped account reader without SQL',async()=>{const f=fixture(),query=f.client.query;f.life.phase='Closed';await assert.rejects(async()=>query(descriptor()),{code:'EXECUTION_SCOPE_CLOSED'});assert.equal(f.calls.length,0);});
test('new read does not permit Checking writes and denial stays sticky',async()=>{const f=fixture();f.life.phase='Checking';await candidatePolicy(f.client,original(),false);await assert.rejects(async()=>f.client.query('UPDATE forbidden'),{code:'EXECUTION_CHECK_ONLY'});await assert.rejects(async()=>candidatePolicy(f.client,original(),false),{code:'EXECUTION_CHECK_ONLY'});assert.equal(f.calls.length,1);});
test('pending new read is drained and original unawaited-operation failure retained',async()=>{let enter!:()=>void,release!:()=>void;const entered=new Promise<void>(r=>enter=r),hold=new Promise<void>(r=>release=r),life=new TransactionLifetime();const client=life.client({query:async()=>{enter();await hold;return {rows:[{security_revision:7,mfa_required:false}]}}} as any);const pending=candidatePolicy(client,original(),false);await entered;const settled=assert.rejects(()=>life.requireSettled(),{code:'EXECUTION_OPERATION_NOT_AWAITED'});release();await pending;await settled;});
const pairs:[string,(v:string[])=>any,(v:string[])=>any,string[]][]=[
 ['admission',current.preparedAdmission,baseline.preparedAdmission,['w','e','r','s']],
 ['presence',current.preparedSourcePresence,baseline.preparedSourcePresence,['w','e','r']],
 ['creator',current.preparedRunCreatorReservation,baseline.preparedRunCreatorReservation,['w','e','r']],
 ['guard',current.preparedRunGuard,baseline.preparedRunGuard,['w','e','r','s']],
 ['membership',current.preparedMembershipScope,baseline.preparedMembershipScope,['w','e','owner@example.com']],
 ['authority',current.preparedAuthorityRequest,baseline.preparedAuthorityRequest,['w','e','r','Command','resource:1']],
];
for(const [name,newFn,oldFn,v] of pairs)test('original '+name+' named plan bytes, accepted vector and wrong pairing unchanged',()=>{const before=oldFn(v),after=newFn(v);assert.deepEqual(after,before);assert.deepEqual(current.copyFixedPreparedSelect(after),baseline.copyFixedPreparedSelect(before));assert.equal(current.copyFixedPreparedSelect({...after,text:current.CURRENT_ACCOUNT_SQL}),null);});
const policies:{name:string;rows:any[];o?:any;admin?:boolean;expected:string|null}[]=[
 {name:'valid operator',rows:[{security_revision:7,mfa_required:false}],expected:null},
 {name:'valid MFA',rows:[{security_revision:7,mfa_required:true}],expected:null},
 {name:'missing',rows:[],expected:'ORIGINAL_ACCOUNT_POLICY_REVOKED'},
 {name:'duplicate',rows:[{security_revision:7,mfa_required:false},{security_revision:7,mfa_required:false}],expected:'ORIGINAL_ACCOUNT_POLICY_REVOKED'},
 {name:'changed revision',rows:[{security_revision:8,mfa_required:false}],expected:'ORIGINAL_ACCOUNT_POLICY_REVOKED'},
 {name:'zero revision',rows:[{security_revision:0,mfa_required:false}],expected:'ORIGINAL_ACCOUNT_POLICY_REVOKED'},
 {name:'fractional revision',rows:[{security_revision:7.5,mfa_required:false}],expected:'ORIGINAL_ACCOUNT_POLICY_REVOKED'},
 {name:'string revision',rows:[{security_revision:'7',mfa_required:false}],expected:'ORIGINAL_ACCOUNT_POLICY_REVOKED'},
 {name:'invalid MFA',rows:[{security_revision:7,mfa_required:'false'}],expected:'ORIGINAL_ACCOUNT_POLICY_REVOKED'},
 {name:'credential kind',rows:[{security_revision:7,mfa_required:false}],o:{authorityKind:'DeveloperCredential'},expected:'ORIGINAL_ACCOUNT_POLICY_REVOKED'},
 {name:'MFA low ACR',rows:[{security_revision:7,mfa_required:true}],o:{acr:'1'},expected:'MFA_REQUIRED'},
 {name:'admin low ACR',rows:[{security_revision:7,mfa_required:false}],o:{acr:'1'},admin:true,expected:'MFA_REQUIRED'},
 {name:'operator low ACR allowed if MFA not required',rows:[{security_revision:7,mfa_required:false}],o:{acr:'1'},expected:null},
];
for(const p of policies)test('exact baseline policy domain '+p.name,async()=>{const calls:any[][]=[];const client:any={query:async(...args:any[])=>{calls.push(args);return {rows:p.rows};}};const a=await code(()=>baselinePolicy(client,original('owner',p.o),p.admin??false)),b=await code(()=>candidatePolicy(client,original('owner',p.o),p.admin??false));assert.equal(a,p.expected);assert.equal(b,a);assert.equal(calls.length,2);assert.deepEqual(calls[0],[current.CURRENT_ACCOUNT_SQL,['owner']]);assert.deepEqual(calls[1],[current.preparedCurrentAccount(['owner'])]);});

async function main(){if(process.argv.length!==3||process.argv[2]!=='controlled-current-account-v1'){process.stdout.write(JSON.stringify({status:'Denied',code:'OWNED_CONTROLLED_INPUT_REQUIRED',executedCases:0})+'\n');process.exitCode=64;return;}assert.equal(cases.length,63);let completed=0;for(const c of cases){try{await c.body();completed++;}catch{process.stdout.write(JSON.stringify({status:'Failed',classification:'ControlledFixture',completedCases:completed,failedCase:c.name})+'\n');process.exitCode=1;return;}}process.stdout.write(JSON.stringify({status:'Passed',classification:'ControlledFixture',completedCases:completed,names:cases.map(c=>c.name),realDatabase:false,realIAM:false,native:false})+'\n');}
void main().catch(()=>{process.stderr.write('CONTROLLED_CURRENT_ACCOUNT_FAILED\n');process.exitCode=1;});
