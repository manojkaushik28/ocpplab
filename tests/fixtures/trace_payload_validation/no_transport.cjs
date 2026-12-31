// Loaded before actual validators. Imports are allowed; any transport/timer call is not.
const fs=require('node:fs');void process.stdout;void process.stderr;
let attempts=0;const deny=()=>{attempts++;throw Error('TRACE_VALIDATION_TRANSPORT_OR_TIMER_ATTEMPT');};
const net=require('node:net'),tls=require('node:tls'),http=require('node:http'),https=require('node:https'),dns=require('node:dns'),dgram=require('node:dgram'),cp=require('node:child_process');
net.Socket.prototype.connect=deny;net.Server.prototype.listen=deny;tls.connect=deny;
for(const module of [http,https])for(const name of ['request','get'])module[name]=deny;
for(const name of ['lookup','resolve','resolve4','resolve6'])dns[name]=deny;
dgram.createSocket=deny;for(const name of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork'])cp[name]=deny;
global.fetch=deny;global.WebSocket=class{constructor(){deny();}};global.setTimeout=deny;global.setInterval=deny;
process.on('exit',()=>fs.writeFileSync(process.env.EVLAB_TRACE_VALIDATION_AUDIT,JSON.stringify({attempts,scope:'ModuleFunctionAndGlobalTripwiresNotOSCapture'})+'\n'));
