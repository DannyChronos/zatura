import type { IdGenerator } from '../../src/domain/ports.js';

export class FakeIds implements IdGenerator {
  private counter = 700_000_000;

  next(): string {
    this.counter += 1;
    return String(this.counter);
  }
}
