import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, makeEvent, probeState } from './support.js';

export const badContentType: Scenario = {
  id: 'bad-content-type',
  description: 'A JSON body sent as text/plain is either refused or processed once.',

  settlement: (context) => ({ status: 'unpaid', amount: context.amount }),

  async run(context) {
    const request = build(context, makeEvent(context, 'approved'));
    // Same bytes and signature, wrong header: a parser that trusts Content-Type
    // will read an empty body and fail the signature check.
    const wrongType = {
      headers: { ...request.headers, 'content-type': 'text/plain' },
      body: request.body,
    };

    const attempt = await deliver(context, wrongType);

    if (attempt.status >= 500) {
      return failed(`the server crashed (${attempt.status}) on a wrong content type`);
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified(`answered ${attempt.status}, but the probe is not configured`);
    }
    if (outcome.kind === 'error') {
      return unverified(`answered ${attempt.status}, but the probe failed: ${outcome.message}`);
    }

    const accepted = attempt.status >= 200 && attempt.status <= 299;

    if (accepted) {
      if (outcome.state.creditCount !== 1) {
        return failed(
          `the event was accepted (${attempt.status}) but credited ${outcome.state.creditCount} time(s)`,
        );
      }
      return passed(`accepted (${attempt.status}) despite the content type, 1 credit`);
    }

    if (outcome.state.creditCount !== 0) {
      return failed(
        `the event was rejected (${attempt.status}) but credited ${outcome.state.creditCount} time(s)`,
      );
    }

    return passed(`rejected with ${attempt.status}, 0 credit`);
  },
};
