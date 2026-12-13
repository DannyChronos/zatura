import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, is4xx, makeEvent, probeState } from './support.js';

export const badSignature: Scenario = {
  id: 'bad-signature',
  description: 'A well-formed body with a forged signature is rejected.',

  settlement: (context) => ({ status: 'unpaid', amount: context.amount }),

  async run(context) {
    const request = build(context, makeEvent(context, 'approved'));

    // Same body, current timestamp, signature that matches nothing.
    const forged = {
      headers: {
        ...request.headers,
        [context.adapter.signatureHeader]:
          `t=${Math.floor(context.clock.now().getTime() / 1000)},s=${'0'.repeat(64)}`,
      },
      body: request.body,
    };

    const attempt = await deliver(context, forged);

    if (!is4xx(attempt.status)) {
      return failed(`expected a 4xx status for a forged signature, got ${attempt.status}`);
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
        `forged signature was rejected but ${outcome.state.creditCount} credit(s) applied`,
      );
    }

    return passed(`rejected with ${attempt.status}, 0 credit`);
  },
};
