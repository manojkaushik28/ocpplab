import test from 'node:test';
import assert from 'node:assert/strict';
import {suiteScreen,bindRuns} from '../../../apps/console/runs';
import {workflowTemplate} from '../../../packages/contracts/workflow';
import {DOM,Node} from '../fleet_recovery/dom';
import {base,workspace} from './ports';

const account='operator@example.invalid';
const key=(principal=account)=>'evlab:workflow-draft@1:'+base+':'+encodeURIComponent(principal);
const oldParent='suite-original@2';
const original=JSON.stringify(workflowTemplate('registration@1'),null,2);
const draft=(text=original,parent=oldParent)=>JSON.stringify({version:1,text,parent,savedAt:'2026-12-25T00:00:00.000Z'});
const preference='/w/owned/e/local';
const location={pathname:preference+'/suites',search:'',hash:''};
const stored=new Map<string,string>();
const writes:string[]=[],removals:string[]=[];
let denyRead=false,denyWrite=false,denyRemove=false;
const storage={
 getItem(name:string){if(denyRead)throw new DOMException('private detail','SecurityError');return stored.get(name)??null;},
 setItem(name:string,value:string){if(denyWrite)throw new DOMException('private detail','QuotaExceededError');writes.push(name);stored.set(name,value);},
 removeItem(name:string){if(denyRemove)throw new DOMException('private detail','SecurityError');removals.push(name);stored.delete(name);}
};
const timers=new Map<number,{fn:()=>void;ms:number}>();
let sequence=0;
const timer=(fn:()=>void,ms:number)=>{const id=++sequence;timers.set(id,{fn,ms});return id;};
const clearTimer=(id:number)=>timers.delete(id);
const globals={sessionStorage:storage,location,window:{setTimeout:timer},clearTimeout:clearTimer};
for(const [name,value] of Object.entries(globals))Object.defineProperty(globalThis,name,{value,configurable:true});
const validity=new WeakMap<Node,string>();
Object.defineProperties(Node.prototype,{
 validity:{get(){return {customError:!!validity.get(this)};}},
 setCustomValidity:{value:function(text:string){validity.set(this,text);}},
 checkValidity:{value:function(){return !this.querySelectorAll('input,textarea').some((node:Node)=>!!validity.get(node));}}
});
const tick=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
const hold=()=>{let resolve!:(value:any)=>void;const promise=new Promise<any>(done=>{resolve=done;});return {promise,resolve};};
function flush(){
 assert.equal(timers.size,1);
 const [id,task]=[...timers.entries()][0];
 assert.equal(task.ms,500);
 timers.delete(id);
 task.fn();
}

let dom:DOM,refreshed=0;
const requests:{path:string;options:RequestInit}[]=[];
let respond:(path:string,options:RequestInit)=>Promise<any>=async()=>({revisionId:'published@3'});
const get=(name:string)=>dom.get(name);
const editor=()=>get('suite-json');
const parent=()=>get('suite-parent');
const status=()=>get('workflow-autosave-status');
const retry=()=>get('workflow-retry');
const restore=()=>get('workflow-restore');
const discard=()=>get('workflow-discard');
const click=(control:Node)=>{control.focus();control.click();};
const edit=(text:string)=>dom.edit('suite-json',text);
const saved=()=>JSON.parse(stored.get(key())!);
const submit=async()=>{get('suite-form').emit('submit');await tick();};
const upload=async(file:Promise<string>)=>{
 const input=get('suite-import');
 Object.assign(input,{files:[{size:120,text:()=>file}]});
 input.dispatchEvent({target:input,currentTarget:input,type:'change',bubbles:true});
 await tick();
};
async function mount(principal=account){
 timers.clear();
 requests.length=0;
 refreshed=0;
 const markup=await suiteScreen(async()=>({items:[],nextCursor:null}),false);
 dom=new DOM().install(markup);
 const query=dom.querySelector.bind(dom);
 dom.querySelector=(name:string)=>name==='#suite-form button[type=submit]'?get('suite-form').querySelector('button[type=submit]'):query(name);
 for(const field of dom.querySelectorAll('textarea'))field.value=field.textContent;
 bindRuns(async(path,options={})=>{requests.push({path,options});return respond(path,options);},async()=>{refreshed++;},principal);
}
test.beforeEach(()=>{
 workspace(preference);
 denyRead=denyWrite=denyRemove=false;
 stored.clear();writes.length=removals.length=0;
 respond=async()=>({revisionId:'published@3'});
});

