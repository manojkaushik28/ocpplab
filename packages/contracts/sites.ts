import {ControlError,requireObject} from './local';
export const SITE_POLICY='local-virtual-sites@1';
export const validRevision=(value:unknown,zero=false)=>Number.isInteger(value) && Number(value)>=(zero?0:1) && Number(value)<2147483647;
export function siteFailure(field:string,message:string):never{throw new ControlError(400,'VALIDATION_FAILED',message,{[field]:message});}
export function suppliedText(value:unknown,field:string,max:number,nullable=false):string|null{
 if(nullable && (value===null || value===''))return null;
 if(typeof value!=='string' || !value.trim() || value.length>max || /[\u0000-\u001f\u007f]/.test(value))siteFailure(field,'Use bounded supplied text without control characters.');
 return value.trim();
}
export function countryCode(value:unknown):string|null{
 if(value===null || value==='')return null;if(typeof value!=='string' || !/^[A-Za-z]{2}$/.test(value))siteFailure('countryCode','Use an optional two-letter supplied country code.');return value.toUpperCase();
}
export function siteChanges(raw:unknown,create=false):any{
 const value=requireObject(raw),allowed=create?['name','latitude','longitude','countryCode','operatorLabel']:['revision','name','latitude','longitude','countryCode','operatorLabel','archived'];
 if(Object.keys(value).some(name=>!allowed.includes(name)))siteFailure('$','Unsupported site field.');
 if(!create && !validRevision(value.revision))siteFailure('revision','Use the current site revision below the revision limit.');
 const result:any={};if(create || value.name!==undefined)result.name=suppliedText(value.name,'name',120);
 if((value.latitude===undefined)!==(value.longitude===undefined))siteFailure('latitude','Supply or clear both coordinates together.');
 if(value.latitude!==undefined){
  const clear=!create && value.latitude===null && value.longitude===null;
  if(!clear && (typeof value.latitude!=='number' || !Number.isFinite(value.latitude) || value.latitude < -90 || value.latitude>90 || typeof value.longitude!=='number' || !Number.isFinite(value.longitude) || value.longitude< -180 || value.longitude>180))siteFailure('latitude','Use a finite coordinate pair within geographic bounds.');
  result.latitude=value.latitude;result.longitude=value.longitude;
 }else if(create){result.latitude=null;result.longitude=null;}
 if(value.countryCode!==undefined || create)result.countryCode=countryCode(value.countryCode??null);
 if(value.operatorLabel!==undefined || create)result.operatorLabel=suppliedText(value.operatorLabel??null,'operatorLabel',120,true);
 if(value.archived!==undefined){if(typeof value.archived!=='boolean')siteFailure('archived','Use an explicit archive/restore boolean.');result.archived=value.archived;}
 if(!create && Object.keys(result).length===0)siteFailure('$','Choose at least one site field to change.');
 return create?result:{revision:value.revision,...result};
}
export function assignmentInput(raw:unknown):any{
 const value=requireObject(raw);if(Object.keys(value).some(name=>!['siteId','siteRevision','stations'].includes(name)))siteFailure('$','Unsupported assignment field.');
 if(value.siteId!==null && (typeof value.siteId!=='string' || !/^[A-Za-z0-9-]{1,64}$/.test(value.siteId)))siteFailure('siteId','Choose a scoped site or explicit null to unassign.');
 if(value.siteId===null?value.siteRevision!==null:!validRevision(value.siteRevision))siteFailure('siteRevision','Use the target site revision, or null when unassigning.');
 if(!Array.isArray(value.stations) || value.stations.length<1 || value.stations.length>100)siteFailure('stations','Select between one and 100 explicit stations.');
 const stations=value.stations.map((raw:any)=>{const row=requireObject(raw);if(Object.keys(row).some(k=>!['id','revision'].includes(k)) || typeof row.id!=='string' || !/^[A-Za-z0-9-]{1,64}$/.test(row.id) || !validRevision(row.revision))siteFailure('stations','Each explicit station needs its current ID/revision.');return {id:row.id,revision:row.revision};});
 if(new Set(stations.map((row:any)=>row.id)).size!==stations.length)siteFailure('stations','Do not repeat station IDs.');stations.sort((a:any,b:any)=>a.id<b.id?-1:a.id>b.id?1:0);
 return {siteId:value.siteId,siteRevision:value.siteRevision,stations};
}
