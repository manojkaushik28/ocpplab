import {readFileSync} from 'node:fs';
import {addUnsigned,subtractUnsigned,compareUnsigned,multiplyUnsigned,divideUnsigned,divideHalfUp,normalizeRate,normalizeWh,normalizeElapsedMs,formatMinor,calculateTestCost} from '../../packages/contracts/test_tariff_math';
const values=JSON.parse(readFileSync(process.argv[2],'utf8'));
const results=[];
for(const item of values){
 try{
  let result:any;
  if(item.op==='add')result=addUnsigned(item.a,item.b);
  else if(item.op==='subtract')result=subtractUnsigned(item.a,item.b);
  else if(item.op==='compare')result=compareUnsigned(item.a,item.b);
  else if(item.op==='multiply')result=multiplyUnsigned(item.a,item.b);
  else if(item.op==='divide')result=divideUnsigned(item.a,item.b);
  else if(item.op==='round')result=divideHalfUp(item.a,item.b);
  else if(item.op==='rate')result=normalizeRate(item.value);
  else if(item.op==='wh')result=normalizeWh(item.value);
  else if(item.op==='time')result=normalizeElapsedMs(item.value);
  else if(item.op==='format')result=formatMinor(item.value);
  else if(item.op==='cost')result=calculateTestCost(item.input);
  else throw new Error('Unknown owned arithmetic operation.');
  results.push({id:item.id,ok:true,result});
 }catch(error:any){results.push({id:item.id,ok:false,code:error.code || 'UNEXPECTED_ERROR',message:error.message || 'Owned arithmetic error.'});}
}
console.log(JSON.stringify(results));
