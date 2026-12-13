/**
 * Correct Paystack webhook target, used by zatura's end-to-end tests.
 * Verifies the legacy X-Paystack-Signature (HMAC-SHA512 of the raw body),
 * dedupes by transaction id, checks the amount in subunits, then confirms the
 * transaction with Paystack before crediting the order.
 *
 * Run: npx tsx examples/express-server/fixed-paystack.ts
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';

import express from 'express';
import type { Express } from 'express';

import { clientErrorHandler } from './errors.js';

export type ConfirmTransaction = (reference: string) => Promise<boolean>;

export interface Options {
  readonly secret: string;
  /** Expected amount in subunits: 5000 XOF is 500000. */
  readonly expectedAmount: number;
  readonly confirm: ConfirmTransaction;
}

interface Order {
  status: string;
  creditCount: number;
}

export interface Running {
  readonly url: string;
  readonly probeUrl: string;
  close(): Promise<void>;
}

function signatureIsValid(raw: Buffer, header: string | undefined, secret: string): boolean {
  if (typeof header !== 'string' || !/^[0-9a-f]{128}$/.test(header)) return false;

  const expected = createHmac('sha512', secret).update(raw).digest();
  const provided = Buffer.from(header, 'hex');

  return provided.length === expected.length && timingSafeEqual(expected, provided);
}

/** Real confirmation call, requires PAYSTACK_SECRET_KEY. */
export const confirmWithPaystack: ConfirmTransaction = async (reference) => {
  const apiKey = process.env.PAYSTACK_SECRET_KEY;
  if (apiKey === undefined) {
    throw new Error('PAYSTACK_SECRET_KEY is required to confirm transactions');
  }

  const response = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { authorization: `Bearer ${apiKey}` } },
  );
  if (!response.ok) return false;

  const payload = (await response.json()) as { data?: { status?: string } };
  return payload.data?.status === 'success';
};

export function createFixedPaystackApp(options: Options): Express {
  const app = express();
  const orders = new Map<string, Order>();
  const seen = new Set<string>();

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

  // Raw body on this route only: the signature covers the exact bytes.
  app.post('/webhooks/paystack', express.raw({ type: 'application/json' }), async (req, res) => {
    const raw = req.body as Buffer;
    const header = req.headers['x-paystack-signature'];

    if (!Buffer.isBuffer(raw)) {
      res.status(415).json({ error: 'expected application/json' });
      return;
    }

    if (!signatureIsValid(raw, Array.isArray(header) ? header[0] : header, options.secret)) {
      res.status(401).json({ error: 'invalid signature' });
      return;
    }

    const event = JSON.parse(raw.toString('utf8')) as {
      event: string;
      data: {
        id: number;
        status: string;
        amount: number;
        reference: string;
      };
    };
    const data = event.data;
    const current = order(data.reference);

    // Idempotency: one transaction is applied once.
    if (seen.has(String(data.id))) {
      res.json({ received: true, duplicate: true });
      return;
    }
    seen.add(String(data.id));

    if (event.event !== 'charge.success') {
      res.json({ received: true });
      return;
    }

    if (data.amount !== options.expectedAmount) {
      res.json({ received: true, credited: false, reason: 'amount mismatch' });
      return;
    }

    const confirmed = await options.confirm(data.reference);
    if (!confirmed) {
      res.status(409).json({ error: 'transaction not confirmed by the provider' });
      return;
    }

    if (current.status !== 'paid') {
      current.status = 'paid';
      current.creditCount = 1;
    }

    res.json({ received: true, credited: true });
  });

  // Client errors raised by the body parser (413 too large, 400 bad body) are
  // answered with their own status and stay silent: only real faults are logged.
  app.use(clientErrorHandler);

  return app;
}

export async function startFixedPaystackServer(options: Options, port = 0): Promise<Running> {
  const server: Server = createServer(createFixedPaystackApp(options));
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', () => resolve()));
  const actual = (server.address() as AddressInfo).port;

  return {
    url: `http://127.0.0.1:${actual}/webhooks/paystack`,
    probeUrl: `http://127.0.0.1:${actual}/orders/{reference}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const port = Number(process.env.PORT ?? 3000);
  const secret = process.env.PAYSTACK_SECRET_KEY ?? 'sk_test_demo';
  const expectedAmount = Number(process.env.EXPECTED_AMOUNT ?? 500000);
  const confirm =
    process.env.PAYSTACK_SECRET_KEY === undefined ? async () => true : confirmWithPaystack;

  await startFixedPaystackServer({ secret, expectedAmount, confirm }, port);
  console.log(`fixed paystack example on http://127.0.0.1:${port}`);
}
