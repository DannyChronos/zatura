import { failed, passed, skipped, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, is2xx, makeEvent, probeState } from './support.js';

export const outOfOrder: Scenario = {
  id: 'out-of-order',
  description: 'An older decline arriving after the approval leaves the order paid.',

  async run(context) {
    if (!context.adapter.statuses.includes('declined')) {
      return skipped(`${context.adapter.name} does not notify declined payments`);
    }

    const id = context.ids.next();
    const now = context.clock.now();

    const approved = await deliver(
      context,
      build(context, makeEvent(context, 'approved', { id, occurredAt: now })),
    );
    if (!is2xx(approved.status)) {
      return failed(`expected a 2xx status for the approval, got ${approved.status}`);
    }

    // Same transaction, older timestamp, opposite status.
    const olderDecline = await deliver(
      context,
      build(
        context,
        makeEvent(context, 'declined', {
          id,
          occurredAt: new Date(now.getTime() - 60_000),
        }),
      ),
    );
    // An older event may be ignored (2xx) or refused (4xx), but it must never
    // crash the server (5xx) nor redirect it (3xx): both hide a real problem.
    const acceptable =
      (olderDecline.status >= 200 && olderDecline.status <= 299) ||
      (olderDecline.status >= 400 && olderDecline.status <= 499);

    if (!acceptable) {
      return failed(
        `expected 2xx or 4xx for the older decline, got ${olderDecline.status}`,
      );
    }

    const outcome = await probeState(context);
    if (outcome.kind === 'absent') {
      return unverified('both events delivered, but the probe is not configured');
    }
    if (outcome.kind === 'error') {
      return unverified(`both events delivered, but the probe failed: ${outcome.message}`);
    }
    if (outcome.state.status !== 'paid') {
      return failed(`an older decline un-paid the order (status "${outcome.state.status}")`);
    }
    if (outcome.state.creditCount !== 1) {
      return failed(`expected exactly 1 credit, got ${outcome.state.creditCount}`);
    }

    return passed('approval survived the late older decline');
  },
};