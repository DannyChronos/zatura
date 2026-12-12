import { describe, expect, it } from 'vitest';

import { createPaymentEvent } from '../../../src/domain/event.js';
import { fedapay } from '../../../src/providers/fedapay/adapter.js';

const signedAt = new Date('2026-12-09T14:28:25.000Z');

function event(status: 'approved' | 'declined' | 'canceled') {
  return createPaymentEvent({
    id: '700000001',
    reference: 'order_42',
    status,
    amount: 5000,
    currency: 'XOF',
    occurredAt: new Date('2026-12-09T14:28:24.346Z'),
  });
}

describe('fedapay adapter', () => {
  it('maps approved to a signed transaction.approved body', () => {
    const request = fedapay.build(event('approved'), 'wh_test', signedAt);
    const body = JSON.parse(request.body);

    expect(body.name).toBe('transaction.approved');
    expect(body.entity.status).toBe('approved');
    expect(body.entity.id).toBe(700000001);
    expect(body.entity.amount).toBe(5000);
    expect(body.entity.merchant_reference).toBe('order_42');
    expect(body.entity.approved_at).toBe('2026-12-09T14:28:24.346Z');
    expect(body.entity.declined_at).toBeNull();
    expect(body.entity.currency.iso).toBe('XOF');
    expect(request.headers['X-FEDAPAY-SIGNATURE']).toMatch(/^t=\d+,s=[0-9a-f]{64}$/);
  });

  it('maps declined and canceled', () => {
    const declined = JSON.parse(fedapay.build(event('declined'), 'wh', signedAt).body);
    const canceled = JSON.parse(fedapay.build(event('canceled'), 'wh', signedAt).body);

    expect(declined.name).toBe('transaction.declined');
    expect(declined.entity.declined_at).not.toBeNull();
    expect(declined.entity.approved_at).toBeNull();
    expect(canceled.name).toBe('transaction.canceled');
    expect(canceled.entity.canceled_at).not.toBeNull();
  });

  it('refuses a non-numeric id', () => {
    const broken = createPaymentEvent({
      id: 'evt_1',
      reference: 'order_42',
      status: 'approved',
      amount: 5000,
      currency: 'XOF',
      occurredAt: signedAt,
    });

    expect(() => fedapay.build(broken, 'wh', signedAt)).toThrow(TypeError);
  });

  it('refuses a currency FedaPay does not handle here', () => {
    const event = createPaymentEvent({
      id: '700000001',
      reference: 'order_42',
      status: 'approved',
      amount: 5000,
      currency: 'NGN',
      occurredAt: signedAt,
    });

    expect(() => fedapay.build(event, 'wh', signedAt)).toThrow(TypeError);
  });
});
