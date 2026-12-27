/** Internal retained-row boundary; entry limits apply to its body, never its envelope. */
import {createHash} from 'node:crypto';
import {freeze} from '../types';
import {canonical,closed,digest} from './policy';
import {SourceFault,type StoredRow} from './types';
const fields=['kind','id','epoch','fingerprint','payload','semantics','byteLength'];
function metadata(row:StoredRow):void{
 closed(row,fields);
 if(typeof row.kind!=='string'||!/^[A-Za-z]{1,40}$/.test(row.kind)||typeof row.id!=='string'||!/^[A-Za-z0-9_.:-]{1,128}$/.test(row.id)||row.epoch!==null&&(!Number.isSafeInteger(row.epoch)||row.epoch<1||row.epoch>999999)||!digest(row.fingerprint)||!['Intent','Observation','PrivateBinding'].includes(row.semantics)||!Number.isSafeInteger(row.byteLength)||row.byteLength<1||row.byteLength>65536)throw new SourceFault('ORIGINAL_SOURCE_METADATA_INVALID');
}
function body(row:StoredRow):string{
 metadata(row);if(row.payload===null||row.payload===undefined)throw new SourceFault('ORIGINAL_PAYLOAD_MISSING');
 const text=canonical(row.payload);if(Buffer.byteLength(text)!==row.byteLength||createHash('sha256').update(text).digest('hex')!==row.fingerprint)throw new SourceFault('ORIGINAL_PAYLOAD_CORRUPT');return text;
}
/** Actual non-null retained body only; never rebuild a missing body from metadata. */
export function copyStoredRow(row:StoredRow):StoredRow{
 const text=body(row);return freeze({kind:row.kind,id:row.id,epoch:row.epoch,fingerprint:row.fingerprint,semantics:row.semantics,byteLength:row.byteLength,payload:JSON.parse(text)});
}
/** Both metadata and the canonical bodies compare exactly, with separate bounds. */
export function sameStoredRow(left:StoredRow,right:StoredRow):boolean{
 const a=body(left),b=body(right);return left.kind===right.kind&&left.id===right.id&&left.epoch===right.epoch&&left.fingerprint===right.fingerprint&&left.semantics===right.semantics&&left.byteLength===right.byteLength&&a===b;
}
