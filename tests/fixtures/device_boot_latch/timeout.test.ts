import assert from 'node:assert/strict';
import {test} from 'node:test';
import {AsyncDeviceRuntime} from '../../../apps/api/device201/runtime';
import {originalStartDiagnostic} from '../../../apps/api/device201/original-start-diagnostics';
import {LiveClock} from '../../../apps/api/device201/runtime-primitives';
import {hash, sealRows} from '../../../apps/api/device201/source/policy';
import {DeviceFault, freeze} from '../../../apps/api/device201/types';
import {OCPP201_LOCAL_LIMITS} from '../../../packages/contracts/ocpp201_runtime';
import {CONTEXT, Fixture} from '../device201_source/fixture';

const deadline = 3000;
const fence = 'fence-1';

for (const scenario of [
  {edge: 'capture', elapsed: deadline, latch: 'MESSAGE_TIMEOUT'},
  {edge: 'frame proof', elapsed: deadline, latch: 'TIMEOUT'},
  {edge: 'capture', elapsed: deadline - 1, latch: 'CONTROL_STOP'},
  {edge: 'frame proof', elapsed: deadline - 1, latch: 'CONTROL_STOP'},
]) {
  test(`BootNotification: ${scenario.edge} at ${scenario.elapsed} ms`, async t => {
    assert.equal(OCPP201_LOCAL_LIMITS.messageTimeoutMs, deadline);
    t.mock.timers.enable({apis: ['setTimeout']});
    const fixture = new Fixture();
    const {repository, store} = fixture;
    const {rows} = repository;
    rows.execution = null;
    rows.runtime = null;
    let now = 0;
    const clock = new class extends LiveClock {
      monotonicNowMs() { return now; }
      wallNowMs() { return this.logicalNowMs(); }
    }(rows.startedAt!);
    repository.beforeBody = () => { rows.now = clock.logicalNowIso(); };
    const advance = () => {
      assert.equal(now, 0);
      now = scenario.elapsed;
      t.mock.timers.tick(now);
    };

    const observe = store.observe.bind(store);
    store.observe = async input => {
      const receipt = await observe(input);
      if (scenario.edge === 'capture' && input.role === 'Station' && input.direction === 'Inbound') {
        advance();
      }
      return receipt;
    };
    const frames: string[] = [];
    const requireFrame = store.requireFrame.bind(store);
    store.requireFrame = async (ref, match) => {
      const proof = await requireFrame(ref, match);
      frames.push(match.direction);
      if (scenario.edge === 'frame proof' && match.direction === 'Inbound') advance();
      return proof;
    };

    const validator = (rows.payload as any).validator;
    const validation = {
      provenance: {original: validator},
      recheck() {},
      validateAction({action}: {action: string}) {
        assert.equal(action, 'BootNotification');
        return {valid: true};
      },
    };
    const identity = freeze({
      identities: {
        wireToken: () => ({type: 'Local', idToken: 'controlled-token'}),
        nextMessageId: () => 'controlled-boot',
      },
      source: {kind: 'PrivateIdentityBinding', id: 'binding', fingerprint: hash('binding'),
        classification: repository.classification},
    });
    const unused = () => { throw new Error('Unexpected post-boot operation'); };
    let ticket: any;
    let authorityChecks = 0;
    const ports = {
      clock, source: store,
      execution: {
        async claimFirstExecution() {
          await repository.beginFirstExecution(CONTEXT, fence, fixture.guard);
          const source = sealRows(rows, CONTEXT, fence);
          ticket = freeze({
            context: CONTEXT, executionFence: fence, sourceFingerprint: hash(source),
            classification: repository.classification, runtimeRevision: 1,
            initialWireEpoch: 0, initialControlOrdinal: 0, source, validator: source.validator,
            baseFixture: source.sourceFixture, identityAliases: source.identityAliases,
            modelMetadata: source.chargingStation, runDeadlineMonotonicMs: 300000,
          });
          return ticket;
        },
        async markBlocked(owner: unknown, code: string) {
          assert.equal(owner, ticket);
          await repository.markSourceFailed(CONTEXT, fence, code);
        },
      },
      identity: {
        async bind(owner: unknown) { assert.equal(owner, ticket); return identity; },
        async assertBound(owner: unknown, binding: unknown) {
          assert.equal(owner, ticket);
          assert.equal(binding, identity);
        },
      },
      boundCurrent: {
        async assertCurrent(owner: unknown, binding: unknown, subject: {stage: string}) {
          assert.equal(owner, ticket);
          assert.equal(binding, identity);
          assert.equal(hash(sealRows(rows, CONTEXT, fence)), ticket.sourceFingerprint);
          authorityChecks++;
          // Stop the in-budget control before the next RPC can allocate.
          if (now && subject.stage === 'BeforeCall') throw new DeviceFault('CONTROL_STOP');
        },
      },
      effects: {reserve: unused}, cleanup: {begin: unused}, authority: {assert: unused},
      diagnostics: {record: unused}, commands: {reserve: unused},
      steps: {claim: unused, enter: unused}, stepAuthority: {assert: unused, assertRequests: unused},
    };
    const runtime = new AsyncDeviceRuntime(ports as any, validation as any);
    try {
      await assert.rejects(runtime.start(), (error: unknown) => {
        assert.ok(error instanceof DeviceFault);
        const control = scenario.latch === 'CONTROL_STOP';
        assert.equal(error.code, control ? 'CONTROL_STOP' : 'TIMEOUT');
        assert.equal(error.written, scenario.latch === 'MESSAGE_TIMEOUT');
        const marker = originalStartDiagnostic('OriginalSupervisorStartup', error);
        assert.equal(marker.phase, control ? 'RuntimeInitialStatus' : 'RuntimeBoot');
        if (!control) assert.equal(marker.fault, 'RuntimeMessageTimeout');
        return true;
      });
      assert.equal(now, scenario.elapsed);
      assert.ok(authorityChecks > 0);
      assert.equal(rows.sourceFaultCode, scenario.latch);
      assert.equal(rows.sourceFaultFence, fence);
      assert.equal(repository.faultWrites, 1);
      assert.equal(repository.wire.size, 1);
      assert.equal([...repository.records.values()].filter(row => row.kind === 'DeviceFrame').length, 4);
      assert.deepEqual(frames, scenario.latch === 'MESSAGE_TIMEOUT' ? ['Outbound'] : ['Outbound', 'Inbound']);
      assert.equal(runtime.ownedConnection(ticket).status.state, 'Blocked');
      assert.equal((runtime as any).replyGuards.pendingCount, 0);
    } finally {
      await (runtime as any).pair?.close();
    }
  });
}
