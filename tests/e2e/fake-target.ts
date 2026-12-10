import { createHmac } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Target {
  readonly url: string;
  readonly probeUrl: string;
  close(): void;
}

interface Order {
  status: string;
  creditCount: number;
}

async function body(req: IncomingMessage): Promise<string> {
  let data = '';
  for await (const chunk of req) {
    data += String(chunk);
  }
  return data;
}

function signatureIsValid(raw: string, header: string, secret: string): boolean {
  const match = /^t=(\d+),s=([0-9a-f]{64})$/.exec(header);
  if (match === null) return false;

  const timestamp = Number(match[1]);
  const expected = createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
  if (expected !== match[2]) return false;

  return Math.abs(Math.floor(Date.now() / 1000) - timestamp) <= 300;
}

export async function startTarget(options: {
  correct: boolean;
  secret: string;
  amount: number;
}): Promise<Target> {
  const orders = new Map<string, Order>();
  const seen = new Set<string>();

  const order = (reference: string): Order => {
    const existing = orders.get(reference);
    if (existing !== undefined) return existing;
    const created: Order = { status: 'pending', creditCount: 0 };
    orders.set(reference, created);
    return created;
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');

    if (req.method === 'GET' && url.pathname.startsWith('/orders/')) {
      const reference = decodeURIComponent(url.pathname.slice('/orders/'.length));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(order(reference)));
      return;
    }

    if (req.method !== 'POST') {
      res.writeHead(405).end();
      return;
    }

    const raw = await body(req);

    if (!options.correct) {
      // Vulnerable target: no signature check, no dedupe, no amount check.
      const event = JSON.parse(raw) as {
        name: string;
        entity: { merchant_reference: string };
      };
      if (event.name === 'transaction.approved') {
        const current = order(event.entity.merchant_reference);
        current.creditCount += 1;
        current.status = 'paid';
      }
      res.writeHead(200).end();
      return;
    }

    const header = String(req.headers['x-fedapay-signature'] ?? '');
    if (!signatureIsValid(raw, header, options.secret)) {
      res.writeHead(401).end();
      return;
    }

    const event = JSON.parse(raw) as {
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

    const key = `${entity.id}:${entity.status}`;
    if (seen.has(key)) {
      res.writeHead(200).end();
      return;
    }
    seen.add(key);

    if (event.name !== 'transaction.approved') {
      // Never un-pay an order: an older decline must not win.
      res.writeHead(200).end();
      return;
    }
    if (entity.amount !== options.amount) {
      res.writeHead(200).end();
      return;
    }
    if (current.status !== 'paid') {
      current.status = 'paid';
      current.creditCount = 1;
    }

    res.writeHead(200).end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as AddressInfo).port;

  return {
    url: `http://127.0.0.1:${port}/webhooks/fedapay`,
    probeUrl: `http://127.0.0.1:${port}/orders/{reference}`,
    close: () => server.close(),
  };
}