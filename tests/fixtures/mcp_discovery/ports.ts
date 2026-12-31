import{EventEmitter}from'node:events';
export const forwarded:any[]=[];export let reply:any={items:[],nextCursor:null};export let bytes:Buffer|undefined,status=200;
export function reset(value:any={items:[],nextCursor:null},code=200,raw?:Buffer){forwarded.length=0;reply=value;status=code;bytes=raw;}
export function request(options:any,callback:(r:any)=>void){forwarded.push(options);const req=new EventEmitter()as any;req.setTimeout=()=>req;req.destroy=()=>{};req.end=()=>{const response=new EventEmitter()as any;response.statusCode=status;callback(response);queueMicrotask(()=>{response.emit('data',bytes||Buffer.from(JSON.stringify(reply)));response.emit('end');});};return req;}
