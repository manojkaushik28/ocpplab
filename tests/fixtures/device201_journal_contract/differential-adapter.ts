/** Test-only exact original-v-shared differential; original71 bodies unchanged. */
import assert from 'node:assert/strict';
import {projectDeviceJournalPayload as original} from './baseline-payload';
import {projectDeviceJournalPayload as shared} from '../../../packages/contracts/ocpp201_device_journal_payload';
export function projectDeviceJournalPayload(action:unknown,type:unknown,input:unknown){const old=original(action,type,input),next=shared(action,type,input);assert.deepEqual(next,old);return next;}
