import type { HttpSender, SendResult } from '../../src/domain/ports.js';
import type { WebhookRequest } from '../../src/domain/webhook.js';

export interface SentRequest {
  readonly url: string;
  readonly request: WebhookRequest;
  readonly timeoutMs: number;
}

export type SenderBehaviour = (sent: SentRequest) => Promise<SendResult> | SendResult;

export class FakeSender implements HttpSender {
  readonly sent: SentRequest[] = [];
  behaviour: SenderBehaviour = () => ({ status: 200, durationMs: 1 });

  async send(
    url: string,
    request: WebhookRequest,
    timeoutMs: number,
  ): Promise<SendResult> {
    const sent: SentRequest = { url, request, timeoutMs };
    this.sent.push(sent);
    return this.behaviour(sent);
  }
}