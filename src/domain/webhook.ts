import type { PaymentEvent } from './event.js';

export interface WebhookRequest {
  readonly headers: Record<string, string>;
  readonly body: string;
}

export interface ProviderAdapter {
  readonly name: string;
  build(event: PaymentEvent, secret: string, signedAt: Date): WebhookRequest;
}