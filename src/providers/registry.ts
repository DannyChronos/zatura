import type { Scenario } from '../domain/scenario.js';
import type { ProviderAdapter } from '../domain/webhook.js';

export class Registry {
  private readonly providers = new Map<string, ProviderAdapter>();
  private readonly scenariosById = new Map<string, Scenario>();

  addProvider(adapter: ProviderAdapter): void {
    if (this.providers.has(adapter.name)) {
      throw new Error(`provider "${adapter.name}" is already registered`);
    }
    this.providers.set(adapter.name, adapter);
  }

  provider(name: string): ProviderAdapter {
    const adapter = this.providers.get(name);
    if (adapter === undefined) {
      const known = this.providerNames().join(', ') || 'none';
      throw new Error(`unknown provider "${name}" (known: ${known})`);
    }
    return adapter;
  }

  providerNames(): readonly string[] {
    return [...this.providers.keys()];
  }

  addScenario(scenario: Scenario): void {
    if (this.scenariosById.has(scenario.id)) {
      throw new Error(`scenario "${scenario.id}" is already registered`);
    }
    this.scenariosById.set(scenario.id, scenario);
  }

  scenario(id: string): Scenario {
    const scenario = this.scenariosById.get(id);
    if (scenario === undefined) {
      const known =
        this.scenarios()
          .map((entry) => entry.id)
          .join(', ') || 'none';
      throw new Error(`unknown scenario "${id}" (known: ${known})`);
    }
    return scenario;
  }

  scenarios(): readonly Scenario[] {
    return [...this.scenariosById.values()];
  }
}
