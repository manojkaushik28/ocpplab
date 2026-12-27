/** Test-only owned SQL double selection for ACTUAL run_termination.beginCleanup. No default database. */
let selected:((body:(client:any)=>Promise<any>)=>Promise<any>)|null=null;
export function useDatabase(value:typeof selected){selected=value;}
export async function withDatabase<T>(body:(client:any)=>Promise<T>):Promise<T>{if(!selected)throw Error('CONTROLLED_COMMON_DATABASE_MISSING');return selected(body);}
