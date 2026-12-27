import {privateProcess,PrivateProcessError} from '../apps/cli/private_process';
async function main(){
 const results:{name:string;passed:boolean}[]=[];
 const value=await privateProcess('/bin/cat',[],'owned-native-pipe-data',{timeoutMs:3000,maxBytes:1024});results.push({name:'private-stdin-roundtrip',passed:value.exitCode===0&&value.stdout==='owned-native-pipe-data'});
 const unicode='₹éx'.repeat(5000);const decoded=await privateProcess('/bin/cat',[],unicode,{timeoutMs:3000,maxBytes:65536});results.push({name:'utf8-stream-roundtrip',passed:decoded.exitCode===0&&decoded.stdout===unicode});
 const failed=await privateProcess('/usr/bin/false',[],'',{timeoutMs:3000,maxBytes:1024});results.push({name:'nonzero-exit-preserved',passed:failed.exitCode!==0&&failed.stdout===''});
 for(const fixture of [{name:'missing-executable',path:'/evlab-owned-no-such-executable',args:[],input:'',code:'PRIVATE_PROCESS_UNAVAILABLE',timeoutMs:3000,maxBytes:1024},{name:'bounded-timeout',path:'/bin/sleep',args:['5'],input:'',code:'PRIVATE_PROCESS_TIMEOUT',timeoutMs:100,maxBytes:1024},{name:'bounded-output',path:'/usr/bin/head',args:['-c','4096','/dev/zero'],input:'',code:'PRIVATE_PROCESS_LIMIT',timeoutMs:3000,maxBytes:128}]){
  let passed=false;try{await privateProcess(fixture.path,fixture.args,fixture.input,{timeoutMs:fixture.timeoutMs,maxBytes:fixture.maxBytes});}catch(error){passed=error instanceof PrivateProcessError&&error.code===fixture.code&&!error.message.includes('owned-native-pipe-data');}
  results.push({name:fixture.name,passed});
 }
 const passed=results.every(r=>r.passed);console.log(JSON.stringify({passed,results,ownerKeychainAccessed:false}));if(!passed)process.exitCode=1;
}
main().catch(()=>{console.log(JSON.stringify({passed:false,reason:'native-probe-failed',ownerKeychainAccessed:false}));process.exitCode=1;});
