import { Command } from 'commander';

import { runSuite } from '../application/run-suite.js';
import type { ScenarioContext } from '../domain/scenario.js';
import { ConfigError, loadSettings } from '../infrastructure/config.js';
import { createHttpProbe } from '../infrastructure/http-probe.js';
import { createHttpSetup } from '../infrastructure/http-setup.js';
import { assertReachable } from '../infrastructure/reachability.js';
import { formatConsole } from '../reporters/console.js';
import { formatJson } from '../reporters/json.js';
import type { Deps } from './assemble.js';
import { assemble } from './assemble.js';

export interface TestOptions {
  readonly amount: number;
  readonly allowRemote: boolean;
  readonly json: boolean;
  readonly configPath?: string;
  readonly provider?: string;
  readonly target?: string;
  readonly currency?: string;
  readonly timeoutMs?: number;
  readonly lateDelayMs?: number;
  readonly probeWaitMs?: number;
  readonly env?: NodeJS.ProcessEnv;
  readonly concurrency?: number;
}

export async function runTest(options: TestOptions, deps: Deps = assemble()): Promise<number> {
  try {
    const settings = loadSettings({
      ...(options.configPath === undefined ? {} : { configPath: options.configPath }),
      ...(options.provider === undefined ? {} : { provider: options.provider }),
      ...(options.target === undefined ? {} : { target: options.target }),
      ...(options.currency === undefined ? {} : { currency: options.currency }),
      ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
      ...(options.lateDelayMs === undefined ? {} : { lateDelayMs: options.lateDelayMs }),
      ...(options.probeWaitMs === undefined ? {} : { probeWaitMs: options.probeWaitMs }),
      ...(options.concurrency === undefined ? {} : { concurrency: options.concurrency }),
      ...(options.env === undefined ? {} : { env: options.env }),
      allowRemote: options.allowRemote,
    });

    await assertReachable(settings.target, settings.timeoutMs);

    const probe =
      settings.probe === null ? null : createHttpProbe(settings.probe, settings.timeoutMs);

    if (settings.probe !== null) {
      await assertReachable(
        settings.probe.replaceAll('{reference}', 'preflight'),
        settings.timeoutMs,
      );
    }

    const setup =
      settings.setup === null ? null : createHttpSetup(settings.setup, settings.timeoutMs);

    if (settings.setup !== null) {
      await assertReachable(settings.setup, settings.timeoutMs);
    }

    const adapter = deps.registry.provider(settings.provider);

    if (!adapter.currencies.includes(settings.currency)) {
      throw new ConfigError(
        `provider ${adapter.name} does not support ${settings.currency}; supported: ${adapter.currencies.join(', ')}`,
      );
    }

    const scenarios = deps.registry.scenarios();

    const report = await runSuite(scenarios, (scenario): ScenarioContext => ({
      reference: `zatura_${scenario.id}_${deps.ids.next()}`,
      amount: options.amount,
      secret: settings.secret,
      target: settings.target,
      currency: settings.currency,
      timeoutMs: settings.timeoutMs,
      lateDelayMs: settings.lateDelayMs,
      concurrency: settings.concurrency,
      adapter,
      sender: deps.sender,
      clock: deps.clock,
      ids: deps.ids,
      probe,
      probeWaitMs: settings.probeWaitMs,
      probePollMs: settings.probePollMs,
      setup,
    }));

    const input = { provider: settings.provider, target: settings.target, report };
    deps.log(options.json ? formatJson(input) : formatConsole(input));

    if (report.verdict === 'passed') return 0;
    if (report.verdict === 'failed') return 1;
    return 2;
  } catch (error) {
    if (error instanceof ConfigError) {
      deps.logError(error.message);
      return 2;
    }
    const message = error instanceof Error ? error.message : String(error);
    deps.logError(`test failed to start: ${message}`);
    return 2;
  }
}

export function createTestCommand(deps: Deps): Command {
  return new Command('test')
    .description('Run every scenario against the configured target')
    .option('--amount <number>', 'order amount in FCFA', Number, 5000)
    .option('--config <path>', 'path to zatura.config.json')
    .option('--target <url>', 'webhook URL, overrides the config file')
    .option('--provider <name>', 'provider to use, overrides the config file')
    .option('--currency <iso>', 'ISO 4217 currency code, overrides the config')
    .option('--timeout <ms>', 'per-request timeout in milliseconds', Number)
    .option('--late-delay <ms>', 'delay used by the late scenario', Number)
    .option('--probe-wait <ms>', 'how long to poll the probe for a credit to land', Number)
    .option('--allow-remote', 'allow a non-localhost target', false)
    .option('--json', 'machine-readable report', false)
    .option('--concurrency <n>', 'parallel deliveries per concurrent scenario', Number)
    .action(async (flags) => {
      process.exitCode = await runTest(
        {
          amount: flags.amount,
          allowRemote: flags.allowRemote,
          json: flags.json,
          ...(flags.config === undefined ? {} : { configPath: flags.config }),
          ...(flags.provider === undefined ? {} : { provider: flags.provider }),
          ...(flags.target === undefined ? {} : { target: flags.target }),
          ...(flags.currency === undefined ? {} : { currency: flags.currency }),
          ...(flags.timeout === undefined ? {} : { timeoutMs: flags.timeout }),
          ...(flags.lateDelay === undefined ? {} : { lateDelayMs: flags.lateDelay }),
          ...(flags.probeWait === undefined ? {} : { probeWaitMs: flags.probeWait }),
          ...(flags.concurrency === undefined ? {} : { concurrency: flags.concurrency }),
        },
        deps,
      );
    });
}
