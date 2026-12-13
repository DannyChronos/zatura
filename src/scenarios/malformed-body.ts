import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, makeEvent, probeState } from './support.js';

export const malformedBody: Scenario = {
  id: 'malformed-body',
  description: 'A truncated JSON body is rejected without crashing the server.',

  settlement: (context) => ({ status: 'unpaid', amount: context.amount }),

  async run(context) {
    const request = build(context, makeEvent(context, 'approved'));
    // The signature cannot match any more: this is deliberately unparseable.
    const truncated = { headers: request.headers, body: request.body.slice(0, 40) };

    const attempt = await deliver(context, truncated);

    if (attempt.status >= 500) {
      return failed(`the server crashed (${attempt.status}) instead of rejecting a truncated body`);
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified(`answered ${attempt.status}, but the probe is not configured`);
    }
    if (outcome.kind === 'error') {
      return unverified(`answered ${attempt.status}, but the probe failed: ${outcome.message}`);
    }
    if (outcome.state.creditCount !== 0) {
      return failed(`a truncated body was credited ${outcome.state.creditCount} time(s)`);
    }

    return passed(`answered ${attempt.status}, 0 credit`);
  },
};
