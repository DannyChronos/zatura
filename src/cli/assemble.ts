import type { Clock, HttpSender, IdGenerator } from '../domain/ports.js';
import { systemClock } from '../infrastructure/clock.js';
import { httpSender } from '../infrastructure/http-sender.js';
import { randomIds } from '../infrastructure/ids.js';
import { fedapay } from '../providers/fedapay/adapter.js';
import { Registry } from '../providers/registry.js';
import { success } from '../scenarios/success.js';
import { amountMismatch } from '../scenarios/amount-mismatch.js';
import { badSignature } from '../scenarios/bad-signature.js';
import { declined } from '../scenarios/declined.js';
import { duplicate } from '../scenarios/duplicate.js';
import { late } from '../scenarios/late.js';
import { outOfOrder } from '../scenarios/out-of-order.js';
import { staleSignature } from '../scenarios/stale-signature.js';
import { paystack } from '../providers/paystack/adapter.js';
import { concurrentDuplicate } from '../scenarios/concurrent-duplicate.js';
import { concurrentApproveDecline } from '../scenarios/concurrent-approve-decline.js';
import { concurrentMultiOrders } from '../scenarios/concurrent-multi-orders.js';
import { retryAfterError } from '../scenarios/retry-after-5xx.js';
import { malformedBody } from '../scenarios/malformed-body.js';
import { badContentType } from '../scenarios/bad-content-type.js';
import { oversizedBody } from '../scenarios/oversized-body.js';

export interface Deps {
  readonly registry: Registry;
  readonly sender: HttpSender;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly log: (line: string) => void;
  readonly logError: (line: string) => void;
}

export function assemble(): Deps {
  const registry = new Registry();
  registry.addProvider(fedapay);
  registry.addProvider(paystack);
  registry.addScenario(success);
    // Order matters: `success` first gives the clearest first failure.
  registry.addScenario(declined);
  registry.addScenario(duplicate);
  registry.addScenario(concurrentDuplicate);
  registry.addScenario(concurrentApproveDecline);
  registry.addScenario(concurrentMultiOrders);
  registry.addScenario(retryAfterError);
  registry.addScenario(malformedBody);
  registry.addScenario(badContentType);
  registry.addScenario(oversizedBody);
  registry.addScenario(badSignature);
  registry.addScenario(staleSignature);
  registry.addScenario(late);
  registry.addScenario(outOfOrder);
  registry.addScenario(amountMismatch);

  return {
    registry,
    sender: httpSender,
    clock: systemClock,
    ids: randomIds,
    log: (line) => console.log(line),
    logError: (line) => console.error(line),
  };
}