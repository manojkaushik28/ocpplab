import {createRequire} from 'node:module';import path from 'node:path';import fs from 'node:fs';
const [root,out]=process.argv.slice(2),require=createRequire(path.join(root,'package.json')),esbuild=require('esbuild'),here=path.join(root,'tests/fixtures/device201_authority_fusion');
const result=await esbuild.build({entryPoints:[path.join(here,'tests.ts')],bundle:true,platform:'node',format:'cjs',outfile:out,metafile:true,alias:{'@evlab/ocpp201-private-validator':path.join(root,'.local/ocpp201-runtime/runtime/private-validations.js'),'@evlab/ocpp201-private-build':path.join(root,'.local/ocpp201-runtime/runtime/pinned_build.js')},plugins:[{name:'ControlledOriginalReadShapeAndUnusedRegistry',setup(b){
 b.onResolve({filter:/^controlled-original-authority-reader$/},()=>({path:path.join(root,'apps/api/device201/authority/postgres.ts'),namespace:'OriginalReadShape'}));
 b.onResolve({filter:/^\.\.\/\.\.\/auth$/},a=>a.importer.endsWith('/authority/established_ports.ts')?{path:path.join(here,'registry.ts')}:null);
 b.onResolve({filter:/^\./,namespace:'OriginalReadShape'},a=>{const base=path.resolve(path.dirname(a.importer),a.path),file=[base,base+'.ts',path.join(base,'index.ts')].find(p=>fs.existsSync(p));if(!file)throw Error('ORIGINAL_RELATIVE_IMPORT_REQUIRED');return {path:file};});
 b.onLoad({filter:/.*/,namespace:'OriginalReadShape'},a=>{let body=fs.readFileSync(a.path,'utf8');const file=fs.readFileSync(path.join(here,'sql.ts'),'utf8'),old=file.match(/export const CURRENT_AUTHORITY_SQL=`([\s\S]*?)`;/)?.[1];if(!old)throw Error('PINNED_CURRENT_SQL_REQUIRED');
 const replace=(before,after)=>{if(body.split(before).length!==2)throw Error('EXACT_CONTROLLED_READ_TRANSFORM_REQUIRED');body=body.replace(before,after);};
 replace('preparedAuthorityRequest([...scope(c),kind,id])','`'+old+'`,[...scope(c),kind,id]');
 const marker='  const request={payload:loaded.requestPayload};';if(body.split(marker).length!==3)throw Error('EXACT_TWO_REQUEST_SITES_REQUIRED');
 body=body.replace(marker,"  const request=(await this.client.query(`SELECT payload FROM evlab.device201_resource_request_payloads WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND kind='Session' AND resource_id=$3 FOR SHARE`,scope(c))).rows[0];");
 body=body.replace(marker,"  const request=(await this.client.query(`SELECT payload FROM evlab.device201_resource_request_payloads WHERE(workspace_id,environment_id,run_id)=($1,$2,$3) AND kind=$4 AND resource_id=$5 FOR SHARE`,[...scope(c),kind,ref.id])).rows[0];");
 return {contents:body,loader:'ts',resolveDir:path.dirname(a.path)};});
 }}]});fs.writeFileSync(out+'.meta.json',JSON.stringify(result.metafile,null,2)+'\n');
