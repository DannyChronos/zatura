import { describe, expect, it } from 'vitest';

import { createPaymentEvent } from '../../src/domain/event.js';
import type { ProviderAdapter } from '../../src/domain/webhook.js';
import { fedapay } from '../../src/providers/fedapay/adapter.js';
import { paystack } from '../../src/providers/paystack/adapter.js';

/**
 * Any adapter added to zatura must pass this suite. It asserts the properties
 * the rest of the code relies on, without knowing anything about the provider.
 */
const adapters: readonly ProviderAdapter[] = [fedapay, paystack];

const SIGNED_AT = new Date('2026-12-10T14:00:00.000Z');

function event(overrides: { amount?: number; currency?: string } = {}) {
  return createPaymentEvent({
    id: '500001',
    reference: 'order_42',
    status: 'approved',
    amount: overrides.amount ?? 5000,
    currency: overrides.currency ?? 'XOF',
    occurredAt: SIGNED_AT,
  });
}

describe.each(adapters)('$name adapter conformance', (adapter) => {
  it('declares a name, at least one event and one currency', () => {
    expect(adapter.name).not.toBe('');
    expect(Object.keys(adapter.events).length).toBeGreaterThan(0);
    expect(adapter.currencies.length).toBeGreaterThan(0);
  });

  it('only maps events to statuses it claims to notify', () => {
    for (const status of Object.values(adapter.events)) {
      expect(adapter.statuses).toContain(status);
    }
  });

  it('emits the signature header it advertises', () => {
    const request = adapter.build(event(), 'secret', SIGNED_AT);

    expect(request.headers[adapter.signatureHeader]).toBeDefined();
  });

  it('returns a string body and string headers', () => {
    const request = adapter.build(event(), 'secret', SIGNED_AT);

    expect(typeof request.body).toBe('string');
    for (const value of Object.values(request.headers)) {
      expect(typeof value).toBe('string');
    }
  });

  it('is deterministic for the same input', () => {
    const first = adapter.build(event(), 'secret', SIGNED_AT);
    const second = adapter.build(event(), 'secret', SIGNED_AT);

    expect(second.body).toBe(first.body);
    expect(second.headers).toEqual(first.headers);
  });

  it('changes the signature when the body changes', () => {
    const first = adapter.build(event({ amount: 5000 }), 'secret', SIGNED_AT);
    const second = adapter.build(event({ amount: 6000 }), 'secret', SIGNED_AT);

    expect(second.body).not.toBe(first.body);
    expect(second.headers[adapter.signatureHeader]).not.toBe(
      first.headers[adapter.signatureHeader],
    );
  });

  it('rejects a currency it did not declare', () => {
    expect(() => adapter.build(event({ currency: 'JPY' }), 'secret', SIGNED_AT)).toThrow(
      TypeError,
    );
  });

  it('produces JSON that can be parsed again', () => {
    const request = adapter.build(event(), 'secret', SIGNED_AT);

    expect(() => JSON.parse(request.body)).not.toThrow();
  });
});
