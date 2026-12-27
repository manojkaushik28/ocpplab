/** Qualification only. No configuration read and no successful identity/permission answer. */
function denied():never{throw Object.assign(new Error('Unqualified authentication fixture.'),{code:'UNQUALIFIED_SHARED_RUNNER_AUTH'});}
export async function checkAuthority(..._args:unknown[]):Promise<never>{return denied();}
export async function assertServiceOwner(..._args:unknown[]):Promise<never>{return denied();}
export function currentHumanAuthorityProof(..._args:unknown[]):null{return null;}
