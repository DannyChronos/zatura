import type { PaymentEvent, PaymentStatus } from '../../src/domain/event.js';
import type { ProviderAdapter, WebhookRequest } from '../../src/domain/webhook.js';

export interface BuiltRequest {
  readonly event: PaymentEvent;
  readonly secret: string;
  readonly signedAt: Date;
}

export class FakeAdapter implements ProviderAdapter {
  readonly name = 'fake';
  readonly events = { 'transaction.approved': 'approved' } as const;
  readonly signatureHeader = 'x-fake-signature';
  statuses: PaymentStatus[] = ['approved', 'declined', 'canceled'];
  readonly currencies = ['XOF'] as const;
  readonly built: BuiltRequest[] = [];
  signerIncludesTimestamp = true;

  build(event: PaymentEvent, secret: string, signedAt: Date): WebhookRequest {
    this.built.push({ event, secret, signedAt });
    return {
      headers: { 'x-fake-signature': `t=${Math.floor(signedAt.getTime() / 1000)}` },
      body: JSON.stringify({
        id: event.id,
        reference: event.reference,
        status: event.status,
        amount: event.amount,
      }),
    };
  }
}
