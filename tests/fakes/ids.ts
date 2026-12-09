import type { IdGenerator } from '../../src/domain/ports.js';

export class FakeIds implements IdGenerator {
  private counter = 0;

  next(): string {
    this.counter += 1;
    return `evt_${this.counter}`;
  }
}