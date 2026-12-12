import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { Webhook } from 'fedapay';
import { describe, expect, it } from 'vitest';

import { createPaymentEvent } from '../../src/domain/event.js';
import { fedapay } from '../../src/providers/fedapay/adapter.js';

const fixturePath = fileURLToPath(
  new URL('../../src/providers/fedapay/fixtures/transaction.approved.json', import.meta.url),
);
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as Record<string, unknown>;

const SECRET = 'wh_sandbox_contract_test';

function flattenKeys(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return [prefix];
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    flattenKeys(child, prefix === '' ? key : `${prefix}.${key}`),
  );
}

describe('fedapay contract', () => {
  // The SDK rejects signatures older than 300 s, so sign with "now".
  const event = createPaymentEvent({
    id: '700000001',
    reference: 'order_42',
    status: 'approved',
    amount: 5000,
    currency: 'XOF',
    occurredAt: new Date(),
  });
  const request = fedapay.build(event, SECRET, new Date());
  const header = request.headers['X-FEDAPAY-SIGNATURE'] ?? '';

  it('produces a signature the official SDK accepts', () => {
    const parsed = Webhook.constructEvent(request.body, header, SECRET);

    expect(parsed.name).toBe('transaction.approved');
    expect(parsed.entity.id).toBe(700000001);
  });

  it('is rejected when the body is altered', () => {
    const tampered = request.body.replace('order_42', 'order_99');

    expect(() => Webhook.constructEvent(tampered, header, SECRET)).toThrow();
  });

  it('invents no field FedaPay does not send', () => {
    const fixtureKeys = new Set(flattenKeys(fixture));
    const bodyKeys = flattenKeys(JSON.parse(request.body)).filter(
      (key) => !key.startsWith('entity.metadata') && !key.startsWith('entity.custom_metadata'),
    );

    expect(bodyKeys.filter((key) => !fixtureKeys.has(key))).toEqual([]);
  });

  it('carries every field an integration needs', () => {
    const bodyKeys = flattenKeys(JSON.parse(request.body));

    expect(bodyKeys).toEqual(
      expect.arrayContaining([
        'name',
        'object',
        'entity.id',
        'entity.reference',
        'entity.merchant_reference',
        'entity.amount',
        'entity.status',
        'entity.currency.iso',
        'entity.created_at',
        'entity.updated_at',
        'entity.approved_at',
      ]),
    );
  });

  it('fills the fields a real approved event always carries', () => {
    const entity = JSON.parse(request.body).entity;

    expect(typeof entity.id).toBe('number');
    expect(typeof entity.payment_method).toBe('object');
    expect(entity.payment_method.brand).toBe('momo_test');
    expect(entity.payment_method_id).toBe(200);
    expect(entity.balance_id).toBe(5001);
  });
});
