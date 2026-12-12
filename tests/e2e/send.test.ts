import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { Webhook } from 'fedapay';
import { afterEach, describe, expect, it } from 'vitest';

import { runSend } from '../../src/cli/send.js';

const SECRET = 'wh_sandbox_e2e';

const servers: Server[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

async function serve(status: number) {
  const received: { headers: Record<string, string | string[] | undefined>; body: string }[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      received.push({ headers: req.headers, body });
      res.writeHead(status).end();
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  return { port: (server.address() as AddressInfo).port, received };
}

const options = (port: number) => ({
  event: 'transaction.approved',
  amount: 5000,
  reference: 'order_42',
  target: `http://127.0.0.1:${port}/webhooks/fedapay`,
  allowRemote: false,
  json: true,
  env: { ZATURA_SECRET: SECRET } as NodeJS.ProcessEnv,
});

describe('zatura send', () => {
  it('posts a signed event and exits 0 on 2xx', async () => {
    const { port, received } = await serve(200);

    const code = await runSend(options(port));

    expect(code).toBe(0);
    const first = received[0];
    expect(first?.body).toBeDefined();
    const parsed = Webhook.constructEvent(
      first?.body ?? '',
      (first?.headers['x-fedapay-signature'] as string) ?? '',
      SECRET,
    );
    expect(parsed.name).toBe('transaction.approved');
    expect(parsed.entity.merchant_reference).toBe('order_42');
  });

  it('exits 1 when the server rejects the event', async () => {
    const { port } = await serve(500);

    expect(await runSend(options(port))).toBe(1);
  });

  it('exits 2 when the server is unreachable', async () => {
    const { port } = await serve(200);
    servers.pop()?.close();

    expect(await runSend(options(port))).toBe(2);
  });

  it('exits 2 on a currency the provider does not support', async () => {
    const { port, received } = await serve(200);

    expect(await runSend({ ...options(port), currency: 'NGN' })).toBe(2);
    expect(received).toHaveLength(0);
  });
});
