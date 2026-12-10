import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, is2xx, makeEvent, probeState } from './support.js';

export const late: Scenario = {
  id: 'late',
  description: 'An approved payment delivered after the cancel delay is never lost.',

  async run(context) {
    await context.clock.sleep(context.lateDelayMs);

    const attempt = await deliver(
      context,
      build(context, makeEvent(context, 'approved')),
    );

    if (!is2xx(attempt.status)) {
      return failed(`expected a 2xx status after ${context.lateDelayMs} ms, got ${attempt.status}`);
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified('payment accepted after the delay, but the probe is not configured');
    }
    if (outcome.kind === 'error') {
      return unverified(`payment accepted after the delay, but the probe failed: ${outcome.message}`);
    }
    if (outcome.state.creditCount !== 1) {
      return failed(`late payment was lost: ${outcome.state.creditCount} credit(s)`);
    }
    if (outcome.state.status !== 'paid') {
      return failed(`expected order status "paid", got "${outcome.state.status}"`);
    }

    return passed(`paid after ${context.lateDelayMs} ms, 1 credit`);
  },
};