test('empty tab starts without a write or automatic restoration',async()=>{
 await mount();
 assert.equal(writes.length,0);
 assert.ok(restore().hidden&&retry().hidden&&discard().hidden);
 assert.equal(status().getAttribute('role'),'status');
 assert.equal(requests.length,0);
});

test('quota failure keeps exact edits and retry succeeds without a second save',async()=>{
 await mount();
 denyWrite=true;
 edit(original);
 flush();
 assert.equal(editor().value,original);
 assert.equal(retry().hidden,false);
 assert.doesNotMatch(status().textContent,/private detail/);
 denyWrite=false;
 click(retry());
 assert.deepEqual(writes,[key()]);
 assert.equal(saved().text,original);
 assert.ok(retry().hidden);
 assert.equal(dom.activeElement,status());
 assert.equal(timers.size,0);
});

test('repeated refusal leaves focus and in-memory content on the retry path',async()=>{
 await mount();
 denyWrite=true;
 edit(original);
 flush();
 click(retry());
 assert.equal(dom.activeElement,retry());
 assert.equal(editor().value,original);
 assert.equal(writes.length,0);
});

test('manual retry cancels a pending timer and stores the latest current edit',async()=>{
 await mount();
 denyWrite=true;
 edit(original);
 flush();
 edit('invalid latest text');
 denyWrite=false;
 click(retry());
 assert.equal(timers.size,0);
 assert.equal(saved().text,'invalid latest text');
 assert.equal(writes.length,1);
});

test('automatic recovery moves focus only if it hides a focused retry control',async()=>{
 await mount();
 denyWrite=true;
 edit(original);flush();
 denyWrite=false;
 edit('latest text');
 retry().focus();
 flush();
 assert.equal(dom.activeElement,status());
 edit(original);
 editor().focus();
 flush();
 assert.equal(dom.activeElement,editor());
});

test('read denial followed by regrant does not autosave an untouched default',async()=>{
 denyRead=true;
 await mount();
 denyRead=false;
 click(retry());
 assert.equal(writes.length,0);
 assert.equal(stored.size,0);
 assert.equal(dom.activeElement,status());
 assert.ok(retry().hidden);
});

test('regrant discovers a previous draft without overwriting it or the current text',async()=>{
 stored.set(key(),draft());
 denyRead=true;
 await mount();
 edit('current working text');
 assert.equal(timers.size,0);
 denyRead=false;
 click(retry());
 assert.equal(stored.get(key()),draft());
 assert.equal(editor().value,'current working text');
 assert.equal(writes.length,0);
 assert.equal(restore().hidden,false);
 assert.equal(dom.activeElement,status());
});

test('read access restored to an empty tab saves only current dirty text',async()=>{
 denyRead=true;
 await mount();
 edit(original);
 denyRead=false;
 click(retry());
 assert.equal(saved().text,original);
 assert.equal(writes.length,1);
 assert.ok(retry().hidden);
});

test('typing before review preserves the previous stored draft',async()=>{
 stored.set(key(),draft());
 await mount();
 edit('new in-memory work');
 assert.equal(timers.size,0);
 assert.equal(stored.get(key()),draft());
 assert.match(status().textContent,/in memory/);
 assert.equal(restore().hidden,false);
});

test('explicit restore applies original parent and text without rewriting the record',async()=>{
 stored.set(key(),draft());
 await mount();
 assert.notEqual(editor().value,original);
 click(restore());
 assert.equal(editor().value,original);
 assert.equal(parent().value,oldParent);
 assert.equal(dom.activeElement,editor());
 assert.match(get('suite-parent-status').textContent,/suite-original@2/);
 assert.match(status().textContent,/Review the original parent/);
 assert.equal(timers.size,0);
 assert.equal(writes.length,0);
 assert.equal(requests.length,0);
});

