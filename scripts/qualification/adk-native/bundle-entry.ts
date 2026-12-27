// Offline compatibility probe of the official SDK, bundled without minification.
// @ts-ignore: generated JavaScript fixture.
import {offlineRun} from './.local/bridge-bundle.mjs';
offlineRun().then((result:string)=>console.log(result)).catch((error:Error)=>{console.error(error);process.exitCode=1;});
