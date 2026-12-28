/** Separate last-server-read observation, never a device actor or grant. */
export type DeviceJournalCapability=Readonly<{
 format:'local-device201-journal-capability@1';operation:'deviceResults201.journal';
 workspaceId:string;environmentId:string;evaluatedAt:string;
 availability:'Available'|'Unavailable';
 reasonCode:null|'EXACT_JOURNAL_ACCESS_UNAVAILABLE'|'DEVICE_JOURNAL_SOURCE_UNAVAILABLE';
}>;
export const DEVICE_JOURNAL_CAPABILITY_SCHEMA={type:'object',additionalProperties:false,
 required:['format','operation','workspaceId','environmentId','evaluatedAt','availability','reasonCode'],properties:{
 format:{const:'local-device201-journal-capability@1'},operation:{const:'deviceResults201.journal'},
 workspaceId:{type:'string',minLength:1,maxLength:64},environmentId:{type:'string',minLength:1,maxLength:64},
 evaluatedAt:{type:'string',format:'date-time'},availability:{enum:['Available','Unavailable']},
 reasonCode:{enum:[null,'EXACT_JOURNAL_ACCESS_UNAVAILABLE','DEVICE_JOURNAL_SOURCE_UNAVAILABLE']}}} as const;
