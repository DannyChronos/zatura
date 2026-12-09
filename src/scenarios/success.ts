import { createPaymentEvent } from '../domain/event.js';
import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';

export const success: Scenario = {
  id: 'success',
  description: 'An approved payment is accepted and credits the order exactly once.',

  async run(context) {
    const event = createPaymentEvent({
      id: context.ids.next(),
      reference: context.reference,
      status: 'approved',
      amount: context.amount,
      currency: 'XOF',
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

    if (context.probe === null) {
      return unverified('webhook accepted (2xx), but no probe is configured');
    }

    const outcome = await context.probe.read(context.reference).then(
      (state) => ({ kind: 'state' as const, state }),
      (error: unknown) => ({ kind: 'error' as const, error }),
    );

    if (outcome.kind === 'error') {
      const message =
        outcome.error instanceof Error ? outcome.error.message : String(outcome.error);
      return unverified(`webhook accepted (2xx), but the probe failed: ${message}`);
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