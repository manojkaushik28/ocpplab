import {registerHooks} from 'node:module';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// Direct Node test execution only. Never resolve "ws" to a network transport.
const files = new Map([
  ['ws', '../device_boot_latch/memory-ws.ts'],
  ['@evlab/ocpp201-private-validator', '../../../.local/ocpp201-runtime/runtime/private-validations.js'],
  ['@evlab/ocpp201-private-build', '../../../.local/ocpp201-runtime/runtime/pinned_build.js'],
]);
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (files.has(specifier)) {
      const url = new URL(files.get(specifier), import.meta.url);
      return {url: url.href, shortCircuit: true};
    }
    if (specifier.startsWith('.') && context.parentURL?.endsWith('.ts')) {
      const url = new URL(specifier + '.ts', context.parentURL);
      if (existsSync(fileURLToPath(url))) return {url: url.href, shortCircuit: true};
    }
    return nextResolve(specifier, context);
  },
});
await import('./late-written.test.ts');
