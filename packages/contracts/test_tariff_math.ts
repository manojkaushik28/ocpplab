/** Original local-test arithmetic. All monetary operands/results are decimal strings.
 * Callers must establish captured-source eligibility; this module proves arithmetic only.
 */
export const TEST_COST_REVISION='local-test-cost@1';
export const MAX_COST_DIGITS=64;
export class TariffMathError extends Error {
 constructor(public code:string,message:string){super(message);}
}
const fail=(code:string,message:string):never=>{throw new TariffMathError(code,message);};
const limit=():never=>fail('CALCULATION_LIMIT','An exact calculation exceeded the 64-digit local bound.');
export function unsignedInteger(value:string):string {
 if(typeof value!=='string')fail('INVALID_INTEGER','Use canonical nonnegative decimal integer text.');
 if(value.length>MAX_COST_DIGITS)limit();
 if(!/^(0|[1-9][0-9]*)$/.test(value))fail('INVALID_INTEGER','Use canonical nonnegative decimal integer text.');
 return value;
}
const trim=(value:string):string=>value.replace(/^0+/,'') || '0';
const digit=(text:string,index:number):number=>text.charCodeAt(index)-48;
const append=(prefix:string,next:string):string=>{if(prefix.length+next.length>MAX_COST_DIGITS)limit();return prefix+next;};
export function compareUnsigned(left:string,right:string):number {
 unsignedInteger(left);unsignedInteger(right);
 return left.length!==right.length?(left.length<right.length?-1:1):left===right?0:left<right?-1:1;
}
export function addUnsigned(left:string,right:string):string {
 unsignedInteger(left);unsignedInteger(right);
 let i=left.length-1,j=right.length-1,carry=0,result='';
 while(i>=0 || j>=0 || carry){
  const sum=(i>=0?digit(left,i--):0)+(j>=0?digit(right,j--):0)+carry;
  result=append(String(sum%10),result);carry=Math.floor(sum/10);
 }
 return result;
}
export function subtractUnsigned(left:string,right:string):string {
 if(compareUnsigned(left,right)<0)fail('NEGATIVE_RESULT','Exact nonnegative subtraction would be negative.');
 let i=left.length-1,j=right.length-1,borrow=0,result='';
 while(i>=0){let value=digit(left,i--)-(j>=0?digit(right,j--):0)-borrow;borrow=value<0?1:0;if(borrow)value+=10;result=append(String(value),result);}
 return trim(result);
}
function multiplyDigit(value:string,factor:number):string {
 if(!factor || value==='0')return '0';let carry=0,result='';
 for(let i=value.length-1;i>=0;i--){const product=digit(value,i)*factor+carry;result=append(String(product%10),result);carry=Math.floor(product/10);}
 if(carry)result=append(String(carry),result);return result;
}
export function multiplyUnsigned(left:string,right:string):string {
 unsignedInteger(left);unsignedInteger(right);if(left==='0' || right==='0')return '0';
 if(left.length+right.length-1>MAX_COST_DIGITS)limit();
 let result='0';
 for(let i=right.length-1;i>=0;i--){
  let part=multiplyDigit(left,digit(right,i));if(part==='0')continue;
  const shift=right.length-1-i;if(part.length+shift>MAX_COST_DIGITS)limit();
  part=append(part,'0'.repeat(shift));result=addUnsigned(result,part);
 }
 return result;
}
export type Division={quotient:string;remainder:string};
export function divideUnsigned(numerator:string,denominator:string):Division {
 unsignedInteger(numerator);unsignedInteger(denominator);
 if(denominator==='0')fail('DIVISION_BY_ZERO','An exact denominator must be positive.');
 let remainder='0',quotient='';
 for(let i=0;i<numerator.length;i++){
  remainder=trim(append(remainder==='0'?'':remainder,numerator.charAt(i)));
  let next=0;while(compareUnsigned(remainder,denominator)>=0){remainder=subtractUnsigned(remainder,denominator);next++;}
  quotient=append(quotient,String(next));
 }
 return {quotient:trim(quotient),remainder};
}
export type RoundedDivision=Division&{denominator:string;amountMinor:string;roundedUp:boolean;tie:boolean;rounding:'HalfUp'};
export function divideHalfUp(numerator:string,denominator:string):RoundedDivision {
 const result=divideUnsigned(numerator,denominator);
 // r >= d-r is equivalent to 2r >= d without allocating a 65-digit double.
 const comparison=compareUnsigned(result.remainder,subtractUnsigned(denominator,result.remainder));
 const roundedUp=result.remainder!=='0' && comparison>=0;
 return {...result,denominator,amountMinor:roundedUp?addUnsigned(result.quotient,'1'):result.quotient,roundedUp,tie:comparison===0,rounding:'HalfUp'};
}
type Decimal={text:string;integer:string;fraction:string};
function decimal(value:string):Decimal {
 if(typeof value!=='string')fail('INVALID_DECIMAL','Use nonnegative plain decimal text.');
 if(value.length>128)limit();
 if(!/^(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(value))fail('INVALID_DECIMAL','Use nonnegative plain decimal text without signs, grouping or exponent notation.');
 const parts=value.split('.'),integer=parts[0],fraction=(parts[1] || '').replace(/0+$/,'');
 if(integer.length+fraction.length>MAX_COST_DIGITS)limit();
 return {text:integer+(fraction?'.'+fraction:''),integer,fraction};
}
export type ScaledDecimal={text:string;scaled6:string};
export function normalizeRate(value:string):ScaledDecimal {
 const parsed=decimal(value),originalFraction=value.split('.')[1] || '';
 if(parsed.integer.length>6)fail('RATE_OUT_OF_RANGE','Use a rate integer part from 0 through 999999.');
 if(originalFraction.length>6)fail('PRECISION_UNSUPPORTED','Rates allow at most six fractional decimal digits.');
 return {text:parsed.text,scaled6:trim(append(parsed.integer,parsed.fraction.padEnd(6,'0')))};
}
export function normalizeWh(value:string):ScaledDecimal {
 const parsed=decimal(value);
 if(parsed.fraction.length>6)fail('PRECISION_UNSUPPORTED','Exact Wh quantities allow at most six nonzero fractional places.');
 const maximum=compareUnsigned(parsed.integer,'9007199254740991');
 if(maximum>0 || maximum===0 && parsed.fraction)fail('ENERGY_UNAVAILABLE','The Wh source exceeds the existing safe energy bound.');
 return {text:parsed.text,scaled6:trim(append(parsed.integer,parsed.fraction.padEnd(6,'0')))};
}
export function normalizeElapsedMs(value:string):string {
 unsignedInteger(value);if(compareUnsigned(value,'9007199254740991')>0)fail('TIME_UNAVAILABLE','The captured millisecond difference exceeds safe integer precision.');return value;
}
export function formatMinor(value:string):string {
 unsignedInteger(value);const padded=value.padStart(3,'0');return padded.slice(0,-2)+'.'+padded.slice(-2);
}
export type TestCostComponent={kind:'Energy'|'ElapsedTime'|'Flat';rate:string};
export type TestCostInput={currency:'INR'|'USD'|'EUR';components:TestCostComponent[];basisPoints:number;energyWh?:string;elapsedMs?:string};
export type TestCostLine=RoundedDivision&{kind:string;rate:string;rateScaled6:string;quantity:string;quantityUnit:string;quantityScaled6:string|null;numerator:string;amount:string};
export type TestCostTax=RoundedDivision&{mode:'Exclusive';basisPoints:number;numerator:string;amount:string};
export type TestCostBreakdown={revision:typeof TEST_COST_REVISION;currency:TestCostInput['currency'];precision:2;componentOrder:string[];components:TestCostLine[];subtotalMinor:string;subtotal:string;tax:TestCostTax;taxMinor:string;totalMinor:string;total:string};
export function calculateTestCost(input:TestCostInput):TestCostBreakdown {
 if(!input || !['INR','USD','EUR'].includes(input.currency))fail('INVALID_CURRENCY','Select the explicit local INR, USD or EUR precision-2 fixture.');
 if(!Array.isArray(input.components) || input.components.length<1 || input.components.length>3)fail('INVALID_COMPONENT','Configure one through three unique local components.');
 if(!Number.isInteger(input.basisPoints) || input.basisPoints<0 || input.basisPoints>10000)fail('INVALID_TAX','Use explicit exclusive tax from 0 through 10000 basis points.');
 const seen:string[]=[],lines:TestCostLine[]=[];let subtotalMinor='0';
 for(const component of input.components){
  if(!component || !['Energy','ElapsedTime','Flat'].includes(component.kind) || seen.includes(component.kind))fail('INVALID_COMPONENT','Each supported component may occur once.');seen.push(component.kind);
  const rate=normalizeRate(component.rate);let quantity='',quantityUnit='',quantityScaled6:string|null=null,numerator='',denominator='';
  if(component.kind==='Energy'){
   if(input.energyWh===undefined)fail('QUANTITY_REQUIRED','A qualifying exact Wh quantity is required.');
   const energy=normalizeWh(input.energyWh!);quantity=energy.text;quantityScaled6=energy.scaled6;quantityUnit='Wh';
   numerator=multiplyUnsigned(multiplyUnsigned(energy.scaled6,rate.scaled6),'100');denominator='1000000000000000';
  }else if(component.kind==='ElapsedTime'){
   if(input.elapsedMs===undefined)fail('QUANTITY_REQUIRED','A qualifying captured millisecond quantity is required.');
   quantity=normalizeElapsedMs(input.elapsedMs!);quantityUnit='ms';
   numerator=multiplyUnsigned(multiplyUnsigned(quantity,rate.scaled6),'100');denominator='3600000000000';
  }else{quantity='1';quantityUnit='session';numerator=multiplyUnsigned(rate.scaled6,'100');denominator='1000000';}
  const rounded=divideHalfUp(numerator,denominator);
  lines.push({...rounded,kind:component.kind,rate:rate.text,rateScaled6:rate.scaled6,quantity,quantityUnit,quantityScaled6,numerator,amount:formatMinor(rounded.amountMinor)});
  subtotalMinor=addUnsigned(subtotalMinor,rounded.amountMinor);
 }
 const taxNumerator=multiplyUnsigned(subtotalMinor,String(input.basisPoints)),tax=divideHalfUp(taxNumerator,'10000'),totalMinor=addUnsigned(subtotalMinor,tax.amountMinor);
 return {revision:TEST_COST_REVISION,currency:input.currency,precision:2,componentOrder:seen,components:lines,subtotalMinor,subtotal:formatMinor(subtotalMinor),
  tax:{...tax,mode:'Exclusive',basisPoints:input.basisPoints,numerator:taxNumerator,amount:formatMinor(tax.amountMinor)},taxMinor:tax.amountMinor,totalMinor,total:formatMinor(totalMinor)};
}
