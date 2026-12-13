import { failed, passed, skipped, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, is2xx, makeEvent, probeState } from './support.js';

export const declined: Scenario = {
  id: 'declined',
  description: 'A declined payment is acknowledged and credits nothing.',

  settlement: (context) => ({ status: 'declined', amount: context.amount }),

  async run(context) {
    if (!context.adapter.statuses.includes('declined')) {
      return skipped(`${context.adapter.name} does not notify declined payments`);
    }

    const attempt = await deliver(context, build(context, makeEvent(context, 'declined')));

    if (!is2xx(attempt.status)) {
      return failed(`expected a 2xx status, got ${attempt.status}`);
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified('webhook accepted (2xx), but the probe is not configured');
    }
    if (outcome.kind === 'error') {
      return unverified(`webhook accepted (2xx), but the probe failed: ${outcome.message}`);
    }
    if (outcome.state.creditCount !== 0) {
      return failed(`expected 0 credits, got ${outcome.state.creditCount}`);
    }
    if (outcome.state.status === 'paid') {
      return failed('a declined payment must not mark the order as paid');
    }

    return passed(`2xx in ${attempt.durationMs} ms, order left unpaid`);
  },
};