test('invalid JSON recovery keeps the valid canvas disabled and blocks publication',async()=>{
 stored.set(key(),draft('{'));
 await mount();
 const before=get('workflow-steps').textContent;
 click(restore());
 assert.equal(editor().value,'{');
 assert.equal(get('workflow-steps').textContent,before);
 assert.equal(get('workflow-structured').disabled,true);
 assert.equal(editor().getAttribute('aria-invalid'),'true');
 await submit();
 assert.equal(requests.length,0);
 assert.equal(stored.get(key()),draft('{'));
});

test('an invalid rule draft stays in memory until reference rules are repaired',async()=>{
 await mount();
 dom.edit('reference-rules','{');
 flush();
 assert.equal(stored.size,0);
 assert.match(status().textContent,/Reference-rule/);
 assert.equal(get('reference-rules').value,'{');
 click(retry());
 assert.equal(writes.length,0);
 dom.edit('reference-rules','[]');
 flush();
 assert.equal(writes.length,1);
 assert.deepEqual(JSON.parse(saved().text).reference.rules,[]);
});

test('too many UTF-8 bytes and oversized encoded storage cannot create unreadable entries',async()=>{
 await mount();
 for(const value of ['é'.repeat(8193),'\u0000'.repeat(4096)]){
  edit(value);
  flush();
  assert.equal(writes.length,0);
  assert.equal(editor().value,value);
  assert.equal(retry().hidden,false);
 }
});

test('malformed stored metadata remains protected until explicit discard',async()=>{
 for(const value of ['{',draft(original,'bad parent'),draft('x'.repeat(16385))]){
  stored.set(key(),value);
  await mount();
  assert.ok(restore().hidden);
  edit(original);
  click(retry());
  assert.equal(stored.get(key()),value);
  assert.equal(writes.length,0);
  click(discard());
  assert.equal(stored.size,0);
  assert.equal(dom.activeElement,status());
 }
});

test('a replaced record requires fresh review rather than restoring stale or unexpected text',async()=>{
 stored.set(key(),draft());
 await mount();
 const untouched=editor().value;
 stored.set(key(),draft('new prior version','other@1'));
 click(restore());
 assert.equal(editor().value,untouched);
 assert.equal(restore().hidden,false);
 click(restore());
 assert.equal(editor().value,'new prior version');
 assert.equal(parent().value,'other@1');
});

test('storage changed before an autosave timer cannot be overwritten',async()=>{
 await mount();
 edit('current text');
 stored.set(key(),draft());
 flush();
 assert.equal(writes.length,0);
 assert.equal(stored.get(key()),draft());
 assert.equal(restore().hidden,false);
});

test('failed discard retries removal rather than overwriting the stored record',async()=>{
 stored.set(key(),draft());
 await mount();
 const untouched=editor().value;
 denyRemove=true;
 click(discard());
 denyRemove=false;
 click(retry());
 assert.equal(writes.length,0);
 assert.equal(stored.size,0);
 assert.equal(editor().value,untouched);
 assert.equal(dom.activeElement,status());
});

test('discard cancels the pending timer and affects only the current scope',async()=>{
 await mount();
 edit(original);flush();
 stored.set(key('other'),draft());
 edit('next change');
 click(discard());
 assert.equal(timers.size,0);
 assert.equal(stored.has(key()),false);
 assert.equal(stored.has(key('other')),true);
 assert.equal(editor().value,'next change');
});

test('another environment or principal never adopts the original draft',async()=>{
 stored.set(key(),draft());
 await mount('different-user');
 assert.ok(restore().hidden);
 workspace('/w/owned/e/other');
 await mount();
 assert.ok(restore().hidden);
 assert.equal(writes.length,0);
});

