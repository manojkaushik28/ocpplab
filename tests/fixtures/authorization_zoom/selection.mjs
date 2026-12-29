import assert from 'node:assert/strict';
import vm from 'node:vm';
import esbuild from 'esbuild';

const bundle=await esbuild.build({
 entryPoints:['apps/console/authorization_catalog.ts'],platform:'browser',format:'cjs',bundle:true,write:false
});
const elements=new Map();
const ports={
 module:{exports:{}},URLSearchParams,location:{pathname:'/w/pilot/e/local/runs'},
 document:{querySelectorAll:()=>[],querySelector:()=>null,createComment:()=>({}),addEventListener(){},getElementById:id=>elements.get(id)},
 matchMedia:()=>({matches:true,addEventListener(){}}),window:{addEventListener(){}}
};
vm.runInNewContext(bundle.outputFiles[0].text,ports);
const {authorizationRunFields,bindAuthorizationRunSelection}=ports.module.exports;
const path='/v1/workspaces/pilot/environments/local/authorization-catalogs';
const item={revisionId:'catalog-one',familyId:'family-one',revision:1,parentRevisionId:null,fingerprint:'a'.repeat(64),
 definition:{revision:'local-authorization-catalog@1',store:'StationTest',protocol:'OCPP 1.6J',name:'Fixture catalog',
  description:'Synthetic aliases',cacheEnabled:true,entries:['LAB_FIRST','LAB_SECOND'].map(alias=>({alias,status:'Accepted',concurrency:'single-active'}))}};
const page={revision:'local-authorization-catalog@1',query:{store:'StationTest',q:''},
 source:{store:'StationTest',status:'Available'},returnedCount:1,matchedCount:1,truncated:false,items:[item]};
const draft={authorizationSelection:{catalogRevisionId:item.revisionId,alias:'LAB_SECOND'}};
const fields=await authorizationRunFields(async url=>{assert.equal(url,path);return page;},draft);
assert.match(fields,/id="run-authorization-alias" required data-original="LAB_SECOND"/);
assert.match(fields,/value="catalog-one"[^>]* selected>/);
const missing={...page,items:[],matchedCount:0,returnedCount:0};
const restored=await authorizationRunFields(async url=>url===path?missing:item,draft);
assert.equal(restored,fields);
await assert.rejects(authorizationRunFields(async url=>url===path?missing:{...item,revisionId:'different'},draft),/No replacement/);
await assert.rejects(authorizationRunFields(async()=>page,{authorizationSelection:{...draft.authorizationSelection,alias:'LAB_MISSING'}}),/No replacement/);
await assert.rejects(authorizationRunFields(async()=>({...page,matchedCount:2}),draft),/incomplete/);
const catalog={value:item.revisionId,selectedOptions:[{dataset:{aliases:'["LAB_FIRST","LAB_SECOND"]'}}],
 addEventListener(type,handler){assert.equal(type,'change');this.change=handler;}};
const alias={dataset:{original:'LAB_SECOND'}},caseControl={value:'legacy'};
elements.set('run-authorization-catalog',catalog);
elements.set('run-authorization-alias',alias);
elements.set('run-catalog-case',caseControl);
bindAuthorizationRunSelection();
assert.match(alias.innerHTML,/<option selected>LAB_SECOND/);
assert.equal(caseControl.disabled,true);
catalog.value='catalog-two';
catalog.selectedOptions=[{dataset:{aliases:'["LAB_OTHER"]'}}];
catalog.change();
assert.match(alias.innerHTML,/^<option value="">Select a project alias/);
assert.doesNotMatch(alias.innerHTML,/<option selected>/);
catalog.value='';
catalog.change();
assert.equal(alias.disabled,true);
assert.equal(caseControl.disabled,false);
console.log('Catalog selection checks passed');
