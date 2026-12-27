/** TEST ONLY. Fail the process if these non-network tests attempt a real socket. */
'use strict';
const net=require('node:net'),tls=require('node:tls');
let attempted=0;
function deny(){attempted++;throw Object.assign(new Error('REAL_SOCKET_EXECUTION_REFUSED'),{code:'REAL_SOCKET_EXECUTION_REFUSED'});}
net.createServer=deny;net.connect=deny;net.createConnection=deny;
net.Server.prototype.listen=deny;net.Socket.prototype.connect=deny;tls.connect=deny;
process.on('exit',()=>{if(attempted){process.stderr.write('REAL_SOCKET_EXECUTION_REFUSED\n');process.exitCode=1;}});
