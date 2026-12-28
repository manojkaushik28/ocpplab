/** Per-validation compatibility for the verified, reference-free OCPP 1.6
 * bundle. Schema bytes/IDs stay original. This is not a general URI resolver.
 */
import type {Options,Schema,SchemaContext,Validator,ValidatorResult} from 'jsonschema';
// @ts-expect-error jsonschema 1.5.0 has public context types but no helper subpath declaration.
import * as installedRuntime from 'jsonschema/lib/helpers';
type Path=(string|number)[];
type LocalContext=SchemaContext&{path:Path;resolve(target:string):string};
// The installed implementation supplies its exact existing property-path
// formatting. Only the newly-created local instance gets a makeChild method;
// no package export, shared prototype, global URL or validator is modified.
const installed=installedRuntime as {
 SchemaContext:new(schema:Schema,options:Options,path:Path,base:string,schemas:Record<string,Schema>)=>LocalContext;
 resolveUrl:(base:string|undefined,target:string)=>string;
};
function unsupported():never{throw new Error('OCPP16_SCHEMA_CONTEXT_UNSUPPORTED');}
/** Conservative guard for this pinned bundle only. No references or nested
 * identifiers are indexed implicitly when a fourth context is supplied. */
export function assertOcpp16ContextSchema(schema:Schema):void{
 if(!schema||typeof schema!=='object'||Array.isArray(schema))unsupported();const id=schema.$id||schema.id;
 if(typeof id!=='string'||!id||id.includes('#')||! /^[A-Za-z][A-Za-z0-9+.-]*:/.test(id))unsupported();
 const seen=new Set<object>();const visit=(value:unknown,root=false)=>{
  if(value===null||typeof value!=='object')return;if(seen.has(value))unsupported();seen.add(value);
  if(Object.hasOwn(value,'$ref'))unsupported();
  const node=value as Record<string,unknown>;
  if(!root&&(typeof node.id==='string'||typeof node.$id==='string'))unsupported();
  for(const child of Object.values(node))visit(child);
 };visit(schema,true);
}
function context(schema:Schema,options:Options,path:Path,base:string,schemas:Record<string,Schema>):LocalContext{
 const local=new installed.SchemaContext(schema,options,path,base,schemas);
 local.makeChild=(child:Schema,key?:string|number)=>{
  const id=child.$id||child.id,childBase=id?installed.resolveUrl(local.base,id):local.base;
  const next=context(child,local.options,key===undefined?local.path:local.path.concat([key]),childBase,Object.create(local.schemas));
  if(id&&!next.schemas[childBase])next.schemas[childBase]=child;return next;
 };
 return local;
}
export function validateOcpp16Context(validator:Validator,payload:unknown,schema:Schema,options:Options={}):ValidatorResult{
 assertOcpp16ContextSchema(schema);const base=installed.resolveUrl(options.base,schema.$id||schema.id!),schemas=Object.create(validator.schemas) as Record<string,Schema>;schemas[base]=schema;
 return validator.validate(payload,schema,options,context(schema,options,[],base,schemas));
}
