import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, makeEvent, probeState } from './support.js';

export const retryAfterError: Scenario = {
  id: 'retry-after-5xx',
  description: 'A delivery retried after an error keeps the credit, without doubling it.',

  async run(context) {
    // Identical bytes and signature: this is the provider retrying, not a new event.
    const request = build(context, makeEvent(context, 'approved'));

    const first = await deliver(context, request);
    const retry = await deliver(context, request);

    if (retry.status >= 500) {
      return failed(`the retry answered ${retry.status}: the server keeps failing`);
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified('delivery retried, but the probe is not configured');
    }
    if (outcome.kind === 'error') {
      return unverified(`delivery retried, but the probe failed: ${outcome.message}`);
    }
    if (outcome.state.creditCount !== 1) {
      return failed(
        `expected exactly 1 credit after a retry (first ${first.status}), got ${outcome.state.creditCount}`,
      );
    }

    return passed(`first ${first.status}, retry ${retry.status}, 1 credit`);
  },
};
