// Native Perry host of the official JavaScript SDK probe, not a Node service.
// @ts-ignore: the fixture intentionally tests a plain-JavaScript boundary.
import {offlineRun} from './bridge.mjs';
offlineRun().then((result:string)=>console.log(result)).catch((error:Error)=>{
 console.error('ADK bridge qualification failed:',error.name,error.message);
 process.exitCode=1;
});
