import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { createFixedApp } from '../../../examples/express-server/fixed.js';

const servers: Server[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

async function serve(): Promise<number> {
  const server = createServer(
    createFixedApp({ secret: 'wh_test', expectedAmount: 5000, confirm: async () => true }),
  );
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  return (server.address() as AddressInfo).port;
}

describe('express probe', () => {
  it('returns the order state in development', async () => {
    const port = await serve();

    const response = await fetch(`http://127.0.0.1:${port}/orders/order_42`);
    const body = (await response.json()) as { status: string; creditCount: number };

    expect(response.status).toBe(200);
    expect(body).toEqual({ status: 'pending', creditCount: 0 });
  });

  it('refuses to answer in production', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    try {
      const port = await serve();
      const response = await fetch(`http://127.0.0.1:${port}/orders/order_42`);

      expect(response.status).toBe(404);
    } finally {
      process.env.NODE_ENV = previous;
    }
  });
});
