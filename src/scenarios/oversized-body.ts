import { failed, passed } from '../domain/result.js';
import type { Scenario } from '../domain/scenario.js';
import { build, deliver, makeEvent } from './support.js';

const PADDING = 200_000;

export const oversizedBody: Scenario = {
  id: 'oversized-body',
  description: 'A 200 KB payload is refused or accepted, but never crashes the server.',

  async run(context) {
    // A long reference is the only event field the adapters render verbatim,
    // so it is what grows the signed body.
    const reference = `${context.reference}_${'x'.repeat(PADDING)}`;
    const event = makeEvent(context, 'approved', { reference });
    const attempt = await deliver(context, build(context, event));

    if (attempt.status >= 500) {
      return failed(
        `the server crashed (${attempt.status}) on a ${PADDING} byte payload`,
      );
    }

    // No probe here: a body limit may reject the request before it is parsed,
    // and a giant reference would not survive a URL. Crash resistance is the
    // only property this scenario can assert without state.
    return passed(`answered ${attempt.status} to a ${PADDING} byte payload, no crash`);
  },
};
