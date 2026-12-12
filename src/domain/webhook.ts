import type { PaymentEvent, PaymentStatus } from './event.js';

export interface WebhookRequest {
  readonly headers: Record<string, string>;
  readonly body: string;
}

export interface ProviderAdapter {
  readonly name: string;
  /** Event names this provider emits, mapped to the payment status they carry. */
  readonly events: Readonly<Record<string, PaymentStatus>>;
  /** HTTP header carrying the signature, e.g. X-FEDAPAY-SIGNATURE. */
  readonly signatureHeader: string;
  /** Statuses this provider actually notifies; others are reported as skipped. */
  readonly statuses: readonly PaymentStatus[];
  /** ISO 4217 codes this adapter can render. */
  readonly currencies: readonly string[];
  /** True when the signature covers a timestamp, so a replay window can be tested. */
  readonly signerIncludesTimestamp: boolean;
  build(event: PaymentEvent, secret: string, signedAt: Date): WebhookRequest;
}
