/** Original type boundary. Private generated JS is required only at native build. */
declare module '@evlab/ocpp201-private-validator' {
 export type SafeIssue={category:'type'|'required'|'occurrence'|'format'|'property';keyword:string;path:string;pathAvailable:boolean};
 export type SafeMetadata={metadataAvailable:boolean;issues:SafeIssue[];omitted:number};
 export function validatePinnedSchema(schemaName:string,payload:unknown):boolean;
 export function validateWithIssues(schemaName:string,payload:unknown):SafeMetadata&{valid:boolean;metadataConsistent:boolean};
 export function sanitizeErrors(raw:unknown):SafeMetadata;
}
declare module '@evlab/ocpp201-private-build' {
 export const EXPECTED_MANIFEST_SHA256:string;
 export const EXPECTED_BUILD_ID:string;
 export const EXPECTED_MANIFEST_BYTES:number;
}
