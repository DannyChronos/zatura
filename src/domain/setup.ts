import type { Settlement } from './ports.js';
import type { ScenarioContext } from './scenario.js';

/**
 * Asks the application to create the order a scenario is about to pay.
 * Returns an error message, or null when the order is ready (or when no
 * setup is configured).
 */
export async function prepareOrder(
  context: ScenarioContext,
  reference: string,
  settlement?: Settlement,
): Promise<string | null> {
  if (context.setup === null) return null;

  try {
    await context.setup.prepare({
      reference,
      amount: context.amount,
      currency: context.currency,
      settlement: settlement ?? { status: 'paid', amount: context.amount },
    });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
