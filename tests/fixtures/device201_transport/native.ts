import {runCase} from './cases';
if(process.env.LAB_MODE!=='local'||process.env.DEVICE_TRANSPORT_QUALIFICATION!=='1')throw new Error('Explicit local qualification required.');
runCase(process.argv[2]).then(result=>console.log(JSON.stringify(result))).catch(e=>{console.error(e instanceof Error?e.message:'Transport qualification failed');process.exitCode=1;});
