"""Controlled rendered Team lifecycle checks; not browser, AT or API proof."""
from pathlib import Path
import json
import os
import subprocess
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]

HARNESS=r'''
import assert from 'node:assert/strict';
import {teamScreen,bindTeam} from './team.mjs';
const decode=s=>s.replace(/&quot;/g,'"').replace(/&#39;|&#x27;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
let doc;
class E{
 constructor(tag,attrs={}){this.tag=tag;this.attrs=attrs;this.children=[];this.parent=null;this.listeners={};this._disabled='disabled'in attrs;this.value=attrs.value||'';this._text='';}
 get id(){return this.attrs.id||'';}get dataset(){const d={};for(const[k,v]of Object.entries(this.attrs))if(k.startsWith('data-'))d[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;return d;}
 get isConnected(){return this===doc.body||this.parent?.isConnected||false;}
 get disabled(){return this._disabled;}set disabled(v){this._disabled=v;if(v&&doc.activeElement===this)doc.activeElement=doc.body;}
 get classList(){return{contains:x=>(this.attrs.class||'').split(' ').includes(x)};}
 contains(e){return e===this||this.children.some(c=>c.contains(e));}
 all(){return this.children.flatMap(c=>[c,...c.all()]);}
 matches(s){return s.startsWith('#')?this.id===s.slice(1):s.startsWith('.')?this.classList.contains(s.slice(1)):this.tag===s;}
 querySelectorAll(s){return this.all().filter(e=>s.split(',').some(x=>e.matches(x)));}
 querySelector(s){return this.querySelectorAll(s)[0]||null;}
 setAttribute(k,v){this.attrs[k]=v;}getAttribute(k){return this.attrs[k]??null;}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
 focus(){doc.activeElement=this;for(const f of doc.listeners.focusin||[])f({target:this});}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}set textContent(s){this._text=s;this.children=[];}
 async click(){this.focus();for(const f of this.listeners.click||[])await f({target:this});}
}
class Input extends E{}class Select extends E{}
globalThis.Element=E;globalThis.HTMLElement=E;globalThis.HTMLInputElement=Input;globalThis.HTMLSelectElement=Select;
function parse(html){const root=new E('fragment'),stack=[root];for(const token of html.match(/<[^>]+>|[^<]+/g)||[]){if(token.startsWith('</')){stack.pop();continue;}if(token.startsWith('<')){const m=/^<([\w-]+)/.exec(token);if(!m)continue;const tag=m[1],attrs={};for(const a of token.slice(m[0].length).matchAll(/([\w-]+)(?:="([^"]*)")?/g))attrs[a[1]]=decode(a[2]||'');const e=new(tag==='input'?Input:tag==='select'?Select:E)(tag,attrs);e.parent=stack.at(-1);e.parent.children.push(e);if(!['input','br','hr','img'].includes(tag))stack.push(e);}else stack.at(-1)._text+=decode(token);}return root.children[0];}
class D{
 constructor(html){this.body=new E('body');this.listeners={};this.activeElement=this.body;this.outside=new Input('input',{id:'outside'});this.outside.parent=this.body;this.body.children=[this.outside];this.replace(html);}
 replace(html){const old=this.querySelector('#workspace-team');if(old){if(old.contains(this.activeElement))this.activeElement=this.body;old.parent=null;this.body.children=this.body.children.filter(x=>x!==old);}const root=parse(html);root.parent=this.body;this.body.children.push(root);}
 querySelector(s){return this.body.querySelector(s);}querySelectorAll(s){return this.body.querySelectorAll(s);}getElementById(id){return this.querySelector('#'+id);}
 addEventListener(k,f){(this.listeners[k]??=[]).push(f);}removeEventListener(k,f){this.listeners[k]=(this.listeners[k]||[]).filter(x=>x!==f);}
}
const initial=()=>({members:[{id:'member-a',name:'Member A',email:'a@example.test',role:'Viewer',active:true,revision:1},{id:'member-b',name:'Member B',email:'b@example.test',role:'Administrator',active:true,revision:1}],invitations:[{id:'invite-a',email:'recipient@example.test',role:'Viewer',revokedAt:null,acceptedAt:null,expiresAt:'2099-01-01T00:00:00Z'}]});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject};};
async function setup(){let data=initial(),request=deferred(),writes=[],refreshes=0,refreshError=false;globalThis.__teamRequest=async(path,options)=>{if(!options)return data;writes.push({path,options});return request.promise;};doc=new D(await teamScreen());globalThis.document=doc;const refresh=async()=>{refreshes++;if(refreshError)throw new Error('Owned list unavailable');doc.replace(await teamScreen());bindTeam(refresh);};bindTeam(refresh);return{request,writes,get refreshes(){return refreshes;},get data(){return data;},set refreshError(v){refreshError=v;}};}
let passed=0;const done=()=>passed++;
{
 const t=await setup();const regions=doc.querySelectorAll('div').filter(e=>e.attrs.role==='region').map(e=>e.attrs['aria-label']);assert.deepEqual(regions,['Workspace members · Scrollable table','Workspace invitations · Scrollable table']);assert.deepEqual(doc.querySelectorAll('caption').map(e=>e.textContent),['Workspace members','Workspace invitations']);assert.deepEqual(doc.querySelectorAll('.member-remove').map(e=>e.attrs['aria-label']),['Remove access for a@example.test','Remove access for b@example.test']);assert.equal(doc.querySelector('.member-role').attrs['aria-label'],'Change a@example.test to Operator');assert.equal(doc.querySelector('.invitation-revoke').attrs['aria-label'],'Revoke invitation for recipient@example.test');done();
}
{
 const t=await setup();const button=doc.querySelector('.invitation-revoke'),p=button.click();assert.equal(button.disabled,true);t.data.invitations[0].revokedAt='2026-01-01';t.request.resolve({token:'must-not-appear'});await p;const status=doc.querySelector('#membership-status');assert.equal(status.textContent,'Invitation revoked for recipient@example.test.');assert.equal(doc.activeElement,status);assert.equal(status.attrs.role,'status');assert.equal(t.refreshes,1);assert.equal(t.writes[0].path,'/owned/environment/invitations/invite-a/revoke');assert.equal(t.writes[0].options.body,'{}');assert.ok(!status.textContent.includes('must-not-appear'));assert.equal((doc.listeners.focusin||[]).length,0);done();
}
{
 const t=await setup();const p=doc.querySelector('.member-role').click();t.data.members[0].role='Operator';t.request.resolve({});await p;assert.equal(doc.activeElement,doc.querySelector('#membership-status'));assert.equal(doc.activeElement.textContent,'Role changed to Operator for a@example.test.');assert.deepEqual(JSON.parse(t.writes[0].options.body),{role:'Operator',active:true,revision:1});done();
}
{
 const t=await setup();const p=doc.querySelector('.member-remove').click();t.data.members[0].active=false;t.request.resolve({});await p;assert.equal(doc.activeElement.textContent,'Access removed for a@example.test.');assert.deepEqual(JSON.parse(t.writes[0].options.body),{role:'Viewer',active:false,revision:1});assert.equal(doc.querySelector('.member-remove').disabled,true);done();
}
{
 const t=await setup();const p=doc.querySelector('.member-role').click();const email=doc.querySelector('#invite-email');email.value='edited@example.test';email.focus();t.request.resolve({});await p;assert.equal(doc.activeElement.id,'invite-email');assert.equal(doc.activeElement.value,'edited@example.test');assert.ok(doc.querySelector('#membership-status').textContent.includes('Role changed'));done();
}
{
 const t=await setup();const p=doc.querySelector('.member-role').click();doc.outside.focus();t.request.resolve({});await p;assert.equal(doc.activeElement,doc.outside);done();
}
{
 const t=await setup();const p=doc.querySelector('.invitation-revoke').click();const html=await teamScreen();doc.replace(html.replace('data-team-scope="/owned/environment"','data-team-scope="/another/scope"'));t.request.resolve({});await p;assert.equal(t.refreshes,0);assert.equal(doc.querySelector('#membership-status').textContent,'');assert.equal((doc.listeners.focusin||[]).length,0);done();
}
{
 const t=await setup();const button=doc.querySelector('.member-role'),p=button.click();t.request.reject(new Error('Owned permission denied'));await p;assert.equal(button.disabled,false);assert.equal(doc.activeElement,doc.querySelector('#membership-status'));assert.equal(doc.activeElement.attrs.role,'alert');assert.equal(doc.activeElement.textContent,'Owned permission denied');assert.equal(t.refreshes,0);done();
}
{
 const t=await setup();t.refreshError=true;const p=doc.querySelector('.member-role').click();t.request.resolve({});await p;assert.match(doc.querySelector('#membership-status').textContent,/update completed.*could not be refreshed/);assert.equal(t.writes.length,1);assert.equal(doc.activeElement,doc.querySelector('#membership-status'));done();
}
{
 const t=await setup();const button=doc.querySelector('.member-role');const p=button.click();await button.listeners.click[0]();assert.equal(t.writes.length,1);t.request.resolve({});await p;done();
}
console.log(JSON.stringify({controlledGroupsPassed:passed,scope:'Rendered markup and asynchronous focus lifecycle with explicit auth/DOM ports; no browser/AT/nativeAPI claim'}));
'''


