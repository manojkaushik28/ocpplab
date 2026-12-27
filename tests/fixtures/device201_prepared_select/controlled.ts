/** Explicit TEST ONLY fixed-config translation for existing SQL doubles.
 * Production forwards query(config) to actual pg and never calls this helper. */
import {copyFixedPreparedSelect} from '../../../apps/api/device201/prepared_select';
import {SourceFault} from '../../../apps/api/device201/source/types';
export async function controlledPreparedClient<T>(client:any,body:(client:any)=>Promise<T>):Promise<T>{
 const original=client.query;client.query=(input:unknown,values?:unknown[])=>{
  if(typeof input==='string')return original.call(client,input,values);
  const config=copyFixedPreparedSelect(input);if(!config||values!==undefined)throw new SourceFault('CONTROLLED_PREPARED_CONFIG_INVALID');
  return original.call(client,config.text,config.values);
 };
 try{return await body(client);}finally{client.query=original;}
}
