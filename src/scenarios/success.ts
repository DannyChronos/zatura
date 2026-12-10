import { createPaymentEvent } from '../domain/event.js';
import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { probeState } from './support.js';

export const success: Scenario = {
  id: 'success',
  description: 'An approved payment is accepted and credits the order exactly once.',

  async run(context) {
    const event = createPaymentEvent({
      id: context.ids.next(),
      reference: context.reference,
      status: 'approved',
      amount: context.amount,
      currency: context.currency,
      occurredAt: context.clock.now(),
    });

    const request = context.adapter.build(event, context.secret, context.clock.now());
    const response = await context.sender.send(
      context.target,
      request,
      context.timeoutMs,
    );

    if (response.status < 200 || response.status > 299) {
      return failed(`expected a 2xx status, got ${response.status}`);
    }

    const outcome = await probeState(context);

    if (outcome.kind === 'absent') {
      return unverified('webhook accepted (2xx), but the probe is not configured');
    }
    if (outcome.kind === 'error') {
      return unverified(`webhook accepted (2xx), but the probe failed: ${outcome.message}`);
    }

    if (outcome.state.status !== 'paid') {
      return failed(`expected order status "paid", got "${outcome.state.status}"`);
    }
    if (outcome.state.creditCount !== 1) {
      return failed(`expected exactly 1 credit, got ${outcome.state.creditCount}`);
    }

    return passed(`2xx in ${response.durationMs} ms, order paid, 1 credit`);
  },
};