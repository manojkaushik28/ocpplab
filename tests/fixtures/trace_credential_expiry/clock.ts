/** Controlled clock substitution only in the closed test bundle. */
let mono=1000;
export const performance=Object.freeze({now:()=>mono});
export function setMono(value:number):void{mono=value;}
