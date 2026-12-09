import { Command } from 'commander';

import type { Deps } from './assemble.js';

export function runList(deps: Deps): number {
  deps.log('Providers');
  for (const name of deps.registry.providerNames()) {
    const adapter = deps.registry.provider(name);
    deps.log(`  ${name}`);
    for (const event of Object.keys(adapter.events)) {
      deps.log(`    ${event}`);
    }
  }

  deps.log('Scenarios');
  for (const scenario of deps.registry.scenarios()) {
    deps.log(`  ${scenario.id.padEnd(12)} ${scenario.description}`);
  }

  return 0;
}

export function createListCommand(deps: Deps): Command {
  return new Command('list')
    .description('List providers, events and scenarios')
    .action(() => {
      process.exitCode = runList(deps);
    });
}