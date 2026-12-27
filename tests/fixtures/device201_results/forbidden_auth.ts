/** Deny-only component-test port. No registry, token, config or positive authority proof. */
function unavailable():never{throw Object.assign(new Error('Component live authority is unavailable.'),{code:'UNQUALIFIED_COMPONENT_AUTHORITY'});}
export async function checkAuthority():Promise<never>{return unavailable();}
export async function assertServiceOwner():Promise<never>{return unavailable();}
export function currentHumanAuthorityProof():null{return null;}
