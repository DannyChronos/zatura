import type { WebhookRequest } from "./webhook.js";


export interface SendResult {
  readonly status: number;
  readonly durationMs: number;
}

export interface HttpSender {
  send(url: string, request: WebhookRequest, timeoutMs: number): Promise<SendResult>;
}

export interface Clock {
  now(): Date;
  sleep(ms: number): Promise<void>;
}

export interface ProbeState {
  readonly status: string;
  readonly creditCount: number;
}

export interface StateProbe {
  read(reference: string): Promise<ProbeState>;
}

/** Unique payment identity. Decimal digits, so adapters can render numeric provider ids. */
export interface IdGenerator {
  next(): string;
}