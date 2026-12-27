// Versioned delivery signing through the established native crypto library.
import {createHmac,timingSafeEqual} from 'node:crypto';
export const WEBHOOK_REVISION='evlab-result-webhook@1';
const validId=(id:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
const validKey=(key:string)=>/^[A-Za-z0-9+/]{43}=$/.test(key)&&Buffer.from(key,'base64').length===32&&Buffer.from(key,'base64').toString('base64')===key;
export function webhookSignature(key:string,id:string,timestamp:number,body:string):string{
 if(!validKey(key)||!validId(id)||!Number.isSafeInteger(timestamp)||timestamp<1||Buffer.byteLength(body)>4096)throw new Error('Invalid webhook signing input.');
 return 'v1,'+createHmac('sha256',Buffer.from(key,'base64')).update(id+'.'+timestamp+'.'+body).digest('base64');
}
export function verifyWebhookSignature(key:string,id:string,timestamp:string,body:string,signature:string,nowSeconds=Math.floor(Date.now()/1000)):boolean{
 if(!/^\d{1,12}$/.test(timestamp)||!Number.isSafeInteger(nowSeconds)||Math.abs(nowSeconds-Number(timestamp))>300||!/^v1,[A-Za-z0-9+/]{43}=$/.test(signature))return false;
 try{const expected=webhookSignature(key,id,Number(timestamp),body);return timingSafeEqual(Buffer.from(expected),Buffer.from(signature));}catch{return false;}
}
