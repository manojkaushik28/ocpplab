// Original bounded decimal normalization for synthetic aggregate registers.
// Keep decimal unit shifts separate from binary floating multiplication.
export const ENERGY_REVISION='local-energy-register@1';
export class EnergyFault extends Error{
 constructor(public code:'PropertyConstraintViolation'|'NotSupported',message:string){super(message);}
}
const invalid=():never=>{throw new EnergyFault('PropertyConstraintViolation','Use a finite, nonnegative energy register within safe numeric precision.');};
function decimalText(value:string,shift=0):string{
 if(value.length>512)invalid();
 const m=/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d{1,3}))?$/.exec(value);if(!m)invalid();
 const whole=m![2] || '',fraction=m![3] ?? m![4] ?? '',exponent=Number(m![5] || 0);
 if(Math.abs(exponent)>308)invalid();
 const digits=whole+fraction,point=whole.length+exponent+shift;
 const expanded=point<=0?'0.'+'0'.repeat(-point)+digits:point>=digits.length?digits+'0'.repeat(point-digits.length):digits.slice(0,point)+'.'+digits.slice(point);
 const parts=expanded.split('.'),integer=parts[0].replace(/^0+/,'') || '0',tail=(parts[1] || '').replace(/0+$/,'');
 const text=integer+(tail?'.'+tail:'');if(m![1]==='-' && text!=='0')invalid();return text;
}
export function energyRegister(value:unknown,unit='Wh'):{wh:number;text:string}{
 if(typeof value!=='string' || value.length<1 || value.length>128)invalid();
 if(!['Wh','kWh'].includes(unit))throw new EnergyFault('NotSupported','This local aggregate register accepts Wh or kWh.');
 const text=decimalText(value as string,unit==='kWh'?3:0),wh=Number(text);
 if(!Number.isFinite(wh) || wh>Number.MAX_SAFE_INTEGER || decimalText(String(wh))!==text)invalid();
 return {wh,text};
}
export function wholeRegister(value:unknown):number{
 if(typeof value!=='number' || !Number.isSafeInteger(value) || value<0)invalid();return value as number;
}
export function aggregateEnergy(sample:any):number|null{
 if(!sample || typeof sample!=='object')invalid();
 if((sample.measurand ?? 'Energy.Active.Import.Register')!=='Energy.Active.Import.Register' || sample.phase!==undefined)return null;
 if(sample.format!==undefined && sample.format!=='Raw')throw new EnergyFault('NotSupported','Signed aggregate energy is outside the local raw-register profile.');
 return energyRegister(sample.value,sample.unit ?? 'Wh').wh;
}
export function deliveredWh(base:number,register:number):number|null{
 if(!Number.isFinite(base) || !Number.isFinite(register) || base<0 || register<base)return null;
 try{
  const [ai,af='']=decimalText(String(register)).split('.'),[bi,bf='']=decimalText(String(base)).split('.');
  const precision=Math.max(af.length,bf.length),a=ai+af.padEnd(precision,'0'),b=(bi+bf.padEnd(precision,'0')).padStart(a.length,'0');
  if(b.length>a.length)return null;
  let result='',borrow=0;
  for(let i=a.length-1;i>=0;i--){let digit=Number(a[i])-Number(b[i])-borrow;borrow=digit<0?1:0;if(borrow)digit+=10;result=String(digit)+result;}
  if(borrow)return null;
  result=result.padStart(precision+1,'0');
  const text=decimalText(precision?result.slice(0,-precision)+'.'+result.slice(-precision):result),value=Number(text);
  return Number.isFinite(value) && decimalText(String(value))===text?value:null;
 }catch(error){if(!(error instanceof EnergyFault))throw error;return null;}
}
