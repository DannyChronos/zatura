import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { assemble } from '../../src/cli/assemble.js';
import { runTest } from '../../src/cli/test.js';
import { fedapay } from '../../src/providers/fedapay/adapter.js';
import { Registry } from '../../src/providers/registry.js';
import { success } from '../../src/scenarios/success.js';

/**
 * A server shaped like a queue-backed application: it only knows orders that
 * were prepared first, and it credits 250 ms after answering the webhook.
 */
async function startQueuedServer(): Promise<{ base: string; close: () => Promise<void> }> {
  const orders = new Map<string, { status: string; creditCount: number }>();
  const credited = new Set<string>();

  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      const url = req.url ?? '';

      if (req.method === 'POST' && url === '/prepare') {
        const { reference } = JSON.parse(body) as { reference: string };
        orders.set(reference, { status: 'pending', creditCount: 0 });
        res.writeHead(201).end();
        return;
      }

      if (req.method === 'GET' && url.startsWith('/orders/')) {
        const order = orders.get(decodeURIComponent(url.slice('/orders/'.length)));
        if (order === undefined) {
          res.writeHead(404).end();
          return;
        }
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(order));
        return;
      }

      if (req.method === 'POST' && url === '/webhook') {
        const event = JSON.parse(body) as {
          entity: { id: number; merchant_reference: string; status: string };
        };
        const order = orders.get(event.entity.merchant_reference);
        if (order !== undefined && event.entity.status === 'approved') {
          const key = String(event.entity.id);
          if (!credited.has(key)) {
            credited.add(key);
            setTimeout(() => {
              order.status = 'paid';
              order.creditCount += 1;
            }, 250);
          }
        }
        res.writeHead(200).end();
        return;
      }

      res.writeHead(404).end();
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as AddressInfo).port;

  return {
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const closers: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

async function runSuccessScenario(probeWaitMs: number, withSetup: boolean) {
  const server = await startQueuedServer();
  closers.push(server.close);

  const lines: string[] = [];
  const deps = {
    ...assemble(),
    log: (line: string) => lines.push(line),
    logError: () => {},
  };
  // Keep the run focused: this test is about waiting and setup, not the 15 scenarios.
  const registry = new Registry();
  registry.addProvider(fedapay);
  registry.addScenario(success);

  await runTest(
    {
      amount: 5000,
      allowRemote: false,
      json: true,
      target: `${server.base}/webhook`,
      probeWaitMs,
      env: {
        ZATURA_SECRET: 'wh_test',
        ZATURA_PROBE: `${server.base}/orders/{reference}`,
        ...(withSetup ? { ZATURA_SETUP: `${server.base}/prepare` } : {}),
      } as NodeJS.ProcessEnv,
    },
    { ...deps, registry },
  );

  const report = JSON.parse(lines.join('\n')) as {
    scenarios: { id: string; verdict: string; reason: string }[];
  };
  return report.scenarios[0];
}

describe('zatura test against a queue-backed target', () => {
  it('passes once it waits for the credit and prepares the order', async () => {
    const result = await runSuccessScenario(2000, true);

    expect(result?.verdict).toBe('passed');
  });

  it('fails to see the credit without a probe wait', async () => {
    const result = await runSuccessScenario(0, true);

    expect(result?.verdict).toBe('failed');
  });

  it('cannot credit an order that was never prepared', async () => {
    const result = await runSuccessScenario(500, false);

    expect(result?.verdict).not.toBe('passed');
  });
});
