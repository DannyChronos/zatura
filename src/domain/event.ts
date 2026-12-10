const STATUSES = ['approved', 'declined', 'canceled'] as const;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

export type PaymentStatus = (typeof STATUSES)[number];

export interface PaymentEvent {
/** Payment identity shared by every event of the same transaction (decimal digits). */
  readonly id: string;
  readonly reference: string;
  readonly status: PaymentStatus;
  readonly amount: number;
  /** ISO 4217 code, e.g. XOF. Amounts are in major units, never subunits. */
  readonly currency: string;
  readonly occurredAt: Date;
}

/**
 * Builds an immutable event from potentially untrusted input (CLI, JSON, fixture).
 * The caller supplies the id: the domain may not mint one (no node:crypto),
 * so id generation lives in an outer layer and is injected.
 */
export function createPaymentEvent(input: PaymentEvent): PaymentEvent {
  if (input.id.trim() === '') {
    throw new TypeError('PaymentEvent.id ne peut pas être vide');
  }
  if (input.reference.trim() === '') {
    throw new TypeError('PaymentEvent.reference ne peut pas être vide');
  }
  if (!STATUSES.includes(input.status)) {
    throw new TypeError(`statut inconnu : ${String(input.status)}`);
  }
  if (!CURRENCY_PATTERN.test(input.currency)) {
    throw new TypeError(`currency must be a 3-letter ISO code, got "${input.currency}"`);
  }
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new RangeError('amount doit être un entier strictement positif (FCFA)');
  }
  if (Number.isNaN(input.occurredAt.getTime())) {
    throw new TypeError('occurredAt doit être une date valide');
  }

  return Object.freeze({ ...input });
}