import { describe, expect, it } from 'vitest';

import { Registry } from '../../../src/providers/registry.js';
import { FakeAdapter } from '../../fakes/adapter.js';

const scenario = {
  id: 'success',
  description: 'approved payment',
  run: async () => ({ verdict: 'passed' as const, reason: 'ok' }),
};

describe('Registry', () => {
  it('stores and returns a provider by name', () => {
    const registry = new Registry();
    const adapter = new FakeAdapter();

    registry.addProvider(adapter);

    expect(registry.provider('fake')).toBe(adapter);
    expect(registry.providerNames()).toEqual(['fake']);
  });

  it('rejects an unknown provider', () => {
    expect(() => new Registry().provider('fedapay')).toThrow(/unknown provider/);
  });

  it('rejects a duplicate provider', () => {
    const registry = new Registry();
    registry.addProvider(new FakeAdapter());

    expect(() => registry.addProvider(new FakeAdapter())).toThrow(/already registered/);
  });

  it('stores and returns a scenario by id', () => {
    const registry = new Registry();

    registry.addScenario(scenario);

    expect(registry.scenario('success').description).toBe('approved payment');
    expect(registry.scenarios()).toHaveLength(1);
  });

  it('rejects an unknown scenario', () => {
    expect(() => new Registry().scenario('nope')).toThrow(/unknown scenario/);
  });
});
