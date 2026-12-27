// Uses the production Perry/pg data boundary against a disposable cluster only.
import {withDatabase} from './store';
import {resolve,sep} from 'node:path';
const port=Number(process.env.LAB_DB_PORT);
if(process.env.LAB_MODE!=='local'||!Number.isInteger(port)||port<1024||port>65535||port===55439||
   process.env.LAB_DB_NAME!=='ev_charging_lab_test'||!process.env.LAB_QUALIFICATION_DATA_DIR)
 throw new Error('Explicit disposable persistence qualification configuration required.');
if(!resolve(process.env.LAB_QUALIFICATION_DATA_DIR).startsWith(resolve('.local/qualification')+sep))
 throw new Error('A project-owned qualification data directory is required.');
const mode=process.env.LAB_PERSISTENCE_CASE || 'transactions';
const payload={message:"fixture'); DROP TABLE evlab.workspaces; --",nested:{ok:true},values:[1,null,'fixture']};
async function verify():Promise<any>{
 return withDatabase(async client=>{
  const directory=(await client.query('SHOW data_directory')).rows[0].data_directory;
  if(directory!==process.env.LAB_QUALIFICATION_DATA_DIR)throw new Error('Unexpected database directory; no fixture writes allowed.');
  if(mode==='idle-failure'){
   console.log(JSON.stringify({idleReady:true}));
   await new Promise(resolve=>setTimeout(resolve,1200));
   let rejected=false;
   try{await client.query('SELECT 1');}catch{rejected=true;}
   if(!rejected)throw new Error('Expected disposable database interruption was not observed.');
   return {passed:true,idleConnectionLossSurvived:true,nextQueryRejected:true};
  }
  if(mode==='transactions'){
   await client.query(`CREATE TABLE evlab.qual_native_records(id text PRIMARY KEY,body jsonb NOT NULL,
    big_value bigint NOT NULL,amount numeric NOT NULL,observed_at timestamptz NOT NULL,bytes bytea NOT NULL)`);
   await client.query('BEGIN');
   await client.query('INSERT INTO evlab.qual_native_records VALUES($1,$2::jsonb,$3::bigint,$4::numeric,$5::timestamptz,$6)',
    ['committed',JSON.stringify(payload),'9007199254740993','123456.78901234567890123456789','2026-12-24T00:00:00.123Z',Buffer.from('native-fixture','utf8')]);
   await client.query('COMMIT');
   await client.query('BEGIN');
   await client.query("INSERT INTO evlab.qual_native_records SELECT 'rolled-back',body,big_value,amount,observed_at,bytes FROM evlab.qual_native_records WHERE id='committed'");
   await client.query('ROLLBACK');
   let conflict='';
   await client.query('BEGIN');
   try{
    await client.query("INSERT INTO evlab.qual_native_records SELECT 'failed-transaction',body,big_value,amount,observed_at,bytes FROM evlab.qual_native_records WHERE id='committed'");
    await client.query("INSERT INTO evlab.qual_native_records SELECT * FROM evlab.qual_native_records WHERE id='committed'");
   }catch(error){conflict=String((error as {code?:string}).code || '');}
   await client.query('ROLLBACK');
   if(conflict!=='23505')throw new Error('Expected uniqueness violation was not preserved.');
  }
  const rows=(await client.query(`SELECT id,body,big_value,amount,
   to_char(observed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS observed,
   encode(bytes,'hex') AS bytes FROM evlab.qual_native_records ORDER BY id`)).rows;
  if(rows.length!==1||rows[0].id!=='committed'||Object.keys(rows[0].body).length!==3||
   rows[0].body.message!==payload.message||rows[0].body.nested.ok!==true||JSON.stringify(rows[0].body.values)!==JSON.stringify(payload.values)||
   rows[0].big_value!=='9007199254740993'||rows[0].amount!=='123456.78901234567890123456789'||
   rows[0].observed!=='2026-12-24T00:00:00.123Z'||rows[0].bytes!==Buffer.from('native-fixture').toString('hex'))
   throw new Error('Native parameter binding, exact values or transaction rollback did not match.');
  return {passed:true,mode,rows:rows.length,parameterCanaryPreserved:true,exactBigintAndNumeric:true,
   timestampAndBytes:true,connection:(await client.query('SHOW statement_timeout')).rows[0].statement_timeout};
 });
}
verify().then(result=>console.log(JSON.stringify(result))).catch(()=>{console.error('Native persistence qualification failed.');process.exitCode=1;});
