import {test} from 'node:test';
import {CASES,runCase} from './cases';
for(const mode of CASES)test('separate device transport: '+mode,async()=>{await runCase(mode);});
