import {verifyResult} from '../../packages/contracts/results';
import { catalog,CATALOG_REVISION } from '../../packages/contracts/catalog';
import {operationRequestBytes,operationResponseBytes} from '../../packages/contracts/operation_limits';
import {jsonInput,InputError,REQUEST_BYTES} from './input';
import {prepareCall,type PreparedCall} from './call';
import {writeResult,type OutputMode} from './output';
import { generateSkills } from './skills';
import {developerLogin,developerLogout,DeveloperLoginError} from './developer_login';
import {operationCsv} from '../../packages/contracts/operation_selection';
import type {Capability} from '../../packages/contracts/catalog';
import {osKeyring,KeyringError,type StoredCredential} from './keyring';
// Local developer CLI, compiled to a native executable with the selected Perry toolchain.
// Seeded identities are loopback development access, not hosted OAuth or service credentials.
import { request as httpRequest } from 'node:http';
import { stationInput, idempotencyKey, ControlError } from '../../packages/contracts/local';
import { suiteInput, runInput } from '../../packages/contracts/runs';

const commands = ['context','health','settings','stations list','stations get','stations create',
  'suites list','suites create','runs list','runs create','runs get','runs watch','runs cancel','runs frames','runs report','traces list','call','auth status','auth login','auth logout','generate-skills'];
type Flags = Record<string,string>;
let cookie = '';
let bearer = process.env.EVLAB_TOKEN || '';
const serviceSupplied=process.env.EVLAB_TOKEN!==undefined;
let port = 8792;

let outputMode:OutputMode='json';
class CliError extends Error { constructor(message:string,public code='CLIENT_ERROR',public details:Record<string,unknown>={}){super(message);} }

async function request(method: string, path: string, value?: unknown, key?: string, xml = false, maxBodyBytes=REQUEST_BYTES, extraHeaders:Record<string,string>={}, maxResponseBytes=5242880): Promise<any> {
  const payload = value === undefined ? '' : JSON.stringify(value);
  if (Buffer.byteLength(payload,'utf8')>maxBodyBytes) throw new CliError('Request JSON exceeds this operation’s byte limit.');
  return new Promise((resolve,reject) => {
    const headers: Record<string,string> = { Origin:`http://127.0.0.1:${port}`, 'Content-Type':'application/json' };
    if (cookie) headers.Cookie=cookie;
    if (bearer) headers.Authorization='Bearer '+bearer;
    if (key) headers['Idempotency-Key']=key;
    Object.assign(headers,extraHeaders);
    if (payload) headers['Content-Length']=String(Buffer.byteLength(payload,'utf8'));
    const req=httpRequest({hostname:'127.0.0.1',port,path,method,headers},response=>{
      const chunks: Buffer[]=[];
      let size=0;
      response.on('data',chunk=>{
        size+=chunk.length;
        if(size>maxResponseBytes){req.destroy();reject(new CliError('Response exceeds the local client bound.'));return;}
        chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));
      });
      response.on('error',()=>reject(new CliError('Local response could not be read.')));
      response.on('end',()=>{
        const text=Buffer.concat(chunks).toString('utf8');
        const status=response.statusCode || 0;
        if(status<200 || status>=300){
          try { const body=JSON.parse(text),error=body.error||{};reject(new CliError(typeof error.message==='string'?error.message.slice(0,1000):'Local API rejected the request.',typeof error.code==='string'&&/^[A-Z][A-Z0-9_]{0,63}$/.test(error.code)?error.code:'API_ERROR',{status,...(typeof error.requestId==='string'&&/^[A-Za-z0-9_.-]{1,128}$/.test(error.requestId)?{requestId:error.requestId}:{}),...(typeof error.retryable==='boolean'?{retryable:error.retryable}:{}),...(error.fieldErrors&&typeof error.fieldErrors==='object'&&!Array.isArray(error.fieldErrors)?{fieldErrors:error.fieldErrors}:{})})); }
          catch { reject(new CliError('Local API rejected the request.')); }
          return;
        }
        const cookies=response.headers['set-cookie'];
        if(cookies?.length) cookie=String(cookies[0]).split(';')[0];
        if(xml){resolve(text);return;}
        try{resolve(JSON.parse(text));}catch{reject(new CliError('Local API did not return valid JSON.'));}
      });
    });
    req.on('error',()=>reject(new CliError('The local native API is unavailable.')));
    req.setTimeout(5000,()=>{req.destroy();reject(new CliError('Local API request timed out.'));});
    if(payload)req.end(payload);else req.end();
  });
}

