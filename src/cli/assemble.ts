import type { Clock, HttpSender, IdGenerator } from '../domain/ports.js';
import { systemClock } from '../infrastructure/clock.js';
import { httpSender } from '../infrastructure/http-sender.js';
import { randomIds } from '../infrastructure/ids.js';
import { fedapay } from '../providers/fedapay/adapter.js';
import { Registry } from '../providers/registry.js';
import { success } from '../scenarios/success.js';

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
  registry.addScenario(success);

  return {
    registry,
    sender: httpSender,
    clock: systemClock,
    ids: randomIds,
    log: (line) => console.log(line),
    logError: (line) => console.error(line),
  };
}