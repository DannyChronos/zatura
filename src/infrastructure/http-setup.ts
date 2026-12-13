import type { OrderSetup, PreparedOrder } from '../domain/ports.js';

/**
 * POSTs `{ reference, amount, currency }` to the application so it can create
 * the order a scenario is about to pay. Any non-2xx answer is an error.
 */
export function createHttpSetup(url: string, timeoutMs: number): OrderSetup {
  return {
    async prepare(order: PreparedOrder): Promise<void> {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(order),
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });
      await response.body?.cancel();

      if (!response.ok) {
        throw new Error(`setup answered ${response.status} for "${order.reference}"`);
      }
    },
  };
}