test('confirmed publication removes only the owned tab draft and cancels late writes',async()=>{
 await mount();
 edit(original);flush();
 stored.set(key('other'),draft());
 edit(original);
 await submit();
 assert.equal(requests.length,1);
 assert.equal(refreshed,1);
 assert.equal(stored.has(key()),false);
 assert.equal(stored.has(key('other')),true);
 assert.equal(timers.size,0);
 edit('late input');
 assert.equal(timers.size,0);
});

test('publication conflict preserves original parent, draft and no automatic rebase',async()=>{
 stored.set(key(),draft());
 await mount();
 click(restore());
 respond=async()=>{throw Object.assign(Error('Revision conflict'),{status:409,code:'REVISION_CONFLICT'});};
 await submit();
 assert.match(requests[0].path,/suites\/suite-original@2\/revisions$/);
 assert.equal(refreshed,0);
 assert.equal(parent().value,oldParent);
 assert.equal(stored.get(key()),draft());
 assert.equal(removals.length,0);
});

test('cleanup refusal following publication only retries removal and never posts again',async()=>{
 await mount();
 edit(original);flush();
 denyRemove=true;
 await submit();
 assert.equal(retry().hidden,false);
 assert.match(status().textContent,/Publication confirmed/);
 denyRemove=false;
 click(retry());
 assert.equal(requests.length,1);
 assert.equal(stored.size,0);
 assert.equal(writes.length,1);
 assert.equal(dom.activeElement,status());
});

test('publishing unrelated work cannot erase an unreviewed saved tab draft',async()=>{
 stored.set(key(),draft());
 await mount();
 await submit();
 assert.equal(requests.length,1);
 assert.equal(stored.get(key()),draft());
 assert.equal(removals.length,0);
});

test('file import clears the parent before autosaving and never publishes',async()=>{
 await mount();
 parent().value=oldParent;
 await upload(Promise.resolve(original));
 flush();
 assert.equal(saved().parent,'');
 assert.equal(saved().text,original);
 assert.equal(requests.length,0);
});

test('late file selection cannot replace a newer edit or its parent revision',async()=>{
 await mount();
 parent().value=oldParent;
 const pending=hold();
 await upload(pending.promise);
 edit('newer manual text');
 pending.resolve(original);
 await tick();
 assert.equal(editor().value,'newer manual text');
 assert.equal(parent().value,oldParent);
 flush();
 assert.equal(saved().text,'newer manual text');
});

test('an unconfirmed publication receipt never removes a draft',async()=>{
 for(const response of [null,{}, {revisionId:'invalid'}, {revisionId:oldParent}]){
  stored.set(key(),draft());
  await mount();
  click(restore());
  respond=async()=>response;
  await submit();
  assert.equal(stored.get(key()),draft());
  assert.equal(refreshed,0);
  assert.equal(removals.length,0);
  assert.match(get('suite-status').textContent,/could not be confirmed/);
 }
});

test('a failed removal followed by a separate deletion cannot recreate a draft',async()=>{
 stored.set(key(),draft());
 await mount();
 edit('new in-memory work');
 denyRemove=true;
 click(discard());
 stored.delete(key());
 denyRemove=false;
 click(retry());
 assert.equal(writes.length,0);
 assert.equal(stored.size,0);
 assert.equal(editor().value,'new in-memory work');
});

test('a replaced tab record is retained after delayed publication',async()=>{
 await mount();
 edit(original);flush();
 const pending=hold();
 respond=()=>pending.promise;
 await submit();
 stored.set(key(),draft('different draft','new@4'));
 pending.resolve({revisionId:'published@3'});
 await tick();
 assert.equal(stored.get(key()),draft('different draft','new@4'));
 assert.equal(removals.length,0);
 assert.equal(refreshed,1);
});

test('a detached form cannot commit a pending write or remove a replacement record',async()=>{
 await mount();
 edit(original);
 const oldForm=get('suite-form');
 oldForm.remove();
 flush();
 assert.equal(stored.size,0);
 assert.equal(writes.length,0);
});
