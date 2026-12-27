import {createHash} from 'node:crypto';
import {lstatSync} from 'node:fs';
import {privateProcess} from './private_process';
export const KEYRING_SERVICE='org.evcharginglab.native-cli.v1';
export type CredentialContext={apiOrigin:string;workspaceId:string;environmentId:string};
export type StoredCredential=CredentialContext&{version:1;clientId:'evlab-native-cli';principal:string;credentialId:string;expiresAt:string;token:string};
export class KeyringError extends Error{
 constructor(public code:string){super(code==='KEYRING_INVALID'?'The selected OS credential entry is invalid. Inspect or remove that entry before signing in.':code==='KEYRING_UNSUPPORTED'?'OS credential storage is not supported on this platform. Use an explicit CI service token.':'The OS credential store is unavailable, locked or denied access. Unlock it explicitly or use a CI service token.');}
}
export function keyringAccount(context:CredentialContext):string{
 let url:URL;try{url=new URL(context.apiOrigin);}catch{throw new KeyringError('KEYRING_INVALID');}
 if(url.protocol!=='http:' || url.hostname!=='127.0.0.1' || !url.port || Number(url.port)<1024 || url.origin!==context.apiOrigin || ![context.workspaceId,context.environmentId].every(v=>/^[A-Za-z0-9_.-]{1,64}$/.test(v)))throw new KeyringError('KEYRING_INVALID');
 return createHash('sha256').update(JSON.stringify([context.apiOrigin,context.workspaceId,context.environmentId])).digest('hex');
}
export function validateStored(value:any,context:CredentialContext):StoredCredential{
 const fields=['version','clientId','apiOrigin','workspaceId','environmentId','principal','credentialId','expiresAt','token'];
 if(!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).length!==fields.length || Object.keys(value).some(k=>!fields.includes(k)) || value.version!==1 || value.clientId!=='evlab-native-cli' || value.apiOrigin!==context.apiOrigin || value.workspaceId!==context.workspaceId || value.environmentId!==context.environmentId ||
  ![value.principal,value.credentialId].every(v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v)) || typeof value.expiresAt!=='string' || !Number.isFinite(Date.parse(value.expiresAt)) || typeof value.token!=='string' || !/^evlab_[0-9a-f]{64}$/.test(value.token))throw new KeyringError('KEYRING_INVALID');
 return value as StoredCredential;
}
function quoted(value:string):string{
 if(/[\x00-\x1f\x7f]/.test(value))throw new KeyringError('KEYRING_INVALID');
 return '"'+value.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"';
}
export function osKeyring(context:CredentialContext,options:{path?:string;timeoutMs?:number}={}){
 const account=keyringAccount(context),timeoutMs=options.timeoutMs||30000;
 const run=async(args:string[],input='')=>{
  try{return await privateProcess('/usr/bin/security',args,input,{timeoutMs,maxBytes:8192});}
  catch{throw new KeyringError('KEYRING_UNAVAILABLE');}
 };
 const path=async()=>{
  if(process.platform!=='darwin')throw new KeyringError('KEYRING_UNSUPPORTED');
  let value=options.path||process.env.EVLAB_KEYCHAIN_PATH||'';
  if(!value){const selected=await run(['default-keychain','-d','user']);if(selected.exitCode!==0)throw new KeyringError('KEYRING_UNAVAILABLE');value=selected.stdout.trim();if(value.startsWith('"')&&value.endsWith('"'))value=value.slice(1,-1);}
  try{const file=lstatSync(value);if(!value.startsWith('/') || value.length>1024 || /[\x00-\x1f\x7f]/.test(value) || !file.isFile() || file.isSymbolicLink())throw new Error();}
  catch{throw new KeyringError('KEYRING_UNAVAILABLE');}
  return value;
 };
 const read=async():Promise<StoredCredential|null>=>{
  const selected=await path(),result=await run(['find-generic-password','-a',account,'-s',KEYRING_SERVICE,'-w',selected]);
  if(result.exitCode===44&&result.stdout==='')return null;
  if(result.exitCode!==0)throw new KeyringError('KEYRING_UNAVAILABLE');
  try{return validateStored(JSON.parse(result.stdout.trim()),context);}catch{throw new KeyringError('KEYRING_INVALID');}
 };
 return {read,
  async write(value:StoredCredential):Promise<void>{
   validateStored(value,context);const selected=await path(),serialized=JSON.stringify(value);
   const command='add-generic-password -a '+quoted(account)+' -s '+quoted(KEYRING_SERVICE)+' -w '+quoted(serialized)+' '+quoted(selected)+'\n';
   if(Buffer.byteLength(command)>3900)throw new KeyringError('KEYRING_INVALID');
   const result=await run(['-i'],command);if(result.exitCode!==0)throw new KeyringError('KEYRING_UNAVAILABLE');
   const confirmed=await read();if(!confirmed || JSON.stringify(confirmed)!==serialized)throw new KeyringError('KEYRING_UNAVAILABLE');
  },
  async remove():Promise<void>{
   const selected=await path();const result=await run(['delete-generic-password','-a',account,'-s',KEYRING_SERVICE,selected]);
   if(![0,44].includes(result.exitCode))throw new KeyringError('KEYRING_UNAVAILABLE');
   if(await read()!==null)throw new KeyringError('KEYRING_UNAVAILABLE');
  }
 };
}
