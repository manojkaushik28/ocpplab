// Execute the actual Perry-produced WASM through its numerical FFI, without a
// browser DOM. A controlled clock verifies completion and reduced-motion entry.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const queue = [];
const intervals = [];
let clock = 0;
let snapshot;
let initialized;
const ready = new Promise(resolve => { initialized = resolve; });
const context = {
  console, WebAssembly, TextEncoder, TextDecoder, Uint8Array, Buffer, URL, URLSearchParams,
  atob: value => Buffer.from(value, 'base64').toString('binary'),
  Date: class extends Date { static now() { return clock; } },
  setInterval: fn => { intervals.push(fn); return 1; },
  clearInterval() {},
  setTimeout, clearTimeout,
  fetch() { throw new Error('Public workflow attempted network access'); },
  WebSocket: function () { throw new Error('Public workflow attempted a WebSocket'); },
  XMLHttpRequest: function () { throw new Error('Public workflow attempted an HTTP transport'); },
  __ffiImports: {
    labInitialStage: () => 5,
    labAction: () => queue.shift() || 0,
    labRender: (stage, playing, failure) => { snapshot = [stage, playing, failure]; initialized(); }
  }
};
context.window = context;
vm.createContext(context);
const source = readFileSync('dist/assets/perry-demo.js', 'utf8');
assert.ok(!source.includes('// CSS Reset for UI'), 'Widget CSS must not override host scrolling');
vm.runInContext(source, context);
await Promise.race([ready, new Promise((_, reject) => setTimeout(() => reject(new Error('WASM initialization timed out')), 2000))]);
const tick = action => { if (action) queue.push(action); intervals.forEach(fn => fn()); };

assert.deepEqual(snapshot, [5, 0, 0], 'Reduced-motion entry must be completed and paused');
tick(4); assert.deepEqual(snapshot, [0, 0, 0]);
tick(3); assert.deepEqual(snapshot, [1, 0, 0]);
tick(1); clock += 1800; tick(); assert.deepEqual(snapshot, [2, 1, 0]);
tick(2); clock += 10000; tick(); assert.deepEqual(snapshot, [2, 0, 0], 'Pause must stop logical progress');
tick(1);
for (let i = 0; i < 8; i++) { clock += 1800; tick(); }
assert.deepEqual(snapshot, [5, 0, 0], 'Autoplay must stop at completion');
tick(3); assert.deepEqual(snapshot, [5, 0, 0], 'Step must not advance beyond completion');
tick(5); assert.deepEqual(snapshot, [5, 0, 1]);
tick(4); assert.deepEqual(snapshot, [0, 0, 0], 'Reset must clear failure and playback');
tick(1); assert.deepEqual(snapshot, [0, 1, 0]);
tick(2);
for (let i = 0; i < 6; i++) { tick(10 + i); assert.deepEqual(snapshot, [i, 0, 0], 'Direct stages must remain bounded and paused'); }
tick(5); assert.deepEqual(snapshot, [5, 0, 1]);
tick(5); assert.deepEqual(snapshot, [5, 0, 0], 'Repeated failure toggle must clear the illustrative failure');
tick(99); assert.deepEqual(snapshot, [5, 0, 0], 'Unknown action must not move the workflow');
tick(4); assert.deepEqual(snapshot, [0, 0, 0]);
console.log('Perry WASM workflow: reduced motion, pause, completion, bounds and reset passed.');
