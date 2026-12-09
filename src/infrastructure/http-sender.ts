import type { HttpSender, SendResult } from '../domain/ports.js';
import type { WebhookRequest } from '../domain/webhook.js';

export const httpSender: HttpSender = {
  async send(
    url: string,
    request: WebhookRequest,
    timeoutMs: number,
  ): Promise<SendResult> {
    const startedAt = performance.now();

    const response = await fetch(url, {
      method: 'POST',
      headers: request.headers,
      body: request.body,
      // A webhook endpoint must not redirect: report the 3xx as-is.
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    // We only need the status; free the socket.
    await response.body?.cancel();

    return {
      status: response.status,
      durationMs: Math.round(performance.now() - startedAt),
    };
  },
};