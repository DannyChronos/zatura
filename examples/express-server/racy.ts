/**
 * A target that looks correct — it verifies the signature and the amount — but
 * reads the order state, waits, then writes it. That await between the check
 * and the write is the classic lost-update window of a real database round
 * trip, and it is exactly what `concurrent-duplicate` must catch.
 *
 * Run: npx tsx examples/express-server/racy.ts
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';

import express from 'express';
import type { Express } from 'express';

const TOLERANCE_SECONDS = 300;
const WRITE_DELAY_MS = 25;

export interface Options {
  readonly secret: string;
  readonly expectedAmount: number;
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
  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(raw)
    .digest();
  const provided = Buffer.from(match[2] ?? '', 'hex');

  if (provided.length !== expected.length) return false;
  if (!timingSafeEqual(expected, provided)) return false;

  return Math.abs(Math.floor(Date.now() / 1000) - timestamp) <= TOLERANCE_SECONDS;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function createRacyApp(options: Options): Express {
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

  app.post(
    '/webhooks/fedapay',
    express.raw({ type: 'application/json' }),
    async (req, res) => {
      const raw = req.body as Buffer;
      const header = req.headers['x-fedapay-signature'];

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

      const isCredit =
        event.name === 'transaction.approved' &&
        entity.status === 'approved' &&
        entity.amount === options.expectedAmount;

      // Read, check, ... then a database round trip, then write. Two parallel
      // deliveries both pass the check before either writes.
      if (isCredit && current.status !== 'paid') {
        await delay(WRITE_DELAY_MS);
        current.creditCount += 1;
        current.status = 'paid';
      }

      res.json({ received: true });
    },
  );

  return app;
}

export async function startRacyServer(options: Options, port = 0): Promise<Running> {
  const server: Server = createServer(createRacyApp(options));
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
  const secret = process.env.ZATURA_SECRET ?? 'wh_dev_secret';
  const expectedAmount = Number(process.env.EXPECTED_AMOUNT ?? 5000);

  await startRacyServer({ secret, expectedAmount }, port);
  console.log(`racy example on http://127.0.0.1:${port}`);
}
