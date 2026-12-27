// Test-only tripwires. The actual leaf has no imports or transport argument.
const Module=require('node:module'),fs=require('node:fs'),original=Module._load;
// Initialize the harness's inherited stdio pipes before trapping module loads.
void process.stdout;void process.stderr;
let attempts=0;const denied=new Set(['net','tls','http','https','dns','dgram','child_process','worker_threads']);
function no(){attempts++;throw Error('OFFLINE_TRANSPORT_OR_TIMER_ATTEMPT');}
Module._load=function(name,...args){if(denied.has(name.replace(/^node:/,'')))no();return Reflect.apply(original,this,[name,...args]);};
global.fetch=no;global.WebSocket=class{constructor(){no();}};global.XMLHttpRequest=class{constructor(){no();}};global.setTimeout=no;global.setInterval=no;
process.on('exit',()=>fs.writeFileSync(process.env.EVLAB_TRACE_IMPORT_AUDIT_OUTPUT,JSON.stringify({attempts,classification:'ModuleAndGlobalTripwires;NotOSNetworkCapture'})+'\n'));
