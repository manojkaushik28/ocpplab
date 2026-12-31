/** Native numeric-helper leaf only; actual authority use is denied. */
export type Scope={principal:string;workspaceId:string;environmentId:string;role:'Administrator'|'Operator'|'Viewer';acr?:string;authority?:string};
export async function verifyScope(..._args:unknown[]):Promise<Scope>{throw Error('NATIVE_LEAF_AUTHORITY_UNAVAILABLE');}
