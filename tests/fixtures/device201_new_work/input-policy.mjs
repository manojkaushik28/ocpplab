/** Closed test build boundary; selected private aliases are exact exceptions, not a generic .local permit. */
import path from 'node:path';
export const SELECTED_NEW_WORK_VALIDATORS=Object.freeze(['.local/ocpp201-runtime/runtime/private-validations.js','.local/ocpp201-runtime/runtime/pinned_build.js']);
export function classifyNewWorkInput(input,sourceRoot,projectRoot){
 const source=path.resolve(sourceRoot),project=path.resolve(projectRoot);
 if(typeof input!=='string'||!path.isAbsolute(input)||input!==path.resolve(input))throw Error('NEW_WORK_INPUT_PATH_INVALID');
 for(const name of SELECTED_NEW_WORK_VALIDATORS)if(input===path.join(project,name))return Object.freeze({kind:'SelectedValidator',name});
 if(input.startsWith(project+'/node_modules/'))return Object.freeze({kind:'Dependency',name:path.relative(project,input)});
 if(!input.startsWith(source+'/'))throw Error('NEW_WORK_SOURCE_FALLBACK_REFUSED');
 const name=path.relative(source,input);
 if(name.split(path.sep).includes('.local')||!name.match(/^(apps\/api|packages\/contracts|tests\/fixtures)\//)||name==='apps/api/auth.ts'||name==='apps/api/run_termination.ts'||name==='apps/api/device201/authority/established_ports.ts')throw Error('NEW_WORK_HIDDEN_OR_AUTH_INPUT_REFUSED');
 return Object.freeze({kind:'Source',name});
}
