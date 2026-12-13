import { failed, passed, skipped, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, is4xx, makeEvent, probeState } from './support.js';

const ONE_HOUR_MS = 3_600_000;

export const staleSignature: Scenario = {
  id: 'stale-signature',
  description: 'A validly signed event dated one hour ago is rejected.',

  settlement: (context) => ({ status: 'unpaid', amount: context.amount }),

  async run(context) {
    // The provider signs the body without a timestamp: a one-hour-old event is
    // still valid, so this scenario cannot be tested at all.
    if (!context.adapter.signerIncludesTimestamp) {
      return skipped(`${context.adapter.name} signs the body without a timestamp`);
    }

    const signedAt = new Date(context.clock.now().getTime() - ONE_HOUR_MS);
    // Body is authentic: only the timestamp is old.
    const request = build(context, makeEvent(context, 'approved'), signedAt);

    const attempt = await deliver(context, request);

    if (!is4xx(attempt.status)) {
      return failed(`expected a 4xx status for a one-hour-old signature, got ${attempt.status}`);
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified(`rejected (${attempt.status}), but the probe is not configured`);
    }
    if (outcome.kind === 'error') {
      return unverified(`rejected (${attempt.status}), but the probe failed: ${outcome.message}`);
    }
    if (outcome.state.creditCount !== 0) {
      return failed(
        `stale signature was rejected but ${outcome.state.creditCount} credit(s) applied`,
      );
    }

    return passed(`rejected with ${attempt.status}, 0 credit`);
  },
};
