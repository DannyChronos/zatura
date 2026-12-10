import { describe, expect, it } from 'vitest';

import { createPaymentEvent } from '../../../src/domain/event.js';

const valid = {
  id: 'evt_1',
  reference: 'order_42',
  status: 'approved',
  amount: 5000,
  currency: 'XOF',
  occurredAt: new Date('2026-12-09T10:00:00.000Z'),
} as const;

describe('createPaymentEvent', () => {
    it('returns a frozen event', () => {
    const event = createPaymentEvent(valid);

    expect(event.amount).toBe(5000);
    expect(Object.isFrozen(event)).toBe(true);
  });

   it('rejects an empty id', () => {
    expect(() => createPaymentEvent({ ...valid, id: '  ' })).toThrow(TypeError);
  });

  it('rejects an empty reference', () => {
    expect(() => createPaymentEvent({ ...valid, reference: '' })).toThrow(TypeError);
  });

  it.each([0, -1, 12.5])('rejects amount %s', (amount) => {
    expect(() => createPaymentEvent({ ...valid, amount })).toThrow(RangeError);
  });

  it('rejects an invalid date', () => {
    expect(() => createPaymentEvent({ ...valid, occurredAt: new Date('nope') })).toThrow(
      TypeError,
    );
  });

  it('rejects an unknown status coming from outside', () => {
    const forged = { ...valid, status: 'refunded' } as unknown as typeof valid;
    expect(() => createPaymentEvent(forged)).toThrow(TypeError);
  });
  
  it('accepts any ISO currency code', () => {
    expect(createPaymentEvent({ ...valid, currency: 'NGN' }).currency).toBe('NGN');
  });

  it('rejects a malformed currency', () => {
    expect(() => createPaymentEvent({ ...valid, currency: 'xof' })).toThrow(TypeError);
  });
});