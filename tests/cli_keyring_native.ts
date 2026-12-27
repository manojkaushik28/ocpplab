import {osKeyring,KeyringError,type StoredCredential} from '../apps/cli/keyring';
async function main(){
 const path=process.env.EVLAB_KEYCHAIN_PATH||'';
 if(!path.startsWith(process.cwd()+'/.local/qualification/dev037-keyring-'))throw new Error('Owned test keychain required.');
 const context={apiOrigin:'http://127.0.0.1:49123',workspaceId:'owned-keyring',environmentId:'local'},other={...context,environmentId:'other'};
 const first=osKeyring(context,{path,timeoutMs:1000}),second=osKeyring(other,{path,timeoutMs:1000});
 const value:StoredCredential={version:1,clientId:'evlab-native-cli',...context,principal:'00000000-0000-4000-8000-000000000001',credentialId:'00000000-0000-4000-8000-000000000002',expiresAt:new Date(Date.now()+60000).toISOString(),token:'evlab_'+'a'.repeat(64)};
 const results:{name:string;passed:boolean}[]=[];
 results.push({name:'empty-entry',passed:await first.read()===null});
 await first.write(value);const found=await first.read();results.push({name:'actual-os-store-roundtrip',passed:found?.token===value.token&&found?.credentialId===value.credentialId});
 let duplicate=false;try{await first.write({...value,token:'evlab_'+'c'.repeat(64)});}catch(error){duplicate=error instanceof KeyringError;}results.push({name:'existing-entry-never-overwritten',passed:duplicate&&(await first.read())?.token===value.token});
 results.push({name:'context-isolation',passed:await second.read()===null});
 await second.write({...value,...other,token:'evlab_'+'b'.repeat(64)});
 let denied=false;try{await first.write({...value,workspaceId:'foreign'});}catch(error){denied=error instanceof KeyringError&&error.code==='KEYRING_INVALID';}results.push({name:'misbound-entry-refused',passed:denied});
 await first.remove();results.push({name:'selected-logout-only',passed:await first.read()===null&&(await second.read())?.token==='evlab_'+'b'.repeat(64)});
 await second.remove();const passed=results.every(r=>r.passed);console.log(JSON.stringify({passed,results,ownerKeychainAccessed:false}));if(!passed)process.exitCode=1;
}
main().catch(()=>{console.log(JSON.stringify({passed:false,reason:'owned-keyring-probe-failed',ownerKeychainAccessed:false}));process.exitCode=1;});
