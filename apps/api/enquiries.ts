// Public enquiries use a separately configured fixed local receiver, never test-target egress.
import {openSync,closeSync,fstatSync,readSync,constants} from 'node:fs';
import {request as httpRequest} from 'node:http';
import {createHash,randomUUID} from 'node:crypto';
import {ControlError,requireObject} from '../../packages/contracts/local';
import {withDatabase} from './store';

const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
type Configuration={receiverUrl:string;secret:string;binding:string};
type Enquiry={kind:string;name:string;email:string;organization:string;message:string;consent:true};
function configuration():Configuration|null {
 let fd:number|undefined;
 try{
  fd=openSync(process.env.LAB_ENQUIRY_CONFIG || '.local/enquiries/config.json',constants.O_RDONLY|constants.O_NOFOLLOW);
  const stat=fstatSync(fd);
  if(!stat.isFile() || stat.uid!==process.getuid?.() || (stat.mode & 0o077)!==0 || stat.size>4096)return null;
  const data=Buffer.alloc(4097);let offset=0;
  while(offset<data.length){const count=readSync(fd,data,offset,data.length-offset,null);if(!count)break;offset+=count;}
  if(offset>4096)return null;
  const value=JSON.parse(data.subarray(0,offset).toString('utf8'));
  if(!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).some(k=>!['enabled','adapter','receiverUrl','secret'].includes(k)) || value.enabled!==true || value.adapter!=='local-callback-v1' || typeof value.receiverUrl!=='string' || typeof value.secret!=='string' || !/^[A-Za-z0-9_-]{32,256}$/.test(value.secret))return null;
  const url=new URL(value.receiverUrl);
  if(url.protocol!=='http:' || url.hostname!=='127.0.0.1' || !url.port || Number(url.port)<1024 || url.pathname!=='/evlab-enquiries' || url.href!==value.receiverUrl || url.username || url.password || url.search || url.hash)return null;
  return {receiverUrl:url.href,secret:value.secret,binding:hash(JSON.stringify([url.href,value.secret]))};
 }catch{return null;}finally{if(fd!==undefined)closeSync(fd);}
}
export function enquiryAvailability(){return {revision:'local-enquiry@1',configured:configuration()!==null,mode:'local-callback',externalDelivery:false};}
export function enquiryInput(raw:unknown):Enquiry {
 const value=requireObject(raw);const fields=['kind','name','email','organization','message','consent'];
 if(Object.keys(value).some(k=>!fields.includes(k)) || Buffer.byteLength(JSON.stringify(value),'utf8')>4096)throw new ControlError(400,'VALIDATION_FAILED','Use the bounded enquiry fields.');
 const errors:Record<string,string>={};
 if(!['contact','demo','plan'].includes(String(value.kind)))errors.kind='Choose contact, demo or plan.';
 const string=(key:string,min:number,max:number,multiline=false)=>{
  const v=typeof value[key]==='string'?(value[key] as string).trim():'';
  if(v.length<min || v.length>max || (multiline?/[\u0000-\u0008\u000b-\u001f\u007f]/:/[\u0000-\u001f\u007f]/).test(v))errors[key]=`Use ${min}–${max} characters.`;
  return v;
 };
 const name=string('name',1,80),email=string('email',3,254),organization=value.organization===undefined?'':string('organization',0,120),message=string('message',10,2000,true);
 if(!/^[^\s@<>]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(email))errors.email='Enter a valid email address.';
 if(value.consent!==true)errors.consent='Allow routing this message to the configured local receiver.';
 if(Object.keys(errors).length)throw new ControlError(400,'VALIDATION_FAILED','Check the enquiry fields.',errors);
 return {kind:value.kind as string,name,email,organization,message,consent:true};
}
function deliver(config:Configuration,id:string,key:string,enquiry:Enquiry):Promise<string|null>{
 const data=JSON.stringify({revision:'local-enquiry@1',submissionId:id,enquiry});
 return new Promise(resolve=>{
  let settled=false;let timer:ReturnType<typeof setTimeout>|undefined;
  const finish=(receipt:string|null)=>{if(settled)return;settled=true;if(timer)clearTimeout(timer);resolve(receipt);};
  const req=httpRequest(new URL(config.receiverUrl),{method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data),Authorization:'Bearer '+config.secret,'Idempotency-Key':key}},res=>{
   const chunks:Buffer[]=[];let bytes=0;
   res.on('data',chunk=>{bytes+=chunk.length;if(bytes>2048){res.destroy();finish(null);}else chunks.push(chunk);});
   res.on('end',()=>{
    if(settled)return;
    try{
     const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
     if(res.statusCode===202 && Object.keys(value).length===3 && value.accepted===true && value.idempotencyKey===key && typeof value.receiptId==='string' && UUID.test(value.receiptId)){finish(value.receiptId);return;}
    }catch{/* Receiver content never enters a public error or log. */}
    finish(null);
   });
   res.on('error',()=>finish(null));res.on('aborted',()=>finish(null));
  });
  timer=setTimeout(()=>{req.destroy();finish(null);},3000);
  req.on('error',()=>finish(null));req.end(data);
 });
}
export async function submitEnquiry(raw:unknown,keyValue:unknown):Promise<{status:number;value:unknown}>{
 const config=configuration();
 if(!config)throw new ControlError(503,'ENQUIRY_NOT_CONFIGURED','Enquiry delivery is not configured. No new dispatch was attempted.');
 if(typeof keyValue!=='string' || !UUID.test(keyValue))throw new ControlError(400,'VALIDATION_FAILED','Use a random UUID Idempotency-Key.');
 const key=keyValue,enquiry=enquiryInput(raw),canonical=JSON.stringify(enquiry),keyHash=hash(key);
 const work=await withDatabase(async client=>{
  await client.query('BEGIN');
  try{
   await client.query('SELECT pg_advisory_xact_lock(617031)');
   await client.query("DELETE FROM evlab.public_enquiries WHERE created_at<statement_timestamp()-INTERVAL '7 days'");
   let row=(await client.query('SELECT *,lease_until>statement_timestamp() AS active,updated_at>statement_timestamp()-INTERVAL \'15 seconds\' AS cooling FROM evlab.public_enquiries WHERE key_hash=$1 FOR UPDATE',[keyHash])).rows[0];
   if(row){
    if(row.input_hash!==hash(row.salt+'\n'+canonical))throw new ControlError(409,'IDEMPOTENCY_CONFLICT','This submission key belongs to different input.');
    if(row.state==='Accepted'){await client.query('COMMIT');return {row,dispatch:false};}
    if(row.configuration_hash!==config.binding)throw new ControlError(409,'ENQUIRY_CONFIGURATION_CHANGED','Delivery configuration changed. The original outcome remains unconfirmed; no new delivery was attempted.');
    if(row.state==='Sending' && row.active){await client.query('COMMIT');return {row,dispatch:false};}
    if(row.cooling)throw new ControlError(429,'ENQUIRY_COOLDOWN','Wait 15 seconds before an explicit same-key retry.');
    if(Number(row.attempts)>=3)throw new ControlError(409,'ENQUIRY_ATTEMPTS_EXHAUSTED','The bounded retry limit was reached. Delivery remains unconfirmed.');
   }
   const counts=(await client.query("SELECT count(*) FILTER(WHERE created_at>statement_timestamp()-INTERVAL '1 hour')::int AS admissions,COALESCE(sum(attempts) FILTER(WHERE updated_at>statement_timestamp()-INTERVAL '1 hour'),0)::int AS attempts FROM evlab.public_enquiries")).rows[0];
   if(!row && counts.admissions>=60 || counts.attempts>=180)throw new ControlError(429,'ENQUIRY_RATE_LIMIT','Local enquiry capacity is temporarily full. Try later.');
   const lease=randomUUID();
   if(row){row=(await client.query("UPDATE evlab.public_enquiries SET state='Sending',lease=$2,attempts=attempts+1,updated_at=statement_timestamp(),lease_until=statement_timestamp()+INTERVAL '8 seconds' WHERE id=$1 RETURNING *",[row.id,lease])).rows[0];}
   else{
    const salt=randomUUID();row=(await client.query("INSERT INTO evlab.public_enquiries(id,key_hash,salt,input_hash,configuration_hash,state,lease,attempts,lease_until) VALUES($1,$2,$3,$4,$5,'Sending',$6,1,statement_timestamp()+INTERVAL '8 seconds') RETURNING *",[randomUUID(),keyHash,salt,hash(salt+'\n'+canonical),config.binding,lease])).rows[0];
   }
   await client.query('COMMIT');return {row,dispatch:true};
  }catch(error){await client.query('ROLLBACK');throw error;}
 });
 if(!work.dispatch){
  if(work.row.state==='Accepted')return {status:200,value:{state:'Accepted',submissionId:work.row.id,receiptId:work.row.receipt_id,delivery:'local-callback',externalDelivery:false}};
  return {status:202,value:{state:'Pending',submissionId:work.row.id,externalDelivery:false}};
 }
 // Recheck trusted configuration before beginning the fixed external-to-API hop.
 if(configuration()?.binding!==config.binding)throw new ControlError(503,'ENQUIRY_NOT_CONFIGURED','Delivery configuration changed. No receipt was confirmed.');
 const receipt=await deliver(config,work.row.id,key,enquiry);
 const saved=await withDatabase(async client=>(await client.query("UPDATE evlab.public_enquiries SET state=$3,receipt_id=$4,updated_at=statement_timestamp() WHERE id=$1 AND lease=$2 RETURNING id",[work.row.id,work.row.lease,receipt?'Accepted':'Unconfirmed',receipt])).rows.length===1);
 if(!saved || !receipt)throw new ControlError(503,'ENQUIRY_UNCONFIRMED','Delivery is unconfirmed. Keep the original input and key for explicit retry.');
 return {status:200,value:{state:'Accepted',submissionId:work.row.id,receiptId:receipt,delivery:'local-callback',externalDelivery:false}};
}
