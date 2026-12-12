import { randomInt } from 'node:crypto';

import type { IdGenerator } from '../domain/ports.js';

// Decimal digits: the FedaPay adapter casts the id to a number.
export const randomIds: IdGenerator = {
  next: () => String(randomInt(100_000_000, 999_999_999)),
};
