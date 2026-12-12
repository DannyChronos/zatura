import { failed, passed, skipped, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, makeEvent, probeState } from './support.js';

const ROUNDS = 3;

export const concurrentApproveDecline: Scenario = {
  id: 'concurrent-approve-decline',
  description: 'Approval and decline racing on the same transaction never double-credit.',

  async run(context) {
    if (!context.adapter.statuses.includes('declined')) {
      return skipped(`${context.adapter.name} does not notify declined payments`);
    }

    // Same transaction, opposite statuses, delivered at the same moment.
    const id = context.ids.next();
    const approved = build(context, makeEvent(context, 'approved', { id }));
    const declined = build(context, makeEvent(context, 'declined', { id }));

    for (let round = 1; round <= ROUNDS; round += 1) {
      const [approval, decline] = await Promise.all([
        deliver(context, approved),
        deliver(context, declined),
      ]);

      if (approval.status >= 500 || decline.status >= 500) {
        return failed(
          `round ${round}: the server answered 5xx (${approval.status}/${decline.status})`,
        );
      }
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified(`${ROUNDS} rounds of approve/decline, but the probe is not configured`);
    }
    if (outcome.kind === 'error') {
      return unverified(
        `${ROUNDS} rounds of approve/decline, but the probe failed: ${outcome.message}`,
      );
    }
    if (outcome.state.creditCount > 1) {
      return failed(`expected at most 1 credit, got ${outcome.state.creditCount}`);
    }
    if (outcome.state.creditCount === 0 && outcome.state.status === 'paid') {
      return failed('the order is marked paid but nothing was credited');
    }

    return passed(
      `${ROUNDS} rounds, ${outcome.state.creditCount} credit, status "${outcome.state.status}"`,
    );
  },
};
