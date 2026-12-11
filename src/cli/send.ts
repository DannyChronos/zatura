import { Command } from 'commander';

import { createPaymentEvent } from '../domain/event.js';
import { ConfigError, loadSettings } from '../infrastructure/config.js';
import type { Deps } from './assemble.js';
import { assemble } from './assemble.js';

export interface SendOptions {
  readonly event: string;
  readonly amount: number;
  readonly reference: string;
  readonly configPath?: string;
  readonly provider?: string;
  readonly target?: string;
  readonly currency?: string;
  readonly timeoutMs?: number;
  readonly allowRemote: boolean;
  readonly json: boolean;
  readonly env?: NodeJS.ProcessEnv;
}

export async function runSend(
  options: SendOptions,
  deps: Deps = assemble(),
): Promise<number> {
  try {
    const settings = loadSettings({
      ...(options.configPath === undefined ? {} : { configPath: options.configPath }),
      ...(options.provider === undefined ? {} : { provider: options.provider }),
      ...(options.target === undefined ? {} : { target: options.target }),
      ...(options.currency === undefined ? {} : { currency: options.currency }),
      ...(options.timeoutMs === undefined ? {} : { timeoutMs: options.timeoutMs }),
      allowRemote: options.allowRemote,
      ...(options.env === undefined ? {} : { env: options.env }),
    });

    const adapter = deps.registry.provider(settings.provider);

    if (!adapter.currencies.includes(settings.currency)) {
      throw new ConfigError(
        `provider ${adapter.name} does not support ${settings.currency}; supported: ${adapter.currencies.join(', ')}`,
      );
    }

    const status = adapter.events[options.event];
    if (status === undefined) {
      deps.logError(
        `unknown event "${options.event}" for ${adapter.name}; known: ${Object.keys(adapter.events).join(', ')}`,
      );
      return 2;
    }

    const event = createPaymentEvent({
      id: deps.ids.next(),
      reference: options.reference,
      status,
      amount: options.amount,
      currency: settings.currency,
      occurredAt: deps.clock.now(),
    });

    const request = adapter.build(event, settings.secret, deps.clock.now());
    const result = await deps.sender.send(
      settings.target,
      request,
      settings.timeoutMs,
    );

    if (options.json) {
      deps.log(
        JSON.stringify({
          event: options.event,
          target: settings.target,
          status: result.status,
          durationMs: result.durationMs,
        }),
      );
    } else {
      deps.log(
        `POST ${settings.target} -> ${result.status} (${result.durationMs} ms)`,
      );
    }

    return result.status >= 200 && result.status <= 299 ? 0 : 1;
  } catch (error) {
    if (error instanceof ConfigError) {
      deps.logError(error.message);
      return 2;
    }
    const message = error instanceof Error ? error.message : String(error);
    deps.logError(`request failed: ${message}`);
    return 2;
  }
}

export function createSendCommand(deps: Deps): Command {
  return new Command('send')
    .description('Send one signed webhook to the configured target')
    .argument('<event>', 'provider event name, e.g. transaction.approved')
    .option('--amount <number>', 'amount in FCFA', Number, 5000)
    .option('--reference <value>', 'order reference', 'order_zatura')
    .option('--config <path>', 'path to zatura.config.json')
    .option('--target <url>', 'webhook URL, overrides the config file')
    .option('--provider <name>', 'provider to use, overrides the config file')
    .option('--currency <iso>', 'ISO 4217 currency code, overrides the config')
    .option('--timeout <ms>', 'request timeout in milliseconds', Number)
    .option('--allow-remote', 'allow a non-localhost target', false)
    .option('--json', 'machine-readable output', false)
    .action(async (eventName: string, flags) => {
      process.exitCode = await runSend(
        {
          event: eventName,
          amount: flags.amount,
          reference: flags.reference,
          allowRemote: flags.allowRemote,
          json: flags.json,
          ...(flags.config === undefined ? {} : { configPath: flags.config }),
          ...(flags.provider === undefined ? {} : { provider: flags.provider }),
          ...(flags.target === undefined ? {} : { target: flags.target }),
          ...(flags.currency === undefined ? {} : { currency: flags.currency }),
          ...(flags.timeout === undefined ? {} : { timeoutMs: flags.timeout }),
        },
        deps,
      );
    });
}