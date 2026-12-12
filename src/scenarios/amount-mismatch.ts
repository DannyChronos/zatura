import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, makeEvent, probeState } from './support.js';

const SHORTFALL = 1000;

export const amountMismatch: Scenario = {
  id: 'amount-mismatch',
  description: 'A correctly signed event with a lower amount credits nothing.',

  async run(context) {
    const short = Math.max(1, context.amount - SHORTFALL);

    const attempt = await deliver(
      context,
      build(context, makeEvent(context, 'approved', { amount: short })),
    );

    if (attempt.status >= 500) {
      return failed(`the server crashed on a lower amount (${attempt.status})`);
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified(
        `delivered with amount ${short} instead of ${context.amount}, but the probe is not configured`,
      );
    }
    if (outcome.kind === 'error') {
      return unverified(`delivered with amount ${short}, but the probe failed: ${outcome.message}`);
    }
    if (outcome.state.creditCount !== 0) {
      return failed(
        `order was credited ${outcome.state.creditCount} time(s) for ${short} instead of ${context.amount}`,
      );
    }
    if (outcome.state.status === 'paid') {
      return failed('order is marked paid despite the lower amount');
    }

    return passed(`lower amount ${short} refused, 0 credit`);
  },
};
