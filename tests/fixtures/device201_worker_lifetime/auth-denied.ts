/** Test-only deny port. No identity/config reads or real authorization claim. */
function denied():never{throw Object.assign(new Error('CONTROLLED_AUTH_UNAVAILABLE'),{code:'CONTROLLED_AUTH_UNAVAILABLE'});}
export const checkAuthority=async(..._args:any[])=>denied();export const currentHumanAuthorityProof=(..._args:any[]):any=>denied();export const assertServiceOwner=async(..._args:any[])=>denied();
