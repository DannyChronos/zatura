import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, is2xx, makeEvent, probeState } from './support.js';

export const duplicate: Scenario = {
  id: 'duplicate',
  description: 'The same event delivered three times credits the order once.',

  async run(context) {
    // One event, one signature: a true duplicate, byte for byte.
    const request = build(context, makeEvent(context, 'approved'));

    const [first, second] = await Promise.all([
      deliver(context, request),
      deliver(context, request),
    ]);
    const third = await deliver(context, request);

    for (const attempt of [first, second, third]) {
      if (!is2xx(attempt.status)) {
        return failed(`expected a 2xx status for every delivery, got ${attempt.status}`);
      }
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified('webhooks accepted (3x 2xx), but the probe is not configured');
    }
    if (outcome.kind === 'error') {
      return unverified(`webhooks accepted (3x 2xx), but the probe failed: ${outcome.message}`);
    }
    if (outcome.state.creditCount !== 1) {
      return failed(
        `expected exactly 1 credit after 3 deliveries, got ${outcome.state.creditCount}`,
      );
    }

    return passed('3 deliveries, 1 credit');
  },
};
