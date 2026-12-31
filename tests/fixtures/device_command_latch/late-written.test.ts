import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ControlledDeviceRuntime, ControlledRuntimeFixture} from '../device201_runtime/fixture';
import {LIMITS, DeviceFault} from '../../../apps/api/device201/types';
import {OCPP201_LOCAL_LIMITS} from '../../../packages/contracts/ocpp201_runtime';

for (const condition of ['before deadline', 'at deadline', 'proof failure', 'case expiry']) {
  const elapsed = condition === 'before deadline' ? 2999 : 3000;
  test(`planned GetVariables: outbound boundary ${condition}`, async t => {
    t.mock.timers.enable({apis: ['setTimeout']});
    assert.equal(LIMITS.rpcMs, 3000);
    assert.equal(OCPP201_LOCAL_LIMITS.messageTimeoutMs, 3000);
    const fixture = new ControlledRuntimeFixture();
    const {repository, source} = fixture;
    let now = 0;
    fixture.clock.monotonicNowMs = () => now;
    fixture.clock.wallNowMs = () => fixture.clock.logicalNowMs();
    const runtime = new ControlledDeviceRuntime(fixture);
    const request = fixture.admitCommand({kind: 'ReadSettings', items: [{setting: 'IndicatorEnabled'}]});
    const proof = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const received = Promise.withResolvers<void>();
    const allowReply = Promise.withResolvers<void>();
    const requireWrittenControl = source.requireWrittenControl.bind(source);
    source.requireWrittenControl = async (...args) => {
      const result = await requireWrittenControl(...args);
      proof.resolve();
      await release.promise;
      if (condition === 'proof failure') throw new DeviceFault('ORIGINAL_CAPTURE_UNAVAILABLE');
      return result;
    };
    const recordReplyPlan = source.recordReplyPlan.bind(source);
    source.recordReplyPlan = async (...args) => {
      const result = await recordReplyPlan(...args);
      received.resolve();
      await allowReply.promise;
      return result;
    };
    const append = source.append.bind(source);
    source.append = async (...args) => {
      const result = await append(...args);
      retainedOrder.push(args[0]);

      if (args[0] === 'ControlWritten') allowReply.resolve();
      return result;
    };
    const entry = (kind: string) => [...repository.records.values()].find(row => row.kind === kind);
    let checkpoints = 0;
    const retainedOrder: string[] = [];
    let outcome: any;
    (fixture.ports as any).commandCaseBoundary = {
      beforeCommand: async () => {},
      afterCommand: async (ticket: any, ref: any, result: any) => {
        const current = runtime.ownedCommandCase(ticket, ref);
        current.assertLive();
        outcome = result;
        const written = entry('ControlWritten');
        const uncertainty = entry('ControlUncertain')?.payload as any;
        // Same consistency check as the original command-case writer. This is
        // a volatile test port, not a retained checkpoint or a SQL transaction.
        if (uncertainty && uncertainty.written !== !!written) {
          throw new DeviceFault('CASE_ORIGINAL_CONTROL_UNCERTAINTY_MISSING');
        }
        checkpoints++;
      },
    };
    try {
      await runtime.start();
      const running = runtime.executePlannedCommand(request);
      const settled = running.then(value => ({value}), error => ({error}));
      await Promise.race([Promise.all([proof.promise, received.promise]), settled.then(() => assert.fail('Proof not reached'))]);
      assert.equal(entry('ControlWritten'), undefined);
      now = elapsed;
      t.mock.timers.tick(elapsed);
      if (elapsed === 3000) {
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(entry('ControlUncertain'), undefined);
        assert.equal(entry('ControlWritten'), undefined);
      }
      if (condition === 'case expiry') {
        now = 30000;
        t.mock.timers.tick(27000);
      } else {
        release.resolve();
      }
      const result = await settled;
      if (condition === 'case expiry' || condition === 'proof failure') {
        assert.equal('error' in result && result.error.code, 'CONTROL_WRITE_PROOF_UNCONFIRMED');
        assert.equal(entry('ControlUncertain'), undefined);
        assert.equal(entry('ControlResponse'), undefined);
        assert.equal(checkpoints, 0);
        release.resolve();
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(entry('ControlWritten'), undefined);
        return;
      }
      assert.ok(entry('ControlWritten'));
      assert.ok(Object.isFrozen(outcome));
      if (elapsed === 3000) {
        assert.equal('value' in result && result.value.transport, 'TimedOut');
        assert.deepEqual(entry('ControlUncertain')?.payload, {code: 'TIMEOUT', written: true, wireReported: true});
        assert.equal(outcome.transport, 'TimedOut');
        assert.ok(retainedOrder.indexOf('ControlWritten') < retainedOrder.indexOf('ControlUncertain'));
        assert.equal(outcome.source, null);
        assert.equal(entry('ControlResponse'), undefined);
        assert.equal(checkpoints, 1);
      } else {
        assert.equal('value' in result && result.value.transport, 'ReplyReceived');
        assert.equal(entry('ControlUncertain'), undefined);
        assert.ok(entry('ControlResponse'));
        assert.equal(checkpoints, 1);
      }
    } finally {
      release.resolve();
      allowReply.resolve();
      await new Promise(resolve => setImmediate(resolve));
      await runtime.close();
    }
  });
}
