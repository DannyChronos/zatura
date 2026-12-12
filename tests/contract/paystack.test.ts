import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { createPaymentEvent } from '../../src/domain/event.js';
import { paystack } from '../../src/providers/paystack/adapter.js';
import { signPaystack } from '../../src/providers/paystack/signer.js';

const SECRET = 'sk_test_contract';

// Real sandbox payload, anonymised. See src/providers/paystack/fixtures/.
const fixture = JSON.parse(
  readFileSync(
    fileURLToPath(
      new URL('../../src/providers/paystack/fixtures/charge.success.json', import.meta.url),
    ),
    'utf8',
  ),
) as Record<string, unknown>;

function flattenKeys(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return [prefix];
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    flattenKeys(child, prefix === '' ? key : `${prefix}.${key}`),
  );
}

const event = createPaymentEvent({
  id: '500001',
  reference: 'order_42',
  status: 'approved',
  amount: 5000,
  currency: 'XOF',
  occurredAt: new Date(),
});

const request = paystack.build(event, SECRET, new Date());
const header = request.headers['X-Paystack-Signature'] ?? '';

describe('paystack contract', () => {
  it('signs like an independent HMAC-SHA512 implementation', () => {
    // Vector produced with: openssl dgst -sha512 -hmac 'wh_test_secret'
    expect(
      signPaystack('{"event":"charge.success","data":{"amount":500000}}', 'wh_test_secret'),
    ).toBe(
      'b7251e15d5c567ac3691a630ab495475449e91f13687c14f51b33529ee481638f9b8f4d42fc8211089b778e89c786c8fc2728b7450fb83951afbc617a7e77c8a',
    );
  });

  it('produces the header Paystack would send for this body', () => {
    const expected = createHmac('sha512', SECRET).update(request.body).digest('hex');

    expect(header).toBe(expected);
    expect(header).toMatch(/^[0-9a-f]{128}$/);
  });

  it('is rejected when a byte changes', () => {
    const tampered = request.body.replace('order_42', 'order_99');
    const recomputed = createHmac('sha512', SECRET).update(tampered).digest('hex');

    expect(recomputed).not.toBe(header);
  });

  it('invents no field Paystack does not send', () => {
    const fixtureKeys = new Set(flattenKeys(fixture));
    const bodyKeys = flattenKeys(JSON.parse(request.body)).filter(
      (key) => !key.startsWith('data.metadata'),
    );

    expect(bodyKeys.filter((key) => !fixtureKeys.has(key))).toEqual([]);
  });

  it('carries the fields an integration needs, with the amount in subunits', () => {
    const body = JSON.parse(request.body) as {
      event: string;
      data: Record<string, unknown> & { metadata: { order_reference: string } };
    };

    expect(body.event).toBe('charge.success');
    expect(body.data.status).toBe('success');
    expect(body.data.reference).toBe('order_42');
    expect(body.data.metadata.order_reference).toBe('order_42');
    expect(body.data.amount).toBe(500000);
    expect(body.data.currency).toBe('XOF');
    expect(typeof body.data.id).toBe('number');
  });
});
