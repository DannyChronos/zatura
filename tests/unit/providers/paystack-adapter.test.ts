import { describe, expect, it } from 'vitest';

import { createPaymentEvent } from '../../../src/domain/event.js';
import { paystack } from '../../../src/providers/paystack/adapter.js';

const signedAt = new Date('2026-12-10T14:43:53.000Z');

function event(overrides: { currency?: string; id?: string } = {}) {
  return createPaymentEvent({
    id: overrides.id ?? '500001',
    reference: 'order_42',
    status: 'approved',
    amount: 5000,
    currency: overrides.currency ?? 'XOF',
    occurredAt: signedAt,
  });
}

describe('paystack adapter', () => {
  it('maps approved to a signed charge.success body', () => {
    const request = paystack.build(event(), 'sk_test', signedAt);
    const body = JSON.parse(request.body);

    expect(body.event).toBe('charge.success');
    expect(body.data.status).toBe('success');
    expect(body.data.amount).toBe(500000);
    expect(body.data.id).toBe(500001);
    expect(request.headers['X-Paystack-Signature']).toMatch(/^[0-9a-f]{128}$/);
  });

  it('sends the order reference where Paystack keeps it', () => {
    const body = JSON.parse(paystack.build(event(), 'sk_test', signedAt).body);

    expect(body.data.reference).toBe('order_42');
    expect(body.data.metadata.order_reference).toBe('order_42');
  });

  it('keeps the amount in subunits for a currency with decimals too', () => {
    const body = JSON.parse(paystack.build(event({ currency: 'NGN' }), 'sk_test', signedAt).body);

    expect(body.data.currency).toBe('NGN');
    expect(body.data.amount).toBe(500000);
  });

  it('refuses an unsupported currency', () => {
    expect(() => paystack.build(event({ currency: 'JPY' }), 'sk_test', signedAt)).toThrow(
      TypeError,
    );
  });

  it('refuses a non-numeric id', () => {
    expect(() => paystack.build(event({ id: 'evt_1' }), 'sk_test', signedAt)).toThrow(TypeError);
  });
});
