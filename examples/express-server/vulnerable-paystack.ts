/**
 * Deliberately broken Paystack webhook target, used by zatura's end-to-end
 * tests. No signature check, no idempotency, no amount check.
 *
 * Run: npx tsx examples/express-server/vulnerable-paystack.ts
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';

import express from 'express';
import type { Express } from 'express';

interface Order {
  status: string;
  creditCount: number;
}

export interface Running {
  readonly url: string;
  readonly probeUrl: string;
  close(): Promise<void>;
}

export function createVulnerablePaystackApp(): Express {
  const app = express();
  const orders = new Map<string, Order>();

  const order = (reference: string): Order => {
    const existing = orders.get(reference);
    if (existing !== undefined) return existing;
    const created: Order = { status: 'pending', creditCount: 0 };
    orders.set(reference, created);
    return created;
  };

  app.get('/orders/:reference', (req, res) => {
    res.json(order(req.params.reference));
  });

  // Vulnerable on purpose: credits every successful charge, no checks.
  app.post('/webhooks/paystack', express.json(), (req, res) => {
    const event = req.body as {
      event?: string;
      data?: { reference?: string };
    };

    if (event.event === 'charge.success' && event.data?.reference) {
      const current = order(event.data.reference);
      current.creditCount += 1;
      current.status = 'paid';
    }

    res.json({ received: true });
  });

  return app;
}

export async function startVulnerablePaystackServer(port = 0): Promise<Running> {
  const server: Server = createServer(createVulnerablePaystackApp());
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', () => resolve()));
  const actual = (server.address() as AddressInfo).port;

  return {
    url: `http://127.0.0.1:${actual}/webhooks/paystack`,
    probeUrl: `http://127.0.0.1:${actual}/orders/{reference}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const port = Number(process.env.PORT ?? 3000);
  await startVulnerablePaystackServer(port);
  console.log(`vulnerable paystack example on http://127.0.0.1:${port}`);
}
