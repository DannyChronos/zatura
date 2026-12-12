import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { createHttpProbe } from '../../../src/infrastructure/http-probe.js';

const servers: Server[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

async function serve(status: number, payload: unknown, seen: string[] = []): Promise<number> {
  const server = createServer((req, res) => {
    seen.push(req.url ?? '');
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(payload));
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  return (server.address() as AddressInfo).port;
}

describe('createHttpProbe', () => {
  it('substitutes the reference and returns the state', async () => {
    const seen: string[] = [];
    const port = await serve(200, { status: 'paid', creditCount: 1 }, seen);

    const probe = createHttpProbe(`http://127.0.0.1:${port}/orders/{reference}`, 1000);
    const state = await probe.read('order 42');

    expect(state).toEqual({ status: 'paid', creditCount: 1 });
    expect(seen[0]).toBe('/orders/order%2042');
  });

  it('rejects an unexpected payload', async () => {
    const port = await serve(200, { status: 'paid' });
    const probe = createHttpProbe(`http://127.0.0.1:${port}/orders/{reference}`, 1000);

    await expect(probe.read('order_42')).rejects.toThrow(/payload/);
  });

  it('throws on a non-2xx answer', async () => {
    const port = await serve(500, {});
    const probe = createHttpProbe(`http://127.0.0.1:${port}/orders/{reference}`, 1000);

    await expect(probe.read('order_42')).rejects.toThrow(/500/);
  });
});
