import { failed, passed, unverified } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { prepareOrder } from '../domain/setup.js';
import { build, deliver, makeEvent, probeState } from './support.js';

export const concurrentMultiOrders: Scenario = {
  id: 'concurrent-multi-orders',
  description: 'Distinct orders delivered in parallel never contaminate each other.',

  async run(context) {
    const orders = Array.from({ length: context.concurrency }, (_, index) => {
      const reference = `${context.reference}_${index + 1}`;
      const event = makeEvent(context, 'approved', { reference });
      return { reference, request: build(context, event) };
    });

    for (const order of orders) {
      const setupError = await prepareOrder(context, order.reference);
      if (setupError !== null) {
        return unverified(`order setup failed for ${order.reference}: ${setupError}`);
      }
    }

    const attempts = await Promise.all(orders.map((order) => deliver(context, order.request)));
    const serverErrors = attempts.filter((attempt) => attempt.status >= 500);
    if (serverErrors.length > 0) {
      return failed(`${serverErrors.length} of ${attempts.length} parallel orders returned 5xx`);
    }

    if (context.probe === null) {
      return unverified(`${orders.length} parallel orders, but the probe is not configured`);
    }

    for (const order of orders) {
      const outcome = await probeState(context, order.reference);
      if (outcome.kind !== 'state') {
        const detail = outcome.kind === 'error' ? outcome.message : 'no probe';
        return unverified(`could not read ${order.reference}: ${detail}`);
      }
      const state = outcome.state;

      if (state.creditCount !== 1) {
        return failed(
          `${order.reference} got ${state.creditCount} credit(s) instead of 1: orders contaminated each other`,
        );
      }
      if (state.status !== 'paid') {
        return failed(`${order.reference} is "${state.status}" instead of "paid"`);
      }
    }

    return passed(`${orders.length} orders in parallel, 1 credit each`);
  },
};
