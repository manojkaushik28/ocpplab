// Scatter-only original chart projection. No interpolation across evidence gaps.
export function sessionChart(points:ReadonlyArray<any>,metric:'energy'|'power'){
 const property=metric==='energy'?'deliveredEnergyWh':'powerW',unit=metric==='energy'?'Wh':'W';
 const observed=points.map(point=>({point,value:point[property],time:typeof point.capturedAt==='string'?Date.parse(point.capturedAt):NaN})).filter(row=>typeof row.value==='number' && Number.isFinite(row.value) && row.value>=0 && Number.isFinite(row.time));
 const times=observed.map(row=>row.time),first=times.length?Math.min(...times):null,last=times.length?Math.max(...times):null,maximum=Math.max(1,...observed.map(row=>row.value));
 return {unit,known:observed.length,omitted:points.length-observed.length,first,last,maximum,points:observed.map(row=>({ordinal:row.point.ordinal,value:row.value,time:row.point.capturedAt,x:first===last?360:40+(row.time-first!)/(last!-first!)*640,y:180-row.value/maximum*150}))};
}
