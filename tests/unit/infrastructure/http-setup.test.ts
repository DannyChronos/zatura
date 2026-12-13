import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { createHttpSetup } from '../../../src/infrastructure/http-setup.js';

const servers: Server[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

async function serve(status: number, seen: { method?: string; body?: string }): Promise<number> {
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      seen.method = req.method ?? '';
      seen.body = Buffer.concat(chunks).toString('utf8');
      res.writeHead(status).end();
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  return (server.address() as AddressInfo).port;
}

describe('createHttpSetup', () => {
  it('posts the order as JSON', async () => {
    const seen: { method?: string; body?: string } = {};
    const port = await serve(201, seen);

    await createHttpSetup(`http://127.0.0.1:${port}/prepare`, 1000).prepare({
      reference: 'order_42',
      amount: 5000,
      currency: 'XOF',
      settlement: { status: 'paid', amount: 5000 },
    });

    expect(seen.method).toBe('POST');
    expect(JSON.parse(seen.body ?? '')).toEqual({
      reference: 'order_42',
      amount: 5000,
      currency: 'XOF',
      settlement: { status: 'paid', amount: 5000 },
    });
  });

  it('throws on a non-2xx answer', async () => {
    const port = await serve(500, {});

    await expect(
      createHttpSetup(`http://127.0.0.1:${port}/prepare`, 1000).prepare({
        reference: 'order_42',
        amount: 5000,
        currency: 'XOF',
        settlement: { status: 'paid', amount: 5000 },
      }),
    ).rejects.toThrow(/500/);
  });
});
