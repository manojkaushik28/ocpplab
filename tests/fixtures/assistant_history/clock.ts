let wall=1000,mono=1000;
export const performance=Object.freeze({now:()=>mono});
export const wallNow=()=>wall;
export function clocks(w:number,m:number){wall=w;mono=m;}
