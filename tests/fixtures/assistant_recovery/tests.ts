import test from 'node:test';
import assert from 'node:assert/strict';
import {assistantScreen,bindAssistant,disposeAssistant} from '../../../apps/console/assistant';
import {api,base} from '../../../apps/console/context';
import {DOM} from '../fleet_recovery/dom';
import {authLost} from './ports';

const path = api + '/assistant/conversations';
const summary = {id:'original', revision:1, updatedAt:'2026-12-28T00:00:00Z'};
const draft = {id:'turn',ordinal:1,state:'Draft',question:'Safe question',evidenceAvailable:false};
const detail = (turns:any[]=[], revision = 1) => ({...summary,revision,turns});
const allowed = {enabled:true,providerEnabled:false};
const reply = (url:string, options?:RequestInit) => {
  if (url.endsWith('/status')) return allowed;
  if (url.endsWith('/budget')) return {spent:1,limit:50};
  if (url === path) return options?.method === 'POST' ? summary : {items:[summary]};
  return detail();
};
const flush = async () => { for (let i=0;i<20;i++) await Promise.resolve(); };
const deferred = () => {
  let resolve!:(data:any)=>void;
  const promise = new Promise<any>(done=>{resolve=done;});
  return {promise,resolve};
};
const error = (status:number,code='') => Object.assign(new Error('private error body'),{status,code});
const windowFixture = new EventTarget();
Object.defineProperty(globalThis,'window',{value:windowFixture,configurable:true});
const timers = new Map<number,()=>void>();
let timerId=0;
Object.defineProperty(globalThis,'setTimeout',{value:(fn:()=>void)=>{timers.set(++timerId,fn);return timerId;},configurable:true});
Object.defineProperty(globalThis,'clearTimeout',{value:(id:number)=>timers.delete(id),configurable:true});

async function mount(respond: (url:string, options?:RequestInit)=>any = reply) {
  const calls: {url:string;options?:RequestInit}[]=[];
  const request = async (url:string, options?:RequestInit) => { calls.push({url,options}); return respond(url,options); };
  const dom = new DOM().install(await assistantScreen(request));
  const form = dom.getElementById('history-draft');
  if (form) {
    const reset = form.reset.bind(form);
    form.reset = () => {
      reset();
      dom.get('history-question').value = '';
      dom.get('history-intent').value = 'fleet-summary';
    };
    form.reset();
  }
  bindAssistant(request);
  await flush();
  const click = async (id:string) => {dom.get('history-'+id).click();await flush();};
  const open = async () => {dom.get('history-recent').querySelector('button')!.click();await flush();};
  const save = async (value:string) => {dom.edit('history-question',value);dom.get('history-draft').emit('submit');await flush();};
  const posts = () => calls.filter(call => call.options?.method === 'POST');
  return {dom,click,open,save,posts,calls};
}

