import {openSync,closeSync,fstatSync,readSync,constants} from 'node:fs';
import {createHash} from 'node:crypto';
export type WebhookDestination={alias:string;name:string;workspaceId:string;environmentId:string;url:string;secret:string;revision:string};
export type WebhookConfiguration={destinations:WebhookDestination[]};
export function webhookConfiguration():WebhookConfiguration|null{
 let fd:number|undefined;
 try{
  fd=openSync(process.env.LAB_WEBHOOK_CONFIG||'.local/integrations/webhooks.json',constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);const info=fstatSync(fd);
  if(!info.isFile()||info.uid!==process.getuid?.()||info.mode&0o077||info.size>65536)return null;
  const buffer=Buffer.alloc(65537);let bytes=0;while(bytes<buffer.length){const count=readSync(fd,buffer,bytes,buffer.length-bytes,null);if(!count)break;bytes+=count;}if(bytes>65536)return null;
  const config=JSON.parse(buffer.subarray(0,bytes).toString('utf8'));
  if(!config||typeof config!=='object'||Object.keys(config).some(k=>!['version','enabled','adapter','destinations'].includes(k))||config.version!==1||config.enabled!==true||config.adapter!=='local-result-webhook-v1'||!Array.isArray(config.destinations)||config.destinations.length<1||config.destinations.length>100)return null;
  const names=new Set<string>(),destinations:WebhookDestination[]=[];
  for(const value of config.destinations){
   if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==6||Object.keys(value).some(k=>!['alias','name','workspaceId','environmentId','url','secret'].includes(k)))return null;
   if(typeof value.alias!=='string'||!/^[a-z][a-z0-9_-]{0,47}$/.test(value.alias)||names.has(value.alias)||typeof value.name!=='string'||!value.name.trim()||value.name.length>80||/[\u0000-\u001f\u007f]/.test(value.name))return null;
   if(!['workspaceId','environmentId'].every(key=>typeof value[key]==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(value[key]))||typeof value.secret!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(value.secret)||Buffer.from(value.secret,'base64').length!==32||Buffer.from(value.secret,'base64').toString('base64')!==value.secret||typeof value.url!=='string')return null;
   const url=new URL(value.url),port=Number(url.port),banned=[8787,8792,18881,8025,55439,Number(process.env.LAB_API_PORT||8792),Number(process.env.LAB_DB_PORT||55439),process.env.LAB_PREVIEW_ORIGIN?Number(new URL(process.env.LAB_PREVIEW_ORIGIN).port):8787];
   if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!Number.isInteger(port)||port<1024||port>65535||banned.includes(port)||url.pathname!=='/evlab-result'||url.username||url.password||url.search||url.hash||url.href!==value.url)return null;
   names.add(value.alias);destinations.push({...value,name:value.name.trim(),revision:createHash('sha256').update(JSON.stringify([value.alias,value.workspaceId,value.environmentId,value.url,value.secret])).digest('hex')});
  }
  return {destinations};
 }catch{return null;}finally{if(fd!==undefined)closeSync(fd);}
}
