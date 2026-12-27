// Original offline coordinate-grid projection. Clusters represent display cells,
// not geographic distance, physical connectivity or a complete global fleet.
export type LocatedSite={id:string;name:string;latitude:number;longitude:number};
export type SiteCluster={key:string;x:number;y:number;sites:LocatedSite[]};
export function siteClusters(rows:ReadonlyArray<any>):SiteCluster[]{
 const cells=new Map<string,{key:string;x:number;y:number;sites:LocatedSite[]}>(),seen=new Set<string>();
 for(const row of rows){
  if(typeof row.id!=='string' || seen.has(row.id) || !Number.isFinite(row.latitude) || !Number.isFinite(row.longitude) || row.latitude < -90 || row.latitude>90 || row.longitude < -180 || row.longitude>180)continue;
  seen.add(row.id);const x=Math.min(712,Math.max(8,(row.longitude+180)*2)),y=Math.min(312,Math.max(8,(90-row.latitude)*320/180)),key='grid_'+Math.floor(x/24)+'_'+Math.floor(y/24);let cell=cells.get(key);
  if(!cell){cell={key,x:0,y:0,sites:[]};cells.set(key,cell);}cell.x+=x;cell.y+=y;cell.sites.push({id:row.id,name:String(row.name || row.id),latitude:row.latitude,longitude:row.longitude});
 }
 return [...cells.values()].map(cell=>({...cell,x:cell.x/cell.sites.length,y:cell.y/cell.sites.length})).sort((a,b)=>a.y-b.y || a.x-b.x);
}
