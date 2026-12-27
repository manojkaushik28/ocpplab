/** TEST ONLY path classification. Exact selected aliases are not arbitrary ignored sources. */
import path from'node:path';
export const SELECTED_LIFETIME_VALIDATORS=Object.freeze(['.local/ocpp201-runtime/runtime/private-validations.js','.local/ocpp201-runtime/runtime/pinned_build.js']);
export function classifyLifetimeInput(input,sourceRoot,project){
 if([input,sourceRoot,project].some(v=>typeof v!=='string'||!path.isAbsolute(v)||path.resolve(v)!==v))throw Error('CANONICAL_INPUT_PATH_REQUIRED');
 if(input.endsWith('/apps/api/auth.ts')||input.endsWith('/apps/api/run_termination.ts')||input.endsWith('/apps/api/device201/authority/established_ports.ts'))throw Error('REAL_AUTH_OR_GLOBAL_CLEANUP_INPUT_FORBIDDEN');
 if(SELECTED_LIFETIME_VALIDATORS.some(n=>input===path.join(project,n)))return Object.freeze({kind:'SelectedValidator',name:path.relative(project,input)});
 if(input.startsWith(project+'/node_modules/'))return Object.freeze({kind:'Dependency',name:path.relative(project,input)});
 if(input.startsWith(sourceRoot+'/')){const name=path.relative(sourceRoot,input);if(name.split(path.sep).includes('.local'))throw Error('HIDDEN_IGNORED_SOURCE_FORBIDDEN');return Object.freeze({kind:'Source',name});}
 throw Error('UNREVIEWED_EXTERNAL_SOURCE_INPUT');
}
