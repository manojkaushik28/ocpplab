"""Controlled rendered-tree DOM checks of operation selection UI.

Actual promoted UI source runs against explicit mock auth/context ports and a
generic minimal DOM tree parser. No browser, OIDC, native service, token store or
network qualification is claimed. Test bundles remain in an owned temp folder.
"""
from pathlib import Path
import json,subprocess,tempfile,unittest
ROOT=Path(__file__).resolve().parents[1]
CAND=ROOT
DRIVER=r'''
const assert=require('node:assert/strict'),mode=process.argv[2],m=require(process.argv[1]);
const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const decode=v=>v.replace(/&(?:amp|lt|gt|quot|#39);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}[x]));
class Element{
 constructor(tag,attrs={},text=''){this.tag=tag;this.attrs={...attrs};this.children=[];this.parent=null;this.listeners={};this.text=text;this.checked='checked'in attrs;this.disabled='disabled'in attrs;this.hidden='hidden'in attrs;this.value=attrs.value||'';}
 append(...items){for(let item of items){if(typeof item==='string')item=new Element('#text',{},item);item.parent=this;this.children.push(item);}}
 set innerHTML(value){for(const child of this.children)child.parent=null;this.children=[];this.text='';parse(value,this);}get innerHTML(){return this.children.map(serialize).join('');}
 set textContent(value){for(const child of this.children)child.parent=null;this.children=[];this.text=String(value);}get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}
 get dataset(){return Object.fromEntries(Object.entries(this.attrs).filter(([k])=>k.startsWith('data-')).map(([k,v])=>[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase()),v]));}
 get isConnected(){let n=this;while(n.parent)n=n.parent;return n===document;}
 querySelectorAll(selector){const result=[];const walk=node=>{for(const child of node.children){if(selector.split(',').some(s=>matches(child,s.trim())))result.push(child);walk(child);}};walk(this);return result;}
 querySelector(s){return this.querySelectorAll(s)[0]||null;}closest(s){let n=this;while(n){if(matches(n,s))return n;n=n.parent;}return null;}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='hidden')this.hidden=true;}getAttribute(k){return this.attrs[k]??null;}toggleAttribute(k,on){if(on)this.setAttribute(k,'');else delete this.attrs[k];if(k==='hidden')this.hidden=on;}
 set className(v){this.attrs.class=v;}focus(){document.focused=this;}addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}async emit(name){for(const fn of this.listeners[name]||[])await fn({target:this,currentTarget:this,preventDefault(){}});}
}
function matches(node,selector){if(node.tag==='#text')return false;const checked=selector.endsWith(':checked');selector=selector.replace(/:checked$/,'');if(checked&&!node.checked)return false;const tag=/^[a-z][a-z0-9-]*/.exec(selector);if(tag&&tag[0]!==node.tag)return false;const id=/#([\w-]+)/.exec(selector);if(id&&node.attrs.id!==id[1])return false;const cls=/^\.([\w-]+)/.exec(selector);if(cls&&!String(node.attrs.class||'').split(' ').includes(cls[1]))return false;for(const match of selector.matchAll(/\[([^=\]]+)(?:=([^\]]+))?\]/g)){if(!(match[1]in node.attrs))return false;if(match[2]!==undefined&&node.attrs[match[1]]!==match[2].replace(/^["']|["']$/g,''))return false;}return true;}
function parse(html,root){const stack=[root];for(const tok of html.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g)||[]){if(tok.startsWith('<!--'))continue;if(tok.startsWith('</')){stack.pop();continue;}if(tok.startsWith('<')){const tag=/^<([a-zA-Z][\w-]*)/.exec(tok);if(!tag)continue;const attrs={};for(const a of tok.slice(tag[0].length).matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))attrs[a[1]]=decode(a[2]??a[3]??a[4]??'');const node=new Element(tag[1].toLowerCase(),attrs);stack.at(-1).append(node);if(!['input','br','hr','img','meta','link'].includes(node.tag))stack.push(node);}else stack.at(-1).append(decode(tok));}}
function serialize(node){if(node.tag==='#text')return escape(node.text);return '<'+node.tag+Object.entries(node.attrs).map(([k,v])=>' '+k+'="'+escape(v)+'"').join('')+'>'+escape(node.text)+node.children.map(serialize).join('')+(['input','br','hr','img','meta','link'].includes(node.tag)?'':'</'+node.tag+'>');}
global.FormData=class{constructor(form){this.records=form.querySelectorAll('input').filter(input=>input.attrs.name&&!input.disabled&&(!['radio','checkbox'].includes(input.attrs.type)||input.checked)).map(input=>[input.attrs.name,input.value]);}get(key){return this.records.find(([name])=>name===key)?.[1]??null;}getAll(key){return this.records.filter(([name])=>name===key).map(([,value])=>value);}};
global.document=new Element('document');document.createElement=tag=>new Element(tag);global.location={origin:'http://127.0.0.1:61112',pathname:'/w/owned/e/local/developer-access',search:'',assign(url){this.assigned=url;}};
let storageTouches=0;for(const name of ['sessionStorage','localStorage'])global[name]=new Proxy({},{get(){storageTouches++;throw Error('Candidate touched browser storage');}});
const api='/v1/workspaces/owned/environments/local',catalog=[{id:'runs201.journal',title:'Original journal <img src=x onerror=bad>',capability:'read'},{id:'models201.create',title:'Create original model',capability:'write'},{id:'runs201.report',title:'Export original report',capability:'export'}];
const feature=()=>({revision:'local-developer-operation-selection@1',exactOperations:true,catalogRevision:'local-v1.28',maximumOperations:3,maximumSelectionBytes:8192,eligibleScopes:['read','write','export'],requiresHumanMfa:true});
const grantId='11111111-1111-4111-8111-111111111111',testSecret='evlab_'+('a'.repeat(64));let metadata=[],offered=feature(),posted=[],reads=[],postError=null,receiptEdit=v=>v,hold=null,release=null,mfaCalls=0,session={acr:'2',identity:'owned-actor'},reviewError=null;
global.__UI={async call(path,options){reads.push(path);if(path==='/api/auth/session')return session;if(path==='/v1/catalog')return {revision:'local-v1.28',operations:catalog};if(path===api)return {role:'Operator',canExport:true};if(path===api+'/credentials'&&options?.method!=='POST'){if(reviewError)throw reviewError;return {operationSelection:offered,items:metadata};}if(path===api+'/credentials'){const body=JSON.parse(options.body);posted.push(body);if(hold)await hold;if(postError)throw postError;const row=receiptEdit({id:grantId,...body,name:body.name.trim(),allowedOperations:body.operations??catalog.filter(op=>body.scopes.includes(op.capability)).map(op=>op.id),token:testSecret,showOnce:true,tokenHint:'aaaaaa',createdAt:new Date().toISOString(),revokedAt:null});metadata=[row];return row;}if(path===api+'/credentials/'+grantId+'/revoke'){return {id:grantId,revokedAt:new Date().toISOString()};}throw Error('Unexpected controlled UI port '+path);},secure(){mfaCalls++;}};
const tick=()=>new Promise(r=>setTimeout(r,5)),node=s=>document.querySelector(s),input=(name,value)=>node('input[name='+name+'][value="'+value+'"]');
(async()=>{
 if(mode.startsWith('consent-')){
  location.pathname='/developer/authorize';location.search='?request='+grantId;document.innerHTML='<section id="developer-consent"></section>';let decisions=0,requestReads=0,decisionError=false,status='Pending';
  const stored=['runs201.journal'];__UI.call=async(path,options)=>{if(path==='/api/developer/requests/'+grantId){if(options?.method==='POST'){decisions++;assert.deepEqual(JSON.parse(options.body),{decision:'approve'});if(decisionError)throw Error('Owned uncertain decision');return {status:'Approved',redirectUri:'http://127.0.0.1:61119/evlab/oauth/callback?code=owned-test-code'};}requestReads++;return {status,operations:stored,scopes:['read'],clientName:'Owned CLI',workspaceName:'Owned workspace',workspaceId:'owned',environmentName:'Local',environmentId:'local',name:'Narrow owned CLI',credentialExpiresAt:'2026-12-31T00:00:00.000Z',redirectUri:'http://127.0.0.1:61119/evlab/oauth/callback',requiresMfa:false};}throw Error('Consent must not recompute stored list from catalog');};
  require(process.argv[3]);await tick();const details=node('details');assert.ok(details&&('open'in details.attrs));assert.match(details.textContent,/Review 1 exact requested operations/);assert.match(details.textContent,/runs201.journal/);assert.ok(!details.textContent.includes('models201.create'));assert.equal(requestReads,1);
  if(mode==='consent-uncertain'){decisionError=true;await node('button[data-decision=approve]').emit('click');assert.equal(decisions,1);assert.ok(node('button[data-decision=approve]').disabled);assert.equal(location.assigned,undefined);assert.match(node('#consent-status').textContent,/Check the original request/);status='Approved';const retry=node('#consent-status').querySelector('button');await retry.emit('click');await tick();assert.equal(decisions,1);assert.match(node('#developer-consent').textContent,/Request already approved/);}else{await node('button[data-decision=approve]').emit('click');assert.equal(decisions,1);assert.equal(location.assigned,'http://127.0.0.1:61119/evlab/oauth/callback?code=owned-test-code');}
 }else{
  if(mode==='absent')offered=undefined;if(mode==='malformed')offered={...feature(),catalogRevision:'local-v1.27'};
  const html=await m.developerScreen();assert.ok(!html.includes('<img src=x'));document.innerHTML=html;m.bindDevelopers(async()=>{throw Error('Unexpected full refresh')});const form=node('#credential-create'),create=form.querySelector('button'),exact=input('operation-mode','exact'),all=input('operation-mode','all'),journal=input('operation','runs201.journal'),write=input('operation','models201.create'),writeScope=input('scope','write');node('input[name=name]').value='Owned selection';node('input[name=expiresAt]').value='2026-12-31T12:00';
  if(mode==='absent'||mode==='malformed'){assert.equal(create.disabled,true);assert.ok(!node('[data-operation-picker]'));await form.emit('submit');assert.equal(posted.length,0);assert.match(node('#credential-result').textContent,/unavailable.*No credential request/);}
  else{
   assert.equal(exact.checked,true);assert.equal(all.checked,false);assert.equal(form.querySelectorAll('input[name=operation]:checked').length,0);assert.equal(create.disabled,true);
   if(mode==='none'){await form.emit('submit');assert.equal(posted.length,0);assert.match(node('#credential-result').textContent,/Choose at least one/);}
   else if(mode==='all'){exact.checked=false;all.checked=true;await all.emit('change');assert.equal(create.disabled,false);await form.emit('submit');assert.equal(posted.length,1);assert.ok(!Object.hasOwn(posted[0],'operations'));assert.match(node('[data-operation-count]').textContent,/All 1 currently released/);assert.equal(node('textarea').value,testSecret);}
   else if(mode==='scope-invalid'||mode==='search'){
    journal.checked=true;writeScope.checked=true;await writeScope.emit('change');write.checked=true;await write.emit('change');
    if(mode==='scope-invalid'){writeScope.checked=false;await writeScope.emit('change');assert.equal(write.checked,true);assert.equal(write.disabled,false);assert.equal(write.getAttribute('aria-invalid'),'true');assert.equal(write.closest('label').querySelector('[data-operation-invalid]').hidden,false);assert.equal(create.disabled,true);await form.emit('submit');assert.equal(posted.length,0);assert.equal(write.checked,true);exact.checked=false;all.checked=true;await all.emit('change');await form.emit('submit');assert.equal(posted.length,0,'Intentional all does not silently discard an invalid retained explicit choice');}
    else{const search=node('#operation-search');search.value='journal';await search.emit('input');assert.equal(node('[data-operation-choices]').querySelectorAll('[data-operation-row]').filter(row=>!row.hidden).length,1);assert.match(node('[data-operation-count]').textContent,/2 exact operations/);assert.match(node('[data-operation-search-count]').textContent,/1 of 3.*hidden choices/);assert.equal(write.checked,true);}
   }else{
    journal.checked=true;await journal.emit('change');assert.equal(create.disabled,false);
    if(mode==='scope-changed'||mode==='feature-changed'){offered=mode==='feature-changed'?undefined:{...feature(),eligibleScopes:['write']};await form.emit('submit');assert.equal(posted.length,0);assert.equal(journal.checked,true);}
    else if(mode==='mfa'){session={...session,acr:'1'};await form.emit('submit');assert.equal(posted.length,0);assert.equal(mfaCalls,1);assert.equal(journal.checked,true);session={...session,acr:'2'};document.innerHTML=await m.developerScreen();m.bindDevelopers(async()=>{});assert.equal(node('input[name=operation-mode][value=exact]').checked,true);assert.equal(node('#credential-create').querySelectorAll('input[name=operation]:checked').length,0);assert.equal(node('#credential-create').querySelector('button').disabled,true);}
    else if(mode==='double-submit'||mode==='scope-race'){hold=new Promise(r=>release=r);const first=form.emit('submit');await tick();assert.equal(posted.length,1);await form.emit('submit');assert.equal(posted.length,1);if(mode==='scope-race')location.pathname='/w/another/e/local/developer-access';release();await first;if(mode==='scope-race')assert.equal(node('textarea'),null);else assert.equal(node('textarea').value,testSecret);}
    else if(mode==='known-reject'){postError={status:400,code:'VALIDATION_FAILED'};await form.emit('submit');assert.equal(create.disabled,false);assert.equal(node('[data-credential-recovery]').hidden,true);assert.equal(posted.length,1);}
    else if(['uncertain','malformed-receipt','broader-receipt','review-malformed','review-failure'].includes(mode)){
     if(['uncertain','review-malformed','review-failure'].includes(mode))postError={status:503,code:'SOURCE_UNAVAILABLE'};if(mode==='malformed-receipt')receiptEdit=v=>({...v,id:undefined});if(mode==='broader-receipt')receiptEdit=v=>({...v,allowedOperations:['runs201.journal','models201.create']});
     await form.emit('submit');assert.equal(posted.length,1);assert.equal(node('textarea'),null);assert.equal(create.disabled,true);assert.equal(journal.checked,true);assert.equal(journal.disabled,true);assert.match(node('#credential-result').textContent,/Outcome unconfirmed/);await form.emit('submit');assert.equal(posted.length,1);
     metadata=[{id:grantId,name:'Owned selection',tokenHint:'aaaaaa',scopes:['read'],allowedOperations:['runs201.journal'],createdAt:'2026-12-26T00:00:00.000Z',expiresAt:'2026-12-31T12:00:00.000Z',revokedAt:null,token:'MUST_NOT_DISPLAY_PRIVATE_TEST_VALUE'}];if(mode==='review-malformed'||mode==='review-failure'){const original=metadata;if(mode==='review-malformed')metadata=[{name:'Unrecognized metadata'}];else reviewError=Error('Owned metadata outage');await node('[data-review-credentials]').emit('click');assert.equal(create.disabled,true);assert.equal(node('[data-confirm-review]'),null);assert.match(node('[data-review-metadata]').textContent,/Creation remains locked/);assert.equal(posted.length,1);metadata=original;reviewError=null;}await node('[data-review-credentials]').emit('click');assert.equal(create.disabled,true);assert.ok(!node('[data-review-metadata]').textContent.includes('MUST_NOT_DISPLAY'));assert.match(node('[data-review-metadata]').textContent,/matching name is not proof/);assert.equal(posted.length,1);await node('[data-confirm-review]').emit('click');assert.equal(create.disabled,false);assert.equal(journal.checked,true);assert.equal(posted.length,1,'Review acknowledgement never replays issuance');assert.equal(node('[data-credential-recovery]').hidden,true);
    }else{await form.emit('submit');assert.equal(posted.length,1);assert.deepEqual(posted[0].operations,['runs201.journal']);assert.equal(node('textarea').value,testSecret);}
   }
  }
 }
 assert.equal(storageTouches,0);console.log(JSON.stringify({ok:true,mode,issuancePosts:posted.length,storageTouches}));
})().catch(e=>{console.error(e);process.exitCode=1});
'''
class CandidateUI(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory(prefix='evlab-operation-selection-ui-');cls.addClassCleanup(cls.temp.cleanup);cls.out=Path(cls.temp.name)
  (cls.out/'ports.ts').write_text("export const api='/v1/workspaces/owned/environments/local';export async function authRequest(path:string,options?:any){return (globalThis as any).__UI.call(path,options)}export async function auth(){return {mode:'keycloak'}}export async function secureAdministrator(){return (globalThis as any).__UI.secure()}export function escapeHtml(v:any){return String(v).replace(/[&<>\\\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\\\"':'&quot;',\"'\":'&#39;'} as any)[c])}\n")
  (cls.out/'build.cjs').write_text('''const esbuild=require(require.resolve('esbuild',{paths:[process.cwd()]})),path=require('node:path');const root=process.argv[2],out=__dirname;Promise.all(['developers','developer_consent'].map(name=>esbuild.build({entryPoints:[path.join(root,'apps/console/'+name+'.ts')],bundle:true,platform:'node',format:'cjs',outfile:path.join(out,name+'.cjs'),plugins:[{name:'controlled-ui-ports',setup(b){b.onResolve({filter:/^(\.\/auth\.js|\.\/context\.js|\.\.\/website\/src\/bridge\.js)$/},()=>({path:path.join(out,'ports.ts')}))}}]}))).catch(e=>{console.error(e);process.exitCode=1});''')
  subprocess.run(['node',str(cls.out/'build.cjs'),str(CAND)],cwd=ROOT,check=True,capture_output=True,text=True,timeout=30)
 def mode(self,name):
  r=subprocess.run(['node','-e',DRIVER,str(self.out/'developers.cjs'),name,str(self.out/'developer_consent.cjs')],cwd=ROOT,capture_output=True,text=True,timeout=15)
  self.assertEqual(r.returncode,0,r.stderr);self.assertTrue(json.loads(r.stdout)['ok'])
 def test_exact_none_selected_default_blocks_issuance(self):self.mode('none')
 def test_explicit_singleton_body_and_show_once_no_browser_storage(self):self.mode('exact')
 def test_intentional_all_alone_omits_operations(self):self.mode('all')
 def test_absent_selection_feature_fails_closed(self):self.mode('absent')
 def test_malformed_catalog_revision_feature_fails_closed(self):self.mode('malformed')
 def test_capability_change_keeps_invalid_selection_and_blocks_exact_or_all(self):self.mode('scope-invalid')
 def test_search_preserves_hidden_selection_and_global_count(self):self.mode('search')
 def test_fresh_issuance_eligibility_change_prevents_post(self):self.mode('scope-changed')
 def test_selection_feature_loss_before_submit_never_uses_default_all(self):self.mode('feature-changed')
 def test_unrecognized_review_metadata_cannot_unlock_issuance(self):self.mode('review-malformed')
 def test_review_metadata_outage_stays_locked_until_successful_explicit_review(self):self.mode('review-failure')
 def test_mfa_redirect_never_posts_and_does_not_select_defaults(self):self.mode('mfa')
 def test_uncertain_post_requires_metadata_review_and_no_replay(self):self.mode('uncertain')
 def test_malformed_receipt_with_missing_id_is_locked_no_secret(self):self.mode('malformed-receipt')
 def test_broader_receipt_revoke_then_review_lock_no_secret(self):self.mode('broader-receipt')
 def test_known_validation_rollback_keeps_original_selection_editable(self):self.mode('known-reject')
 def test_double_submit_while_original_post_waits_does_not_issue_again(self):self.mode('double-submit')
 def test_scope_change_during_post_does_not_display_secret(self):self.mode('scope-race')
 def test_consent_list_is_open_and_uses_stored_ids_without_catalog(self):self.mode('consent-stored')
 def test_uncertain_consent_checks_original_status_without_new_decision(self):self.mode('consent-uncertain')
if __name__=='__main__':unittest.main(verbosity=2)
