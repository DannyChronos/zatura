import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliverMany, makeEvent, probeState } from './support.js';

export const concurrentDuplicate: Scenario = {
  id: 'concurrent-duplicate',
  description: 'The same event delivered N times in parallel credits the order once.',

  async run(context) {
    // One event, one signature: every delivery is byte-for-byte identical.
    const request = build(context, makeEvent(context, 'approved'));
    const attempts = await deliverMany(context, request, context.concurrency);

    const serverErrors = attempts.filter((attempt) => attempt.status >= 500);
    if (serverErrors.length > 0) {
      return failed(
        `${serverErrors.length} of ${attempts.length} parallel deliveries returned 5xx`,
      );
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified(
        `${attempts.length} parallel deliveries, but the probe is not configured`,
      );
    }
    if (outcome.kind === 'error') {
      return unverified(
        `${attempts.length} parallel deliveries, but the probe failed: ${outcome.message}`,
      );
    }
    if (outcome.state.creditCount !== 1) {
      return failed(
        `expected exactly 1 credit after ${attempts.length} parallel deliveries, got ${outcome.state.creditCount}`,
      );
    }

    return passed(`${attempts.length} parallel deliveries, 1 credit`);
  },
};