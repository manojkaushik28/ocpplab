import {request} from 'node:http';
import {ControlError} from '../../packages/contracts/local';
import {withDatabase} from './store';

type StatusConfig={url:string;issuer:string;realm:string;statusClientId?:string;statusClientSecret?:string};
let serviceToken:{value:string;until:number}|undefined;
// Only fixed loopback identity endpoints are passed here. Bodies and credentials
// are never logged, persisted with evidence, or included in control errors.
function identity(config:StatusConfig,path:string,body?:string,bearer?:string):Promise<{status:number;value:any}>{
 return new Promise((resolve,reject)=>{
  let settled=false;
  const fail=()=>{if(!settled){settled=true;reject(new ControlError(503,'IDENTITY_UNAVAILABLE','Account status is unavailable. Try again.'));}};
  const req=request(new URL(config.url+path),{method:body===undefined?'GET':'POST',headers:body===undefined?{Authorization:'Bearer '+(bearer || '')}:{'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(body)}},res=>{
   let size=0;const chunks:Buffer[]=[];
   res.on('data',chunk=>{size+=chunk.length;if(size>65536){res.destroy();fail();}else chunks.push(chunk);});
   res.on('error',fail);
   res.on('end',()=>{
    if(settled)return;
    if(res.statusCode===404 && body===undefined){settled=true;resolve({status:404,value:null});return;}
    if(res.statusCode!==200){serviceToken=undefined;fail();return;}
    try{const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));settled=true;resolve({status:200,value});}catch{fail();}
   });
  });
  req.setTimeout(4000,()=>{req.destroy();fail();});req.on('error',fail);req.end(body);
 });
}
export async function checkServiceOwner(principal:string,config:StatusConfig):Promise<void>{
 if(config.statusClientId!=='evlab-identity-status' || !config.statusClientSecret)
  throw new ControlError(503,'IDENTITY_UNAVAILABLE','Configure the local account-status client before using developer credentials.');
 const owner=await withDatabase(async client=>(await client.query('SELECT issuer,subject FROM evlab.users WHERE id=$1',[principal])).rows[0]);
 if(!owner || owner.issuer!==config.issuer || !/^[a-zA-Z0-9-]{1,128}$/.test(owner.subject))
  throw new ControlError(403,'DISPATCH_REVOKED','Developer credential owner is unavailable.');
 if(!serviceToken || serviceToken.until<=Date.now()){
  const result=await identity(config,'/realms/'+config.realm+'/protocol/openid-connect/token',new URLSearchParams({grant_type:'client_credentials',client_id:config.statusClientId,client_secret:config.statusClientSecret}).toString());
  if(typeof result.value.access_token!=='string' || result.value.access_token.length>16384 || !Number.isFinite(result.value.expires_in) || result.value.expires_in<=0)
   throw new ControlError(503,'IDENTITY_UNAVAILABLE','Invalid account-status response.');
  serviceToken={value:result.value.access_token,until:Date.now()+Math.min(60,result.value.expires_in)*1000-1000};
 }
 const bearer=serviceToken?.value;
 if(!bearer)throw new ControlError(503,'IDENTITY_UNAVAILABLE','Account status is unavailable. Try again.');
 const result=await identity(config,'/admin/realms/'+config.realm+'/users/'+encodeURIComponent(owner.subject),undefined,bearer);
 if(result.status===200 && (result.value?.id!==owner.subject || typeof result.value.enabled!=='boolean' || typeof result.value.emailVerified!=='boolean'))
  throw new ControlError(503,'IDENTITY_UNAVAILABLE','Invalid account-status response.');
 if(result.status===200 && result.value.id===owner.subject && result.value.enabled===true && result.value.emailVerified===true)return;
 // Once observed, owner revocation is durable: re-enabling the owner cannot
 // silently reactivate old tokens or schedules. A human must issue fresh ones.
 await withDatabase(client=>client.query(`WITH revoked AS (
  UPDATE evlab.developer_credentials SET revoked_at=now() WHERE owner_id=$1 AND revoked_at IS NULL
  RETURNING id,workspace_id,environment_id
 ) INSERT INTO evlab.audit(workspace_id,environment_id,principal,action,resource_id,request_id)
   SELECT workspace_id,environment_id,$1,'credential.owner-revoked',id,'identity-status' FROM revoked`,[principal]));
 throw new ControlError(403,'DISPATCH_REVOKED','Developer credential owner is no longer active and verified.');
}
