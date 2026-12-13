/**
 * Correct webhook target, used by zatura's end-to-end tests.
 * Verifies the signature, dedupes, checks the amount, then confirms the
 * transaction with the provider before crediting the order.
 *
 * Run: npx tsx examples/express-server/fixed.ts
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';

import express from 'express';
import type { Express } from 'express';

import { clientErrorHandler } from './errors.js';
import { createProbeRouter } from './probe.js';

const TOLERANCE_SECONDS = 300;

export type ConfirmTransaction = (transactionId: number) => Promise<boolean>;

export interface Options {
  readonly secret: string;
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
  if (typeof header !== 'string') return false;

  const match = /^t=(\d+),s=([0-9a-f]{64})$/.exec(header);
  if (match === null) return false;

  const timestamp = Number(match[1]);
  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(raw).digest();
  const provided = Buffer.from(match[2] ?? '', 'hex');

  if (provided.length !== expected.length) return false;
  if (!timingSafeEqual(expected, provided)) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
  return age <= TOLERANCE_SECONDS;
}

/** Real confirmation call, requires FEDAPAY_SECRET_KEY. */
export const confirmWithFedaPay: ConfirmTransaction = async (transactionId) => {
  const apiKey = process.env.FEDAPAY_SECRET_KEY;
  if (apiKey === undefined) {
    throw new Error('FEDAPAY_SECRET_KEY is required to confirm transactions');
  }

  const response = await fetch(`https://sandbox-api.fedapay.com/v1/transactions/${transactionId}`, {
    headers: { authorization: `Bearer ${apiKey}` },
  });
  if (!response.ok) return false;

  const payload = (await response.json()) as {
    status?: string;
    'v1/transaction'?: { status?: string };
  };
  const status = payload['v1/transaction']?.status ?? payload.status;

  return status === 'approved';
};

export function createFixedApp(options: Options): Express {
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

  app.use(createProbeRouter(order));

  // Raw body on this route only: the signature covers the exact bytes.
  app.post('/webhooks/fedapay', express.raw({ type: 'application/json' }), async (req, res) => {
    const raw = req.body as Buffer;
    const header = req.headers['x-fedapay-signature'];

    // express.raw leaves req.body undefined when the content type does not
    // match: answer 415 instead of throwing inside the HMAC call.
    if (!Buffer.isBuffer(raw)) {
      res.status(415).json({ error: 'expected application/json' });
      return;
    }

    if (!signatureIsValid(raw, Array.isArray(header) ? header[0] : header, options.secret)) {
      res.status(401).json({ error: 'invalid signature' });
      return;
    }

    const event = JSON.parse(raw.toString('utf8')) as {
      name: string;
      entity: {
        id: number;
        status: string;
        amount: number;
        merchant_reference: string;
      };
    };
    const entity = event.entity;
    const current = order(entity.merchant_reference);

    // Idempotency: one transaction status is applied once.
    const key = `${entity.id}:${entity.status}`;
    if (seen.has(key)) {
      res.json({ received: true, duplicate: true });
      return;
    }
    seen.add(key);

    if (event.name !== 'transaction.approved') {
      // Never un-pay: an older decline must not override an approval.
      res.json({ received: true });
      return;
    }

    if (entity.amount !== options.expectedAmount) {
      res.json({ received: true, credited: false, reason: 'amount mismatch' });
      return;
    }

    const confirmed = await options.confirm(entity.id);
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

export async function startFixedServer(options: Options, port = 0): Promise<Running> {
  const server: Server = createServer(createFixedApp(options));
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', () => resolve()));
  const actual = (server.address() as AddressInfo).port;

  return {
    url: `http://127.0.0.1:${actual}/webhooks/fedapay`,
    probeUrl: `http://127.0.0.1:${actual}/orders/{reference}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const port = Number(process.env.PORT ?? 3000);
  const secret = process.env.ZATURA_SECRET ?? 'wh_dev_secret';
  const expectedAmount = Number(process.env.EXPECTED_AMOUNT ?? 5000);
  // Offline by default; set FEDAPAY_SECRET_KEY to really call the API.
  const confirm =
    process.env.FEDAPAY_SECRET_KEY === undefined ? async () => true : confirmWithFedaPay;

  await startFixedServer({ secret, expectedAmount, confirm }, port);
  console.log(`fixed example on http://127.0.0.1:${port}`);
}
