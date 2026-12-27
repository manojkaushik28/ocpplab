// Application-owned form projection; never returns a normative schema body.
export const OFFLINE_FORM_REVISION='local-offline-form@1';
export const OFFLINE_EXAMPLE_REVISION='local-synthetic-example@1';
const types=['string','integer','number','boolean','object','array'];
function sample(schema:any,name:string,depth=0):any{
 if(depth>12 || !schema || !types.includes(schema.type))throw new Error('Unsupported private form structure.');
 if(Array.isArray(schema.enum) && schema.enum.length)return schema.enum[0];
 if(schema.type==='object'){
  const value:Record<string,unknown>={};
  for(const key of schema.required || [])value[key]=sample(schema.properties?.[key],key,depth+1);
  return value;
 }
 if(schema.type==='array')return [sample(schema.items,name,depth+1)];
 if(schema.type==='boolean')return false;
 if(schema.type==='integer' || schema.type==='number')return ['stackLevel','startPeriod'].includes(name)?0:1;
 if(schema.format==='date-time')return '2026-01-01T00:00:00Z';
 if(['location','url'].includes(name) || schema.format==='uri')return 'https://example.invalid/synthetic';
 const examples:Record<string,string>={chargePointVendor:'Synthetic Lab',chargePointModel:'Virtual AC',idTag:'SYNTHETIC-001',value:'42',key:'SyntheticKey',vendorId:'SyntheticLab',messageId:'SyntheticMessage'};
 return (examples[name] || 'synthetic').slice(0,schema.maxLength || 64);
}
export function requestForm(action:string,schema:any,reference:any):any{
 if(schema?.type!=='object' || !schema.properties || Object.keys(schema.properties).length>64)throw new Error('Private request form unavailable.');
 const required=new Set(schema.required || []);
 const fields=Object.entries(schema.properties).map(([name,raw])=>{
  const field=raw as any;if(!/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(name) || !types.includes(field.type))throw new Error('Private field projection unavailable.');
  const result:any={name,type:field.type,required:required.has(name)};
  if(Array.isArray(field.enum)){if(field.enum.length>128 || field.enum.some((v:any)=>typeof v!=='string' || v.length>128))throw new Error('Private field choices unavailable.');result.choices=field.enum;}
  if(Number.isInteger(field.maxLength))result.maxLength=field.maxLength;
  if(['date-time','uri'].includes(field.format))result.format=field.format;
  // A synthetic seed for optional complex fields is input data, not a schema.
  result.example=sample(field,name);
  return result;
 });
 return {action,reference,fields,example:[2,'synthetic-001',action,sample(schema,action)]};
}
export const diagnosticMessages:Record<string,string>={required:'This field is required.',type:'Use the expected field type.',enum:'Choose a supported value.',format:'Use the expected value format.',maxLength:'This text exceeds the allowed length.',additionalProperties:'Remove unsupported fields from this object.',minItems:'Add the required items.',maxItems:'Reduce the number of items.',minimum:'Use a value within the supported range.',maximum:'Use a value within the supported range.',multipleOf:'Use the supported numeric increment.'};
