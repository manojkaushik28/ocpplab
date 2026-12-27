/** Controlled opaque registry only; scope tests never call these functions. */
export async function checkAuthority(){throw Error('REGISTRY_NOT_IN_SCOPE_TEST');}
export async function assertServiceOwner(){throw Error('REGISTRY_NOT_IN_SCOPE_TEST');}
export function currentHumanAuthorityProof(){throw Error('REGISTRY_NOT_IN_SCOPE_TEST');}
