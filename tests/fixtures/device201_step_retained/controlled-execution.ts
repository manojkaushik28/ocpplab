/** Test adapter ONLY: the writer's actual SQL/proof reader runs over explicit controlled transactions. */
export let activePort:any=null;
export function setActivePort(port:any){activePort=port;}
export class PgExecutionTransactions{constructor(_database:any,_catalog:any){}active(...args:any[]){if(!activePort)throw Error('CONTROLLED_EXECUTION_REQUIRED');return activePort(...args);}}