test.afterEach(() => {disposeAssistant();timers.clear();});
test('no configured history leaves a volatile field, erased on loss of current access',async()=>{
  const {dom,calls} = await mount(()=>({enabled:false}));
  dom.edit('history-volatile-draft','private');
  authLost();
  assert.equal(dom.get('history-volatile-draft').value,'');
  assert.equal(dom.get('history-volatile-draft').disabled,true);
  assert.equal(calls.length,1);
});
test('budget failure does not hide recent conversations or prevent reading the selected detail',async()=>{
  const {dom,open} = await mount((url,options)=>{
    if(url.endsWith('/budget'))throw error(503);
    return reply(url,options);
  });
  await open();
  assert.match(dom.get('history-budget').textContent,/unavailable/);
  assert.equal(dom.get('history-delete').disabled,false);
  assert.equal(dom.get('history-question').disabled,false);
});
test('recent read failure does not obscure the current allowance or prevent a new conversation',async()=>{
  const {dom,click,posts} = await mount((url,options)=>{
    if(url===path&&!options)throw error(503);
    return reply(url,options);
  });
  await click('new');
  assert.match(dom.get('history-recent').textContent,/unavailable/);
  assert.match(dom.get('history-budget').textContent,/1 \/ 50/);
  assert.equal(posts().length,1);
  assert.equal(dom.get('history-question').disabled,false);
});
test('create response loss has one original key, and double clicks cannot create another record', async()=>{
  let attempts=0;
  const {dom,click,posts} = await mount((url,options)=>{
    if(url===path&&options?.method==='POST'&&++attempts===1)throw error(503);
    return reply(url,options);
  });
  await click('new');
  await click('new');
  assert.equal(posts().length,1);
  assert.equal(dom.get('history-resolve').hidden,false);
  await click('resolve');
  assert.deepEqual(posts()[0],posts()[1]);
  assert.equal(dom.get('history-resolve').hidden,true);
  assert.match(dom.get('history-receipt').textContent,/created/);
});
test('lost draft response locks the original body and key; saved content uses the redacted result',async()=>{
  let attempts=0;
  const {dom,open,save,click,posts} = await mount((url,options)=>{
    if(url.endsWith('/draft')){
      if(++attempts===1)throw error(503);
      return {conversation:summary,turnId:draft.id};
    }
    if(url.endsWith('/original')&&attempts===2)return detail([draft],2);
    return reply(url,options);
  });
  await open();
  await save('original question');
  assert.equal(dom.get('history-question').disabled,true);
  assert.equal(dom.get('history-submit').disabled,true);
  dom.get('history-question').value='changed';
  dom.get('history-draft').emit('submit');
  await click('resolve');
  assert.deepEqual(posts()[0],posts()[1]);
  assert.equal(posts().length,2);
  assert.equal(dom.get('history-question').value,'');
  assert.doesNotMatch(dom.root.textContent,/original question/);
  assert.match(dom.get('history-turns').textContent,/Safe question/);
  assert.equal(dom.get('history-submit').disabled,false);
});
test('failed read after confirmed draft keeps the receipt and does not restore raw text',async()=>{
  let saved=false;
  const {dom,open,save,posts} = await mount((url,options)=>{
    if(url.endsWith('/draft')){saved=true;return {conversation:summary,turnId:draft.id};}
    if(url.endsWith('/original')&&saved)throw error(503);
    return reply(url,options);
  });
  await open();
  await save('private');
  assert.equal(posts().length,1);
  assert.equal(dom.get('history-question').value,'');
  assert.match(dom.get('history-receipt').textContent,/Redacted draft saved/);
  assert.equal(dom.get('history-submit').disabled,true);
  assert.equal(dom.get('history-resolve').hidden,true);
});
test('a saved turn is submitted once; resolving its original job does not imply an answer',async()=>{
  let attempts=0;
  const {dom,open,click,posts} = await mount((url,options)=>{
    if(url.endsWith('/submit')){
      if(++attempts===1)throw error(503);
      return {jobId:'job',replayed:true};
    }
    if(url.endsWith('/original'))return attempts===2 ? detail([{...draft,state:'Queued'}],2) : detail([draft]);
    return reply(url,options);
  });
  await open();
  await click('submit');
  await click('resolve');
  assert.deepEqual(posts()[0],posts()[1]);
  assert.match(dom.get('history-receipt').textContent,/Turn admitted/);
  assert.match(dom.get('history-turns').textContent,/No complete verified answer/);
  assert.equal(timers.size,1);
});
test('a definitive unavailable-provider refusal retains the saved draft after a fresh read',async()=>{
  const {dom,open,click,posts} = await mount((url,options)=>{
    if(url.endsWith('/submit'))throw error(503,'AI_UNAVAILABLE');
    if(url.endsWith('/original'))return detail([draft]);
    return reply(url,options);
  });
  await open();
  await click('submit');
  assert.equal(dom.get('history-resolve').hidden,true);
  assert.match(dom.get('history-status').textContent,/provider is unavailable/);
  await click('refresh');
  assert.match(dom.get('history-turns').textContent,/Safe question/);
  assert.equal(posts().length,1);
});
test('unsaved text survives a failed read; a denied read clears it and old output',async()=>{
  let failure=0;
  const {dom,open,click} = await mount((url,options)=>{
    if(url.endsWith('/original')&&failure)throw error(failure);
    return reply(url,options);
  });
  await open();
  dom.edit('history-question','in progress');
  failure=503;
  await click('refresh');
  assert.equal(dom.get('history-question').value,'in progress');
  assert.equal(dom.get('history-save').disabled,true);
  failure=403;
  await click('refresh');
  assert.equal(dom.get('history-question').value,'');
  assert.equal(dom.get('history-delete').disabled,true);
});
test('old detail below a confirmed revision cannot re-enable a stale turn',async()=>{
  const {dom,open,click} = await mount((url,options)=>{
    if(url.endsWith('/submit'))return {jobId:'job',replayed:false};
    if(url.endsWith('/original'))return detail([draft],1);
    return reply(url,options);
  });
  await open();
  await click('submit');
  assert.equal(dom.get('history-submit').disabled,true);
  assert.match(dom.get('history-turns').textContent,/unavailable/);
});
test('cancel is not automatically replayed after loss; refresh shows the new state',async()=>{
  let cancelled=false;
  const {dom,open,click,posts} = await mount((url,options)=>{
    if(url.endsWith('/cancel')){cancelled=true;throw error(503);}
    if(url.endsWith('/original'))return cancelled?detail([{...draft,state:'Cancelled'}],2):detail([draft]);
    return reply(url,options);
  });
  await open();
  dom.querySelector('[data-cancel-turn]')!.click();
  await flush();
  assert.equal(dom.get('history-resolve').hidden,true);
  assert.equal(dom.get('history-submit').disabled,true);
  await click('refresh');
  assert.equal(posts().length,1);
  assert.match(dom.get('history-turns').textContent,/Cancelled/);
});
test('a lost delete response requires a fresh read and never repeats the deletion',async()=>{
  let deleted=false;
  const {dom,open,click,posts} = await mount((url,options)=>{
    if(url.endsWith('/delete')){deleted=true;throw error(503);}
    if(url.endsWith('/original')&&deleted)throw error(404);
    return reply(url,options);
  });
  await open();
  await click('delete');
  await click('delete');
  await click('refresh');
  assert.equal(posts().length,1);
  assert.equal(dom.get('history-delete').disabled,true);
});
test('scope disposal clears private draft and ignores the late original response',async()=>{
  const wait = deferred();
  const {dom,open,save} = await mount((url,options)=>url.endsWith('/draft')?wait.promise:reply(url,options));
  await open();
  await save('private');
  windowFixture.dispatchEvent(new Event('pagehide'));
  wait.resolve({conversation:summary,turnId:'turn'});
  await flush();
  assert.equal(dom.get('history-question').value,'');
  assert.equal(dom.get('history-recent').textContent,'');
  assert.equal(dom.get('history-receipt').textContent,'');
  assert.equal(dom.get('history-resolve').hidden,true);
});
test('auth loss stops polling and removes old evidence',async()=>{
  const {dom,open} = await mount((url,options)=>url.endsWith('/original')?detail([{...draft,state:'Running'}]):reply(url,options));
  await open();
  assert.equal(timers.size,1);
  authLost();
  assert.equal(timers.size,0);
  assert.equal(dom.get('history-turns').textContent,'');
  assert.equal(dom.get('history-delete').disabled,true);
});
test('old read cannot replace a fresh selection or a newer refresh',async()=>{
  const wait=deferred();
  let first=true;
  const {dom,open,click} = await mount((url,options)=>{
    if(url.endsWith('/original')){
      if(first){first=false;return wait.promise;}
      return detail([draft],2);
    }
    return reply(url,options);
  });
  await open();
  await click('refresh');
  wait.resolve(detail([{...draft,question:'Stale content'}]));
  await flush();
  assert.match(dom.get('history-turns').textContent,/Safe question/);
  assert.doesNotMatch(dom.get('history-turns').textContent,/Stale content/);
});
test('recent selection does not erase an unsaved page draft',async()=>{
  const {dom,open,click} = await mount((url,options)=>url===path&&!options ? {items:[summary,{...summary,id:'other'}]} : reply(url,options));
  await open();
  dom.edit('history-question','unsaved draft');
  dom.get('history-recent').querySelectorAll('button')[1].click();
  await flush();
  assert.match(dom.get('history-selection').textContent,/original/);
  assert.equal(dom.get('history-question').value,'unsaved draft');
  await click('clear');
  assert.equal(dom.get('history-question').value,'');
  assert.equal(dom.activeElement,dom.get('history-question'));
});
test('ordinary refresh does not expose a wrong conversation or render a truncated answer',async()=>{
  const {dom,open} = await mount((url,options)=>url.endsWith('/original')?{...detail([draft]),id:'other'}:reply(url,options));
  await open();
  assert.doesNotMatch(dom.get('history-turns').textContent,/Safe question/);
  assert.equal(dom.get('history-delete').disabled,true);
  assert.equal(base,'/w/owned/e/local');
});

test('a bounded history marks its omitted earlier turns', async()=>{
  const {dom,open} = await mount((url,options)=>url.endsWith('/original')?
    {...detail([draft]),turnsTruncated:true}:reply(url,options));
  await open();
  assert.match(dom.get('history-turns').textContent,/latest 30 turns/);
});
test('a denied current read clears a pending original and its private editor',async()=>{
  let denied=false;
  const {dom,open,click,save,posts} = await mount((url,options)=>{
    if(url.endsWith('/draft'))throw error(503);
    if(url.endsWith('/original')&&denied)throw error(403);
    return reply(url,options);
  });
  await open();
  await save('private');
  assert.equal(dom.get('history-resolve').hidden,false);
  denied=true;
  await click('refresh');
  assert.equal(dom.get('history-question').value,'');
  assert.equal(dom.get('history-resolve').hidden,true);
  await click('resolve');
  assert.equal(posts().length,1);
});