class TeamAccessibility(unittest.TestCase):
    def test_rendered_team_feedback_lifecycle(self):
        parent=ROOT/'.local';parent.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='team-a11y-',dir=parent) as temp:
            out=Path(temp)
            (out/'auth.mjs').write_text('export const authRequest=(...a)=>globalThis.__teamRequest(...a);')
            (out/'context.mjs').write_text("export const api='/owned/environment';")
            (out/'escape.mjs').write_text("export const escapeHtml=s=>String(s??'').replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]));")
            (out/'harness.mjs').write_text(HARNESS)
            config="""const esbuild=require(require.resolve('esbuild',{paths:[process.cwd()]}));const path=require('node:path');const out=process.argv[1];const mocks={'./auth.js':'auth.mjs','./context.js':'context.mjs','../website/src/bridge.js':'escape.mjs'};esbuild.build({entryPoints:['apps/console/team.ts'],bundle:true,platform:'node',format:'esm',outfile:path.join(out,'team.mjs'),plugins:[{name:'explicit-team-test-ports',setup(build){build.onResolve({filter:/^(?:\.\/auth\.js|\.\/context\.js|\.\.\/website\/src\/bridge\.js)$/},args=>({path:path.join(out,mocks[args.path])}));}}]}).catch(()=>{process.exitCode=1;});"""
            env={k:v for k,v in os.environ.items() if k not in ['NODE_PATH','NODE_OPTIONS']}
            built=subprocess.run(['node','-e',config,str(out)],cwd=ROOT,env=env,capture_output=True,text=True,timeout=20)
            self.assertEqual(built.returncode,0,built.stderr)
            ran=subprocess.run(['node',str(out/'harness.mjs')],cwd=ROOT,env=env,capture_output=True,text=True,timeout=20)
            self.assertEqual(ran.returncode,0,ran.stdout+ran.stderr)
            result=json.loads(ran.stdout);self.assertEqual(result['controlledGroupsPassed'],10)
            print(json.dumps(result))

if __name__=='__main__':unittest.main(verbosity=2)
