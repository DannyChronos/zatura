/**
 * Deliberately broken webhook target, used by zatura's end-to-end tests.
 * No signature check, no idempotency, no amount check: `zatura test` must fail
 * at least four scenarios against it.
 *
 * Run: npx tsx examples/express-server/vulnerable.ts
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';

import express from 'express';
import type { Express } from 'express';

export interface Order {
  status: string;
  creditCount: number;
}

export interface Running {
  readonly url: string;
  readonly probeUrl: string;
  close(): Promise<void>;
}

export function createVulnerableApp(): Express {
  const app = express();
  const orders = new Map<string, Order>();

  const order = (reference: string): Order => {
    const existing = orders.get(reference);
    if (existing !== undefined) return existing;
    const created: Order = { status: 'pending', creditCount: 0 };
    orders.set(reference, created);
    return created;
  };

  // Test-only route, the `probe` in zatura.config.json.
  app.get('/orders/:reference', (req, res) => {
    res.json(order(req.params.reference));
  });

  // Vulnerable on purpose: credits every approved notification.
  app.post('/webhooks/fedapay', express.json(), (req, res) => {
    const event = req.body as {
      name?: string;
      entity?: { merchant_reference?: string };
    };

    if (event.name === 'transaction.approved' && event.entity?.merchant_reference) {
      const current = order(event.entity.merchant_reference);
      current.creditCount += 1;
      current.status = 'paid';
    }

    res.json({ received: true });
  });

  return app;
}

export async function startVulnerableServer(port = 0): Promise<Running> {
  const server: Server = createServer(createVulnerableApp());
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', () => resolve()));
  const actual = (server.address() as AddressInfo).port;

  return {
    url: `http://127.0.0.1:${actual}/webhooks/fedapay`,
    probeUrl: `http://127.0.0.1:${actual}/orders/{reference}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const port = Number(process.env.PORT ?? 3000);
  await startVulnerableServer(port);
  console.log(`vulnerable example on http://127.0.0.1:${port}`);
}