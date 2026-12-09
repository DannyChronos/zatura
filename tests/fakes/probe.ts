import type { ProbeState, StateProbe } from '../../src/domain/ports.js';

export class FakeProbe implements StateProbe {
  readonly reads: string[] = [];
  private readonly states = new Map<string, ProbeState>();

  constructor(initial: Record<string, ProbeState> = {}) {
    for (const [reference, state] of Object.entries(initial)) {
      this.states.set(reference, state);
    }
  }

  async read(reference: string): Promise<ProbeState> {
    this.reads.push(reference);
    const state = this.states.get(reference);
    if (state === undefined) {
      throw new Error(`FakeProbe : aucun état pour "${reference}"`);
    }
    return state;
  }

  set(reference: string, state: ProbeState): void {
    this.states.set(reference, state);
  }
}