async function watch(root: string,id: string,seconds: number): Promise<{run:any;exit:number}> {
  const until=Date.now()+seconds*1000;
  while(Date.now()<until){
    const run=await request('GET',root+'/runs/'+encodeURIComponent(id));
    if(!['Queued','Running'].includes(run.state)){
      const verification=verifyResult(run);
      return {run:{...run,verification},exit:verification.gate==='Passed'?0:1};
    }
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  throw new CliError('Watch deadline expired. The admitted run was not automatically cancelled.','WATCH_TIMEOUT');
}

async function main(): Promise<void> {
  const args=process.argv.slice(2);
  // Parse discovery options too: help/schema must never trigger OS lookup.
  const words:string[]=[];
  const flags:Flags={};
  for(let i=0;i<args.length;i++){
    const argument=args[i];
    if(!argument.startsWith('--')){words.push(argument);continue;}
    const name=argument.slice(2);
    if(!/^[a-z][a-z0-9-]{0,40}$/.test(name))throw new CliError('Invalid option name.');
    if(flags[name]!==undefined) throw new CliError('Duplicate option: '+name);
    if(['wait','dry-run','update','remove','no-open','help','schema'].includes(name)){flags[name]='true';continue;}
    if(!args[i+1] || args[i+1].startsWith('--')) throw new CliError('Option requires a value: '+name);
    flags[name]=args[++i];
  }
  if(flags.output!==undefined){if(!['json','human'].includes(flags.output))throw new CliError('Use --output json or human.');outputMode=flags.output as OutputMode;}
  const command=words.join(' ');
  if(flags.help||flags.schema||!args.length){
    if(flags.help&&flags.schema)throw new CliError('Choose --help or --schema.');
    if(Object.keys(flags).some(key=>!['help','schema','output'].includes(key))||command&&!commands.includes(command)||flags.schema&&command)throw new CliError('Discovery accepts only --help, --schema and --output.');
    if(flags.schema){if(outputMode!=='json')throw new CliError('--schema requires JSON output.');console.log(JSON.stringify(catalog()));return;}
    writeResult({mode:'local-only',catalogRevision:CATALOG_REVISION,...(command?{command}:{}),commands:command?[command]:commands,
      globalOptions:['--output json|human','--port','--workspace','--environment','--as','EVLAB_TOKEN','EVLAB_KEYCHAIN_PATH'],
      inputs:{file:'--file PATH: regular UTF-8 JSON file; --file -: JSON stdin, EOF within 5 seconds',byteLimits:{ordinaryRequest:REQUEST_BYTES,offlineValidation:66560,selectedRequests:{'devicePlans201.create':operationRequestBytes('devicePlans201.create',REQUEST_BYTES),'traceImports.create':operationRequestBytes('traceImports.create',REQUEST_BYTES)},selectedResponses:{'deviceResults201.journal':operationResponseBytes('deviceResults201.journal',5242880),'traceImports.get':operationResponseBytes('traceImports.get',5242880),'traceImports.export':operationResponseBytes('traceImports.export',5242880)}},genericCall:'--operation ID --file PATH; envelope: id, query (strings), body, original idempotencyKey, declared headers including quoted If-Match'},
      loginOptions:['--scopes','--operations','--expires-at','--name','--timeout','--callback-port','--no-open'],
      exits:{'0':'Successful command or verified complete passing watch','1':'Obtained terminal nonpassing/incomplete watch','2':'Client, validation, authentication, retrieval or watch-deadline failure'},
      note:'Explicit EVLAB_TOKEN bypasses OS storage. Browser login requires explicit context/scopes/expiry on macOS. Fixture access requires --as. No automatic mutation retry or watch-timeout cancellation. Credentials are never command flags. Selected operations have larger byte limits; inspect this help and the released --schema catalog rather than assuming every request is limited to 16 KiB.'},outputMode);return;
  }
  if(!commands.includes(command)) throw new CliError('Unknown command. Use --help.');
  const required=(name:string)=>{if(!flags[name]) throw new CliError('Missing --'+name);return flags[name];};
  if(command==='generate-skills'){for(const key of Object.keys(flags))if(!['out','dry-run','update','remove','output'].includes(key))throw new CliError('Unknown generator option.');if(flags.update&&flags.remove)throw new CliError('Choose update or remove.');writeResult(generateSkills(required('out'),flags['dry-run']==='true',flags.update==='true',flags.remove==='true'),outputMode);return;}
  if(serviceSupplied && !/^evlab_[0-9a-f]{64}$/.test(bearer))throw new CliError('EVLAB_TOKEN must contain an explicit scoped developer credential.','CLIENT_CONFIG');
  if(serviceSupplied && flags.as)throw new CliError('Do not mix a real credential with a seeded identity.');
  if(!flags.as && (!flags.workspace && !process.env.EVLAB_WORKSPACE_ID || !flags.environment && !process.env.EVLAB_ENVIRONMENT_ID))throw new CliError('Real credentials require explicit workspace/environment IDs.');
  const identity=flags.as || 'viewer';
  if(!['admin','engineer','viewer'].includes(identity)) throw new CliError('Use --as admin, engineer or viewer.');
  port=Number(flags.port || '8792');
  if(!Number.isInteger(port)||port<1024||port>65535)throw new CliError('Invalid loopback API port.');
  const workspace=flags.workspace || process.env.EVLAB_WORKSPACE_ID || 'pilot',environment=flags.environment || process.env.EVLAB_ENVIRONMENT_ID || 'local';
  if(![workspace,environment].every(value=>/^[A-Za-z0-9_.-]{1,64}$/.test(value)))throw new CliError('Invalid workspace/environment identifier.');
  const root=`/v1/workspaces/${workspace}/environments/${environment}`;
  const credentialContext={apiOrigin:`http://127.0.0.1:${port}`,workspaceId:workspace,environmentId:environment};
  if(['auth login','auth logout'].includes(command)){
    if(serviceSupplied||flags.as)throw new CliError('Use local browser sign-in without EVLAB_TOKEN or a fixture selector.');
    const authOptions=['port','workspace','environment','output',...(command==='auth login'?['scopes','operations','expires-at','name','timeout','callback-port','no-open']:[])];
    for(const key of Object.keys(flags))if(!authOptions.includes(key))throw new CliError('Unsupported authorization option: '+key);
    writeResult(command==='auth logout'?await developerLogout(credentialContext):await developerLogin(credentialContext,{scopes:required('scopes').split(','),...(flags.operations===undefined?{}:{operations:operationCsv(flags.operations,required('scopes').split(',') as Capability[])}),expiresAt:required('expires-at'),name:flags.name||'Native CLI connection',timeoutSeconds:Number(flags.timeout||'300'),noOpen:flags['no-open']==='true',callbackPort:flags['callback-port']?Number(flags['callback-port']):undefined,onProgress:value=>writeResult(value,outputMode)}),outputMode);return;
  }
  let allowed=['port','workspace','environment','as','output'];
  if(command==='call')allowed.push('operation','file');
  if(command.endsWith(' list')) allowed.push('limit','cursor');
  if(command.endsWith(' get') || ['runs watch','runs cancel','runs frames','runs report'].includes(command)) allowed.push('id');
  if(command.endsWith(' create'))allowed.push('file','key');
  if(command==='runs create')allowed.push('wait','timeout');
  if(command==='runs watch')allowed.push('timeout');
  if(command==='runs report')allowed.push('format');
  if(command==='traces list')allowed.push('run-id','station-id','action','direction','message-id','epoch','from','to','schema-valid');
  for(const key of Object.keys(flags))if(!allowed.includes(key))throw new CliError('Unsupported option for this command: '+key);
  let body:unknown;
  let key:string|undefined;
  if(command.endsWith(' create')){
    key=idempotencyKey(required('key'));
    body=await jsonInput(required('file'));
    body=command==='stations create'?stationInput(body):command==='suites create'?suiteInput(body):runInput(body);
  }
  const timeout=Number(flags.timeout || '480');
  if(!Number.isInteger(timeout)||timeout<1||timeout>480)throw new CliError('Watch timeout must be 1–480 seconds.');
  const query=new URLSearchParams();
  for(const name of ['limit','cursor'])if(flags[name])query.set(name,flags[name]);
  if(command==='traces list')for(const [flag,name] of [['run-id','runId'],['station-id','stationId'],['action','action'],
    ['direction','direction'],['message-id','messageId'],['epoch','epoch'],['from','from'],['to','to'],['schema-valid','schemaValid']]){
    if(flags[flag])query.set(name,flags[flag]);
  }
  const queryText=query.toString();
  const suffix=queryText?'?'+queryText:'';
  if(command.endsWith(' get') || ['runs watch','runs cancel','runs frames','runs report'].includes(command)){
    if(!/^[A-Za-z0-9][A-Za-z0-9@_.-]{0,127}$/.test(required('id')))throw new CliError('Invalid resource identifier.');
  }
  if(command==='runs report' && !['json','junit'].includes(flags.format || 'json'))throw new CliError('Use --format json or junit.');
  const prepared:PreparedCall|undefined=command==='call'?await prepareCall(required('operation'),flags.file):undefined;
  // Validation above precedes authentication/dispatch. A request never follows redirects.
  let stored:StoredCredential|null=null;
  let credentialSource=serviceSupplied?'environment':'developer fixture';
  if(!serviceSupplied&&!flags.as){
    stored=await osKeyring(credentialContext).read();
    if(!stored)throw new CliError('No credential is stored for this context. Use auth login or an explicit CI token.','AUTHENTICATION_REQUIRED');
    if(Date.parse(stored.expiresAt)<=Date.now())throw new CliError('The stored credential expired. Use auth logout before signing in again.','CREDENTIAL_EXPIRED');
    bearer=stored.token;credentialSource='os-keyring';
    if((await request('GET','/api/auth/session')).identity!==stored.principal)throw new KeyringError('KEYRING_INVALID');
  }
  if(flags.as)await request('POST','/api/dev/session',{identity});
  try {
    let result:any;
    let exit=0;
    if(command==='auth status')result={...(await request('GET','/api/auth/session')),credentialSource,workspaceId:workspace,environmentId:environment,...(stored?{credentialId:stored.credentialId,expiresAt:stored.expiresAt}:{})};
    else if(command==='call'){
      result=await request(prepared!.operation.method,root+prepared!.path,prepared!.body,prepared!.key,prepared!.xml,prepared!.maxBodyBytes,prepared!.headers,prepared!.maxResponseBytes);
      if(prepared!.xml){console.log(result);return;}
    }
    else if(command==='context')result=await request('GET',root);
    else if(command==='health')result=await request('GET',root+'/health');
    else if(command==='settings')result=await request('GET',root+'/retention');
    else if(command.endsWith(' list'))result=await request('GET',root+'/'+words[0]+suffix);
    else if(command.endsWith(' create')){
      result=await request('POST',root+'/'+words[0],body,key);
      if(command==='runs create' && flags.wait){const watched=await watch(root,result.id,timeout);result=watched.run;exit=watched.exit;}
    }else if(command==='runs watch'){
      const watched=await watch(root,required('id'),timeout);result=watched.run;exit=watched.exit;
    }else if(command==='runs cancel')result=await request('POST',root+'/runs/'+encodeURIComponent(required('id'))+'/cancel',{});
    else if(command==='runs frames')result=await request('GET',root+'/runs/'+encodeURIComponent(required('id'))+'/frames');
    else if(command==='runs report'){
      const format=flags.format || 'json';
      if(!['json','junit'].includes(format))throw new CliError('Use --format json or junit.');
      result=await request('GET',root+'/runs/'+encodeURIComponent(required('id'))+'/report?format='+format,undefined,undefined,format==='junit');
      if(format==='junit'){console.log(result);return;}
    }else result=await request('GET',root+'/'+words[0]+'/'+encodeURIComponent(required('id')));
    writeResult(result,outputMode);
    process.exitCode=exit;
  }finally{
    try{if(!bearer)await request('POST','/api/dev/logout',{});}catch{/* A failed logout never exposes the in-memory cookie. */}
    cookie='';
  }
}

main().catch(error=>{
  const known=error instanceof CliError||error instanceof ControlError||error instanceof KeyringError||error instanceof DeveloperLoginError||error instanceof InputError;
  writeResult({error:{code:known?error.code:'CLIENT_ERROR',message:known?error.message:'Local client failed.',
    ...(error instanceof ControlError&&Object.keys(error.fieldErrors).length?{fieldErrors:error.fieldErrors}:{}),...(error instanceof CliError?error.details:{})}},outputMode,true);
  process.exitCode=2;
});
